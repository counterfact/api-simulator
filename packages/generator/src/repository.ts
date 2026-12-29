import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import nodePath, { dirname } from "node:path";
import { fileURLToPath } from "node:url";
/* eslint-disable security/detect-non-literal-fs-filename -- repository writes and stats generated files only inside destination output directories. */

import createDebug from "debug";
import ts from "typescript";
import {
  type PathParameterStyle,
  routePathToFilePath,
} from "@counterfact/openapi";

import {
  formatStatements,
  importDeclaration,
  parameter,
  stringType,
  typeAlias,
  typeReference,
  withJsDoc,
  withComment,
} from "./ast.js";

import { adoptSpellings } from "./adopt-spellings.js";
import { ensureDirectoryExists } from "./ensure-directory-exists.js";
import {
  toForwardSlashPath,
  pathJoin,
  pathRelative,
  pathDirname,
} from "./forward-slash-path.js";
import { writeHelperTypes } from "./scenario-file-generator.js";
import { Script } from "./script.js";
import {
  collisionMethodContents,
  collisionRouteContents,
  CaseLayout,
  matchesRouteMapShape,
  missingRouteMapMethods,
  readRoutePaths,
} from "./route-file-layout.js";
import { pruneRoutes, pruneTypes } from "./prune.js";
import {
  managedRouteSpellings,
  migrateLegacyRoutes,
  ROUTE_MIGRATION_RECORD,
} from "./migrate-route-layout.js";
import { escapePathForWindows } from "./windows-escape.js";

const debug = createDebug("counterfact:server:repository");

const __dirname = toForwardSlashPath(dirname(fileURLToPath(import.meta.url)));

debug("dirname is %s", __dirname);

function assertSafeRepositoryPath(path: string): void {
  const segments = path.split("/");

  if (
    path === "" ||
    path.includes("\0") ||
    path.includes("\\") ||
    nodePath.posix.isAbsolute(path) ||
    nodePath.win32.isAbsolute(path) ||
    segments.some(
      (segment) => segment === "" || segment === "." || segment === "..",
    )
  ) {
    throw new Error(
      `Repository path ${JSON.stringify(path)} must be a safe, relative, forward-slash path.`,
    );
  }
}

function resolveDestinationPath(destination: string, path: string): string {
  const destinationRoot = nodePath.resolve(destination);
  const candidatePath = nodePath.resolve(destinationRoot, path);
  const relativePath = nodePath.relative(destinationRoot, candidatePath);

  if (
    relativePath === ".." ||
    relativePath.startsWith(`..${nodePath.sep}`) ||
    nodePath.isAbsolute(relativePath)
  ) {
    throw new Error(
      `Repository path ${JSON.stringify(path)} escapes destination ${JSON.stringify(destinationRoot)}.`,
    );
  }

  assertSafeRepositoryPath(path);

  return escapePathForWindows(candidatePath);
}

/**
 * Spells the path parameters in a repository-relative path (with its
 * extension) as `style` names them on the file system.
 */
export function repositoryFilePath(
  path: string,
  style: PathParameterStyle,
): string {
  if (style === "braces") return path;
  const extension =
    [".types.ts", ".ts"].find((suffix) => path.endsWith(suffix)) ?? "";
  // Route paths only have whole-segment parameters by now (the generator
  // rejects the rest), but a module named after a reference into #/paths,
  // such as types/paths/~1pets~1{petId}/get/…, embeds braces in a segment.
  // A JSON pointer spells every literal "~" as "~0", so "~2" and "~3" never
  // occur in one and can stand for "{" and "}" without a collision.
  return (
    routePathToFilePath(path.slice(0, path.length - extension.length), style)
      .replaceAll("{", "~2")
      .replaceAll("}", "~3") + extension
  );
}

interface WriteFilesOptions {
  routes?: boolean;
  types?: boolean;
  prune?: boolean;
  keepVersionsFile?: boolean;
}

/**
 * Collection of {@link Script} objects keyed by their repository-relative
 * path.
 *
 * Coders call {@link get} to obtain (or create) the script where they should
 * export their generated TypeScript.  After all coders have been registered,
 * {@link writeFiles} waits for every script to finish and writes the output to
 * disk.
 */
export class Repository {
  public scripts: Map<string, Script>;
  private readonly routesByPath = new Map<string, Script>();
  private readonly specRouteFiles = new Set<string>();
  private readonly typeLayout = new CaseLayout();
  // Type scripts are found by case-folded path, because the spelling chosen
  // for a type file can change until every type has been registered.
  private readonly typeScripts = new Map<string, Script>();
  private routeLayout = new CaseLayout();

  /**
   * How path parameters are spelled in generated file and directory names.
   * Coders keep using brace-style logical paths; the repository converts them
   * wherever a path is resolved to a file.
   */
  public pathParameterStyle: PathParameterStyle = "braces";

  private filePath(path: string): string {
    return repositoryFilePath(path, this.pathParameterStyle);
  }

  public recordRouteFile(logicalFile: string): void {
    this.specRouteFiles.add(this.filePath(logicalFile));
  }

  public route(logicalFile: string, path: string): Script {
    const existing = this.routesByPath.get(path);
    if (existing) return existing;
    logicalFile = this.filePath(logicalFile);
    // The root and literal /index share the historic filename, but their
    // logical modules must remain distinct until the physical layout is built.
    const script = [...this.routesByPath.values()].some(
      (entry) => entry.path === logicalFile,
    )
      ? new Script(this, logicalFile)
      : this.get(logicalFile);
    this.routesByPath.set(path, script);
    return script;
  }

  public outputPath(logical: string): string {
    const path = this.filePath(logical);
    return path.startsWith("types/") ? this.typeLayout.file(path) : path;
  }

  public constructor() {
    this.scripts = new Map();
  }

  /**
   * Returns the {@link Script} for `path`, creating it if it does not yet
   * exist.
   *
   * @param path - Repository-relative path (e.g. `"routes/pets.ts"`).
   */
  public get(path: string): Script {
    debug("getting script at %s", path);

    path = this.filePath(path);
    assertSafeRepositoryPath(path);
    const typeKey = path.startsWith("types/") ? path.toLowerCase() : undefined;
    const existing =
      typeKey === undefined
        ? this.scripts.get(path)
        : this.typeScripts.get(typeKey);
    path = this.outputPath(path);

    if (existing) {
      debug("already have script %s, returning it", path);

      return existing;
    }

    debug("don't have %s, creating it", path);

    const script = new Script(this, path);

    this.scripts.set(path, script);
    if (typeKey !== undefined) this.typeScripts.set(typeKey, script);

    return script;
  }

  /** Waits until all scripts have resolved all of their pending export promises. */
  public async finished(): Promise<void> {
    while (
      [
        ...new Set([...this.scripts.values(), ...this.routesByPath.values()]),
      ].some((script) => script.isInProgress())
    ) {
      debug("waiting for %i scripts to finish", this.scripts.size);

      await Promise.all(
        [
          ...new Set([...this.scripts.values(), ...this.routesByPath.values()]),
        ].map((script) => script.finished()),
      );
    }
  }

  /**
   * Copies the compiled `counterfact-types` directory from the Counterfact
   * distribution into the generated output tree.
   *
   * Returns `false` when the source directory does not exist (e.g. running
   * from source without a prior build).
   *
   * @param destination - The root of the generated output tree.
   */
  public async copyCoreFiles(destination: string): Promise<boolean | void> {
    const installedTemplatePath = nodePath.join(
      __dirname,
      "templates",
      "counterfact-types",
    );
    const sourceTemplatePath = nodePath.join(
      __dirname,
      "..",
      "dist",
      "templates",
      "counterfact-types",
    );
    const sourcePath = existsSync(installedTemplatePath)
      ? installedTemplatePath
      : sourceTemplatePath;
    const destinationPath = nodePath.join(destination, "counterfact-types");

    if (!existsSync(sourcePath)) {
      return false;
    }

    return fs.cp(sourcePath, destinationPath, { recursive: true });
  }

  /**
   * Waits for all scripts to finish, then writes each one to disk.
   *
   * Route files (`routes/…`) are never fully overwritten if they already exist
   * on disk, preserving user edits.  However, if the generated script contains
   * HTTP-method handler exports that are absent from the existing file, those
   * new exports (and their `import type` statements) are appended to the file.
   * Type files (`types/…`) are always overwritten.
   *
   * @param destination - Absolute path to the output root directory.
   * @param options - Controls which artefacts are written.
   */
  public async writeFiles(
    destination: string,
    { routes, types, prune, keepVersionsFile }: WriteFilesOptions,
  ): Promise<void> {
    debug(
      "waiting for %i or more scripts to finish before writing files",
      this.scripts.size,
    );
    await this.finished();
    debug("all %i scripts are finished", this.scripts.size);

    const layout = new CaseLayout();
    this.routeLayout = layout;
    if (routes) {
      for (const managed of await managedRouteSpellings(
        destination,
        this.specRouteFiles,
      ))
        layout.pin(managed);
    }
    for (const script of this.routesByPath.values()) layout.file(script.path);
    for (const path of this.specRouteFiles) layout.file(path);
    const routeGroups = new Map<string, Array<readonly [string, Script]>>();
    for (const [path, script] of [...this.routesByPath].sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    )) {
      const target = layout.file(script.path);
      const group = routeGroups.get(target) ?? [];
      group.push([path, script]);
      routeGroups.set(target, group);
    }

    if (routes) {
      await migrateLegacyRoutes(
        destination,
        routeGroups,
        this.pathParameterStyle,
      );
      await this.assertSafeRouteLayout(destination, routeGroups);
    }

    if (types)
      await adoptSpellings(
        destination,
        Array.from(this.scripts.keys())
          .filter((path) => path.startsWith("types/"))
          .map((path) => this.outputPath(path)),
      );

    await Promise.all([
      ...Array.from(this.scripts, async ([logical, script]) => {
        const routeScript = logical.startsWith("routes/");
        if (
          (routeScript && (!routes || routeGroups.has(layout.file(logical)))) ||
          (!routeScript && !types)
        )
          return;
        const output = this.outputPath(logical);
        const fullPath = resolveDestinationPath(destination, output);
        const contents = await script.contents(
          this.findContextPath(destination, output, script.contextRoutePath),
        );
        await ensureDirectoryExists(fullPath);
        if (routeScript && existsSync(fullPath)) {
          await this.appendNewHandlers(fullPath, script);
        } else {
          await fs.writeFile(fullPath, contents);
        }
      }),
      ...(routes
        ? Array.from(routeGroups, async ([target, group]) => {
            const fullPath = resolveDestinationPath(destination, target);
            const first = group[0]!;
            const [, script] = first;
            // Colliding files are shape-checked and never rewritten; methods the
            // file lacks are appended. A singleton can continue using the
            // existing AST-based method append pipeline.
            if (existsSync(fullPath)) {
              if (group.length === 1) {
                await this.appendNewHandlers(fullPath, script);
                return;
              }
              const existing = await fs.readFile(fullPath, "utf8");
              const missing = missingRouteMapMethods(
                ts.createSourceFile(
                  fullPath,
                  existing,
                  ts.ScriptTarget.Latest,
                  true,
                ),
                group,
              );
              if (missing && missing.length > 0)
                await fs.writeFile(
                  fullPath,
                  `${existing.trimEnd()}\n${await collisionMethodContents(
                    group,
                    new Set(missing),
                  )}`,
                );
              return;
            }
            await ensureDirectoryExists(fullPath);
            if (group.length > 1) {
              await fs.writeFile(fullPath, await collisionRouteContents(group));
              return;
            }
            const contents = await script.contents(
              this.findContextPath(
                destination,
                target,
                script.contextRoutePath,
              ),
            );
            // Only routes that share a file declare their paths. Every other
            // route keeps the historic layout and case-insensitive matching.
            await fs.writeFile(fullPath, contents);
          })
        : []),
    ]);

    if (
      prune &&
      routes &&
      !existsSync(nodePath.join(destination, "routes", ROUTE_MIGRATION_RECORD))
    ) {
      await pruneRoutes(
        destination,
        this.routesByPath.keys(),
        [...this.specRouteFiles].map((path) => layout.file(path)),
      );
    }
    if (prune && types) {
      await pruneTypes(destination, [
        ...Array.from(this.scripts.keys(), (path) => this.outputPath(path)),
        ...(keepVersionsFile ? ["types/versions.ts"] : []),
      ]);
    }

    await this.copyCoreFiles(destination);
    if (routes) {
      await this.createDefaultContextFile(destination);
    }
    if (types)
      await writeHelperTypes(
        destination,
        destination,
        true,
        this.pathParameterStyle,
      );
  }

  private async assertSafeRouteLayout(
    destination: string,
    groups: ReadonlyMap<string, ReadonlyArray<readonly [string, Script]>>,
  ): Promise<void> {
    for (const [target, group] of groups) {
      const paths = group.map(([path]) => path).sort();
      const fail = (reason: string): never => {
        throw new Error(
          `Cannot generate ${target} for ${paths.join(", ")}: ${reason}. ` +
            "Move or combine the existing handlers into the canonical file and " +
            "declare __counterfactPaths and case-keyed method exports where required. " +
            "Existing route files were left unchanged.",
        );
      };
      const fullPath = resolveDestinationPath(destination, target);
      if (!existsSync(fullPath)) continue;
      const existing = await fs.readFile(fullPath, "utf8");
      const source = ts.createSourceFile(
        fullPath,
        existing,
        ts.ScriptTarget.Latest,
        true,
      );
      const declared = readRoutePaths(source);
      const needsMetadata = group.length > 1;
      if (declared === undefined && !needsMetadata) continue;
      if (JSON.stringify(declared?.sort()) !== JSON.stringify(paths))
        fail("existing route path metadata does not match");
      if (group.length > 1 && !missingRouteMapMethods(source, group))
        fail(
          "existing handler map does not match the OpenAPI methods and paths",
        );
      if (group.length === 1 && matchesRouteMapShape(source, group))
        fail("existing handler map must be converted back to functions");
    }
  }

  /**
   * Waits for all scripts to finish, then writes only the schemas for
   * `version` directly under `destination`, without the
   * `types/<version>/components/schemas/` prefix. Versioned schemas are written
   * to `<destination>/<version>/`.
   *
   * Every other script in the repository is left unwritten. Fails, naming the
   * schema, when a schema imports anything that would not be written, because
   * the flattened file would then contain a broken import.
   *
   * @param destination - Absolute path to the output directory.
   * @param version - Version label of the schemas to write (`""` when unversioned).
   * @param collection - Directory of the schemas under `types/<version>/`
   *   (`definitions` for Swagger 2.0).
   * @returns The output paths written, relative to `destination`.
   */
  public async writeSchemas(
    destination: string,
    version = "",
    collection = "components/schemas",
  ): Promise<string[]> {
    await this.finished();

    const schemaPrefix = `${pathJoin("types", version, collection)}/`;
    const outputPrefix = version === "" ? "" : `${version}/`;
    const schemaScripts = Array.from(this.scripts).filter(([path]) =>
      path.startsWith(schemaPrefix),
    );

    for (const [path, script] of schemaScripts) {
      const unsupportedImport =
        [...script.externalImport.values()].map((entry) =>
          typeof entry.modulePath === "string" ? entry.modulePath : "context",
        )[0] ??
        [...script.imports.values()]
          .map((entry) => entry.script.path)
          .find((importedPath) => !importedPath.startsWith(schemaPrefix));

      if (unsupportedImport !== undefined) {
        throw new Error(
          `Cannot generate schema ${JSON.stringify(path.slice(schemaPrefix.length).replace(/\.ts$/u, ""))} on its own: it depends on ${JSON.stringify(unsupportedImport)}, which is not a schema.`,
        );
      }
    }

    const outputs = schemaScripts.map(([path, script]) => ({
      outputPath:
        outputPrefix + this.outputPath(path).slice(schemaPrefix.length),
      contents: () => script.contents(),
    }));

    return this.writeOutputs(destination, outputs);
  }

  /** Write an isolated tree of generated scripts at their original paths. */
  public async writeGeneratedScripts(
    destination: string,
    version: string,
    extra: ReadonlyMap<string, string> = new Map(),
  ): Promise<string[]> {
    await this.finished();
    const outputPrefix = version === "" ? "" : `${version}/`;
    const outputs = [
      ...[...this.scripts].map(([path, script]) => ({
        outputPath: outputPrefix + this.outputPath(path),
        contents: () => script.contents(),
      })),
      ...[...extra].map(([path, contents]) => ({
        outputPath: outputPrefix + path,
        contents: () => contents,
      })),
    ];
    return this.writeOutputs(destination, outputs);
  }

  private async writeOutputs(
    destination: string,
    outputs: readonly {
      outputPath: string;
      contents: () => string | Promise<string>;
    }[],
  ): Promise<string[]> {
    const files = await Promise.all(
      outputs.map(async ({ outputPath, contents }) => ({
        fullPath: resolveDestinationPath(destination, outputPath),
        contents: await contents(),
      })),
    );
    await adoptSpellings(
      destination,
      outputs.map(({ outputPath }) => outputPath),
    );
    await Promise.all(
      files.map(async ({ fullPath, contents }) => {
        await ensureDirectoryExists(fullPath);
        await fs.writeFile(fullPath, contents);
      }),
    );

    return outputs.map(({ outputPath }) => outputPath);
  }

  /**
   * Creates the default `routes/_.context.ts` file if it does not already
   * exist.
   *
   * @param destination - Absolute path to the output root directory.
   */
  public async createDefaultContextFile(destination: string): Promise<void> {
    const contextFilePath = nodePath.join(
      destination,
      "routes",
      "_.context.ts",
    );

    if (existsSync(contextFilePath)) {
      return;
    }

    await ensureDirectoryExists(contextFilePath);

    const context = withJsDoc(
      ts.factory.createClassDeclaration(
        [ts.factory.createModifier(ts.SyntaxKind.ExportKeyword)],
        "Context",
        undefined,
        undefined,
        [
          withComment(
            ts.factory.createIndexSignature(
              undefined,
              [parameter("key", stringType())],
              ts.factory.createKeywordTypeNode(ts.SyntaxKind.AnyKeyword),
            ),
            "/* Delete this line to make the context type safe. */",
          ),
          ts.factory.createConstructorDeclaration(
            undefined,
            [parameter("$", typeReference("Context$"))],
            ts.factory.createBlock(
              [
                ts.factory.createExpressionStatement(
                  ts.factory.createVoidExpression(
                    ts.factory.createIdentifier("$"),
                  ),
                ),
              ],
              true,
            ),
          ),
        ],
      ),
      {
        description:
          "This is the default context for Counterfact.\n\n" +
          "It defines the context object in the REPL\nand the $.context object in the code.\n\n" +
          "Add properties and methods to suit your needs.\n\n" +
          "See https://github.com/counterfact/api-simulator/blob/main/docs/features/state.md",
      },
    );
    await fs.writeFile(
      contextFilePath,
      await formatStatements([
        importDeclaration("Context$", "../types/index.js", true),
        context,
      ]),
    );
  }

  /**
   * Inserts newly generated handlers and their type imports without reprinting
   * existing user code. Only the existing file is parsed; generated declarations
   * are taken directly from the Script's AST.
   */
  private async appendNewHandlers(
    fullPath: string,
    script: Script,
  ): Promise<void> {
    const existing = await fs.readFile(fullPath, "utf8");
    const source = ts.createSourceFile(
      fullPath,
      existing,
      ts.ScriptTarget.Latest,
      true,
    );
    const exported = new Set<string>();
    const bindings = new Set<string>();
    const valueBindings = new Set<string>();
    const imports = new Map<string, { module: string; exported: string }>();
    let lastImport: ts.ImportDeclaration | undefined;

    const collectBinding = (name: ts.BindingName): void => {
      if (ts.isIdentifier(name)) {
        bindings.add(name.text);
        valueBindings.add(name.text);
      } else
        for (const element of name.elements) {
          if (ts.isBindingElement(element)) collectBinding(element.name);
        }
    };

    for (const statement of source.statements) {
      const isExported =
        ts.canHaveModifiers(statement) &&
        ts
          .getModifiers(statement)
          ?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
      if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) {
          collectBinding(declaration.name);
          if (isExported && ts.isIdentifier(declaration.name))
            exported.add(declaration.name.text);
        }
      } else if (
        (ts.isFunctionDeclaration(statement) ||
          ts.isClassDeclaration(statement) ||
          ts.isEnumDeclaration(statement) ||
          ts.isTypeAliasDeclaration(statement) ||
          ts.isInterfaceDeclaration(statement)) &&
        statement.name
      ) {
        bindings.add(statement.name.text);
        if (
          !ts.isTypeAliasDeclaration(statement) &&
          !ts.isInterfaceDeclaration(statement)
        ) {
          valueBindings.add(statement.name.text);
          if (isExported) exported.add(statement.name.text);
        }
      } else if (ts.isExportDeclaration(statement)) {
        if (statement.isTypeOnly) continue;
        // Resolve aliases and re-exports using TypeScript's value namespace,
        // without loading or executing any user-authored JavaScript.
        const program = ts.createProgram([fullPath], {
          allowJs: true,
          noLib: true,
          types: [],
          module: ts.ModuleKind.ESNext,
          moduleResolution: ts.ModuleResolutionKind.Bundler,
        });
        const checker = program.getTypeChecker();
        const moduleSource = program.getSourceFile(fullPath)!;
        const hasValue = (symbol: ts.Symbol | undefined): boolean => {
          if (!symbol) return false;
          if (symbol.flags & ts.SymbolFlags.Alias) {
            if (
              symbol.declarations?.some(
                (declaration) =>
                  (ts.isExportSpecifier(declaration) &&
                    (declaration.isTypeOnly ||
                      declaration.parent.parent.isTypeOnly)) ||
                  (ts.isImportSpecifier(declaration) &&
                    (declaration.isTypeOnly ||
                      declaration.parent.parent.isTypeOnly)),
              )
            )
              return false;
            return hasValue(checker.getAliasedSymbol(symbol));
          }
          return (symbol.flags & ts.SymbolFlags.Value) !== 0;
        };
        const item = moduleSource.statements.find(
          (candidate) => candidate.pos === statement.pos,
        )!;
        if (ts.isExportDeclaration(item)) {
          if (item.exportClause && ts.isNamedExports(item.exportClause)) {
            for (const element of item.exportClause.elements)
              if (
                !element.isTypeOnly &&
                hasValue(checker.getSymbolAtLocation(element.name))
              )
                exported.add(element.name.text);
          } else if (
            item.exportClause &&
            ts.isNamespaceExport(item.exportClause)
          ) {
            if (hasValue(checker.getSymbolAtLocation(item.exportClause.name)))
              exported.add(item.exportClause.name.text);
          } else if (item.moduleSpecifier) {
            const symbol = checker.getSymbolAtLocation(item.moduleSpecifier);
            if (!symbol)
              throw new Error(
                "Cannot resolve a star re-export while updating " + fullPath,
              );
            for (const entry of checker.getExportsOfModule(symbol))
              if (entry.name !== "default" && hasValue(entry))
                exported.add(entry.name);
          }
        }
      }
      if (ts.isImportDeclaration(statement)) {
        lastImport = statement;
        if (statement.importClause?.name) {
          bindings.add(statement.importClause.name.text);
          if (!statement.importClause.isTypeOnly)
            valueBindings.add(statement.importClause.name.text);
        }
        const named = statement.importClause?.namedBindings;
        if (named && ts.isNamespaceImport(named)) {
          bindings.add(named.name.text);
          if (!statement.importClause?.isTypeOnly)
            valueBindings.add(named.name.text);
        } else if (named && ts.isStringLiteral(statement.moduleSpecifier)) {
          for (const element of named.elements) {
            bindings.add(element.name.text);
            if (!statement.importClause?.isTypeOnly && !element.isTypeOnly)
              valueBindings.add(element.name.text);
            imports.set(element.name.text, {
              module: statement.moduleSpecifier.text,
              exported: element.propertyName?.text ?? element.name.text,
            });
          }
        }
      }
    }

    const newImports: ts.ImportDeclaration[] = [];
    const newAliases: ts.TypeAliasDeclaration[] = [];
    const aliases = new Map<string, string>();
    const typeKey = (node: ts.TypeNode): string | undefined => {
      const keys: string[] = [];
      while (ts.isIndexedAccessTypeNode(node)) {
        if (
          !ts.isLiteralTypeNode(node.indexType) ||
          !ts.isStringLiteral(node.indexType.literal)
        )
          return undefined;
        keys.unshift(node.indexType.literal.text);
        node = node.objectType;
      }
      return ts.isTypeReferenceNode(node) &&
        ts.isIdentifier(node.typeName) &&
        !node.typeArguments?.length
        ? JSON.stringify([node.typeName.text, ...keys])
        : undefined;
    };
    for (const statement of source.statements) {
      if (
        ts.isTypeAliasDeclaration(statement) &&
        !statement.typeParameters?.length
      ) {
        const key = typeKey(statement.type);
        if (key) aliases.set(key, statement.name.text);
      }
    }
    const handlers: ts.Statement[] = [];
    const generatedImports = [
      ...script.importStatements(),
      ...script.externalImportStatements(),
    ];
    for (const statement of script.exportStatements()) {
      if (!ts.isVariableStatement(statement)) continue;
      const declaration = statement.declarationList.declarations[0];
      if (
        !declaration ||
        !ts.isIdentifier(declaration.name) ||
        exported.has(declaration.name.text)
      )
        continue;
      if (valueBindings.has(declaration.name.text))
        throw new Error(
          "Cannot add handler " +
            declaration.name.text +
            ": a local binding already exists in " +
            fullPath,
        );
      let handlerType = declaration.type!;
      const generatedAlias =
        ts.isIndexedAccessTypeNode(handlerType) &&
        ts.isTypeReferenceNode(handlerType.objectType) &&
        ts.isIdentifier(handlerType.objectType.typeName)
          ? script.localTypes.get(handlerType.objectType.typeName.text)
          : undefined;
      if (generatedAlias && ts.isIndexedAccessTypeNode(handlerType)) {
        handlerType = ts.factory.createIndexedAccessTypeNode(
          generatedAlias,
          handlerType.indexType,
        );
      }
      let rootType: ts.TypeNode | undefined = handlerType;
      while (rootType && ts.isIndexedAccessTypeNode(rootType))
        rootType = rootType.objectType;
      if (
        !rootType ||
        !ts.isTypeReferenceNode(rootType) ||
        !ts.isIdentifier(rootType.typeName)
      ) {
        throw new Error(
          "Generated handler lacks a named type: " + declaration.name.text,
        );
      }
      let localType = rootType.typeName.text;
      const originalType = localType;
      const imported = generatedImports.flatMap((item) => {
        const named = item.importClause?.namedBindings;
        return named && ts.isNamedImports(named)
          ? named.elements
              .filter((element) => element.name.text === originalType)
              .map((element) => ({ item, element }))
          : [];
      })[0];
      if (!imported || !ts.isStringLiteral(imported.item.moduleSpecifier))
        throw new Error(
          "Cannot find handler type import for " + declaration.name.text,
        );
      const module = imported.item.moduleSpecifier.text;
      const exportedType =
        imported.element.propertyName?.text ?? imported.element.name.text;
      const matchingImport = [...imports].find(
        ([, entry]) =>
          entry.module === module && entry.exported === exportedType,
      );
      if (matchingImport) localType = matchingImport[0];
      const existingImport = imports.get(localType);
      if (
        !existingImport ||
        existingImport.module !== module ||
        existingImport.exported !== exportedType
      ) {
        let suffix = 2;
        while (bindings.has(localType)) localType = originalType + suffix++;
        newImports.push(
          importDeclaration(localType, module, true, false, exportedType),
        );
        imports.set(localType, { module, exported: exportedType });
        bindings.add(localType);
      }
      handlerType = renameTypeRoot(handlerType, localType);
      if (generatedAlias && ts.isIndexedAccessTypeNode(handlerType)) {
        const key = typeKey(handlerType.objectType)!;
        let alias = aliases.get(key);
        if (!alias) {
          alias = "Route";
          let suffix = 2;
          while (bindings.has(alias)) alias = "Route" + suffix++;
          newAliases.push(typeAlias(alias, handlerType.objectType, false));
          aliases.set(key, alias);
          bindings.add(alias);
        }
        handlerType = ts.factory.createIndexedAccessTypeNode(
          typeReference(alias),
          handlerType.indexType,
        );
      }
      handlers.push(
        ts.factory.updateVariableStatement(
          statement,
          statement.modifiers,
          ts.factory.updateVariableDeclarationList(statement.declarationList, [
            ts.factory.updateVariableDeclaration(
              declaration,
              declaration.name,
              declaration.exclamationToken,
              handlerType,
              declaration.initializer,
            ),
          ]),
        ),
      );
      exported.add(declaration.name.text);
      bindings.add(declaration.name.text);
      valueBindings.add(declaration.name.text);
    }
    if (handlers.length === 0) return;

    // Include complete trailing comments before inserting after an import.
    const afterLine = (position: number): number => {
      const scanner = ts.createScanner(
        ts.ScriptTarget.Latest,
        false,
        ts.LanguageVariant.Standard,
        existing,
      );
      scanner.setTextPos(position);
      let end = position;
      for (
        let syntaxKind = scanner.scan();
        syntaxKind !== ts.SyntaxKind.EndOfFileToken;
        syntaxKind = scanner.scan()
      ) {
        if (syntaxKind === ts.SyntaxKind.NewLineTrivia)
          return scanner.getTextPos();
        if (
          syntaxKind !== ts.SyntaxKind.WhitespaceTrivia &&
          syntaxKind !== ts.SyntaxKind.SingleLineCommentTrivia &&
          syntaxKind !== ts.SyntaxKind.MultiLineCommentTrivia
        )
          break;
        end = scanner.getTextPos();
      }
      return end;
    };
    let insertAt = lastImport ? afterLine(lastImport.end) : 0;
    if (!lastImport) {
      const references = [
        ...source.referencedFiles,
        ...source.typeReferenceDirectives,
        ...source.libReferenceDirectives,
      ];
      const scanner = ts.createScanner(
        ts.ScriptTarget.Latest,
        false,
        ts.LanguageVariant.Standard,
        existing,
      );
      const trivia = new Set([
        ts.SyntaxKind.WhitespaceTrivia,
        ts.SyntaxKind.NewLineTrivia,
        ts.SyntaxKind.SingleLineCommentTrivia,
        ts.SyntaxKind.MultiLineCommentTrivia,
        ts.SyntaxKind.ShebangTrivia,
        ts.SyntaxKind.ConflictMarkerTrivia,
      ]);
      for (
        let token = scanner.scan();
        trivia.has(token);
        token = scanner.scan()
      ) {
        const start = scanner.getTokenPos();
        const end = scanner.getTextPos();
        if (
          token === ts.SyntaxKind.ShebangTrivia ||
          references.some(
            (reference) => start <= reference.pos && end >= reference.end,
          )
        )
          insertAt = afterLine(end);
      }
    }
    let updated = existing;
    if (newImports.length > 0 || newAliases.length > 0) {
      const prefix = existing.slice(0, insertAt);
      updated =
        prefix +
        (prefix !== "" && !prefix.endsWith("\n") ? "\n" : "") +
        (await formatStatements([...newImports, ...newAliases])) +
        existing.slice(insertAt);
    }
    updated +=
      (updated.endsWith("\n") ? "\n" : "\n\n") +
      (await formatStatements(handlers));
    await fs.writeFile(fullPath, updated);
  }

  /**
   * Returns the path of the `_.context.ts` file that is nearest to `path` in
   * the directory hierarchy, relative to the script's output directory.
   *
   * @param destination - Output root directory.
   * @param path - Repository-relative path of the script being generated.
   */
  public findContextPath(
    destination: string,
    path: string,
    logicalPath?: string,
  ): string {
    return pathRelative(
      nodePath.join(destination, nodePath.dirname(path)),
      this.nearestContextFile(destination, path, logicalPath),
    );
  }

  /**
   * Walks up the directory tree from `path` to find the nearest
   * `_.context.ts` file, falling back to `routes/_.context.ts` at the root.
   *
   * @param destination - Output root directory.
   * @param path - Repository-relative path to start from.
   */
  public nearestContextFile(
    destination: string,
    path: string,
    logicalPath?: string,
  ): string {
    // Operation contracts describe the endpoint itself, not just its parent.
    const parts = path
      .replace(/(?:\.types)?\.ts$/u, "")
      .split("/")
      .filter((part) => part !== ".");
    const pathsIndex = parts[0] === "types" ? parts.indexOf("paths") : -1;
    let directory =
      pathsIndex === 1 || pathsIndex === 2
        ? ["routes", ...parts.slice(pathsIndex + 1)].join("/")
        : parts.join("/");

    if (logicalPath !== undefined)
      directory = this.routeLayout.file(
        [
          "routes",
          ...routePathToFilePath(logicalPath, this.pathParameterStyle)
            .split("/")
            .filter(Boolean),
        ].join("/"),
      );

    while (directory !== "." && directory !== "routes") {
      const candidate = nodePath.join(destination, directory, "_.context.ts");
      if (existsSync(candidate)) {
        return candidate;
      }
      directory = pathDirname(directory);
    }

    return nodePath.join(destination, "routes", "_.context.ts");
  }
}

function renameTypeRoot(type: ts.TypeNode, name: string): ts.TypeNode {
  return ts.isIndexedAccessTypeNode(type)
    ? ts.factory.updateIndexedAccessTypeNode(
        type,
        renameTypeRoot(type.objectType, name),
        type.indexType,
      )
    : typeReference(name);
}
