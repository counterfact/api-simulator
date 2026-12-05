import createDebugger from "debug";
import ts from "typescript";

import {
  formatStatements,
  importDeclaration,
  objectExpression,
  typeAlias,
  unknownType,
  withComment,
} from "./ast.js";
import { escapePathForWindows } from "./windows-escape.js";
import { pathRelative, pathDirname } from "./forward-slash-path.js";
import type { Coder, ExportStatement } from "./coder.js";
import type { ScriptRegistry } from "./script-registry.js";

const debug = createDebugger("counterfact:typescript-generator:script");

interface ImportEntry {
  id: string;
  isDefault: boolean;
  isType: boolean;
  name: string;
  script: Script;
}

interface ExternalImportEntry {
  exportedName?: string;
  isDefault?: boolean;
  isType: boolean;
  modulePath: string;
}

interface RenderOptions {
  /** Final module specifiers, keyed by the local import name. */
  importPaths?: ReadonlyMap<string, string>;
  /** Declarations that appear after imports and before the usual declarations. */
  leadingDeclarations?: readonly ts.Statement[];
}

/** One generated module: coders register nodes; printing occurs after resolution. */
export class Script<Registry extends ScriptRegistry = ScriptRegistry> {
  public comments: string[] = [];
  public exports = new Map<string, ExportStatement>();
  public imports = new Map<string, ImportEntry>();
  public externalImport = new Map<string, ExternalImportEntry>();
  public cache = new Map<string, string>();
  public reservedNames = new Set<string>();
  public localTypes = new Map<string, ts.TypeNode>();
  public statementBuilders = new Map<string, () => ts.Statement[]>();

  public constructor(
    public repository: Registry,
    public path: string,
  ) {}

  public get relativePathToBase(): string {
    return this.path
      .split("/")
      .slice(0, -1)
      .map(() => "..")
      .join("/");
  }

  public firstUniqueName(
    coder: Coder,
    isType = false,
    isDefault = false,
  ): string {
    for (const name of coder.names()) {
      if (
        !this.reservedNames.has(name) &&
        (!this.imports.has(name) ||
          (this.imports.get(name)!.id === coder.exportId &&
            this.repository.outputPath(this.imports.get(name)!.script.path) ===
              this.repository.outputPath(coder.modulePath()) &&
            this.imports.get(name)!.isType === isType &&
            this.imports.get(name)!.isDefault === isDefault)) &&
        (!this.exports.has(name) ||
          (this.exports.get(name)!.id === coder.exportId &&
            this.exports.get(name)!.isType === isType &&
            this.exports.get(name)!.isDefault === isDefault)) &&
        !this.externalImport.has(name)
      )
        return name;
    }
    throw new Error(`could not find a unique name for ${coder.id}`);
  }

  public export(coder: Coder, isType = false, isDefault = false): string {
    const cacheKey = isDefault ? "default" : `${coder.id}:${isType}`;
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey)!;
    const name = this.firstUniqueName(coder, isType, isDefault);
    this.cache.set(cacheKey, name);

    const entry: ExportStatement = {
      done: false,
      id: coder.exportId,
      isDefault,
      isType,
      name,
      jsdoc: "",
      typeDeclaration: coder.typeDeclaration(this.exports, this),
    };
    this.exports.set(name, entry);
    entry.promise = coder
      .delegate()
      .then((available) => {
        entry.statements = available.exportDeclarations(this, name);
        if (entry.statements === undefined) entry.node = available.write(this);
        entry.jsdoc = available.jsdoc();
        return available;
      })
      .catch((error: Error) => {
        entry.node = isType ? unknownType() : objectExpression([]);
        entry.jsdoc = `/** error creating export "${name}" for ${this.path}: ${error.stack} */`;
        entry.error = error;
        return undefined;
      })
      .finally(() => {
        entry.done = true;
      });
    return name;
  }

  public exportDefault(coder: Coder, isType = false): void {
    this.export(coder, isType, true);
  }

  public import(
    coder: Coder,
    isType = false,
    isDefault = false,
    preferredName?: string,
  ): string {
    const modulePath = coder.modulePath();
    const key = `${coder.id}@${modulePath}:${isType}:${isDefault}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const script = this.repository.get(modulePath);
    if (script === this) return this.export(coder, isType, isDefault);
    let name: string;
    if (preferredName) {
      name = preferredName;
      let suffix = 2;
      while (
        this.imports.has(name) ||
        this.exports.has(name) ||
        this.externalImport.has(name) ||
        this.reservedNames.has(name)
      )
        name = preferredName + suffix++;
    } else name = this.firstUniqueName(coder, isType, isDefault);
    this.cache.set(key, name);
    const exportedName = script.export(coder, isType, isDefault);
    this.imports.set(name, {
      id: coder.exportId,
      isDefault,
      isType,
      name: exportedName,
      script,
    });
    debug("import %s as %s from %s", exportedName, name, modulePath);
    return name;
  }

  public importType(coder: Coder, preferredName?: string): string {
    return this.import(coder, true, false, preferredName);
  }
  public importDefault(coder: Coder, isType = false): string {
    return this.import(coder, isType, true);
  }

  public importExternal(
    name: string,
    modulePath: string,
    isType = false,
  ): string {
    const existing = [...this.externalImport].find(
      ([, entry]) =>
        entry.modulePath === modulePath &&
        entry.isType === isType &&
        entry.exportedName === name,
    );
    if (existing) return existing[0];
    let local = name;
    let suffix = 2;
    while (
      this.reservedNames.has(local) ||
      this.exports.has(local) ||
      this.imports.has(local) ||
      this.externalImport.has(local)
    )
      local = name + suffix++;
    this.externalImport.set(local, { isType, modulePath, exportedName: name });
    return local;
  }
  public importExternalType(name: string, path: string): string {
    return this.importExternal(name, path, true);
  }
  public exportType(coder: Coder): string {
    return this.export(coder, true);
  }

  public isInProgress(): boolean {
    return [...this.exports.values()].some((entry) => !entry.done);
  }

  public finished(): Promise<(Coder | undefined)[]> {
    return Promise.all(
      [...this.exports.values()].map((entry) => entry.promise!),
    );
  }

  public externalImportStatements(
    importPaths?: ReadonlyMap<string, string>,
  ): ts.ImportDeclaration[] {
    return Array.from(this.externalImport, ([name, entry]) =>
      importDeclaration(
        name,
        importPaths?.get(name) ?? entry.modulePath,
        entry.isType,
        entry.isDefault,
        entry.exportedName ?? name,
      ),
    );
  }

  public importStatements(): ts.ImportDeclaration[] {
    return Array.from(this.imports, ([name, entry]) => {
      const path = escapePathForWindows(
        pathRelative(
          pathDirname(this.repository.outputPath(this.path)),
          this.repository
            .outputPath(entry.script.path)
            .replace(/\.ts$/u, ".js"),
        ),
      );
      return importDeclaration(
        name,
        path.includes("../") ? path : `./${path}`,
        entry.isType,
        entry.isDefault,
        entry.name,
      );
    });
  }

  public exportStatements(): ts.Statement[] {
    return [...this.exports.values()].flatMap((entry) => {
      if (entry.statements !== undefined) return entry.statements;
      const node = entry.node!;
      if (entry.isType) {
        if (!ts.isTypeNode(node))
          throw new Error(`Expected a type node for ${entry.name}`);
        const declaration = withComment(
          typeAlias(entry.name!, node),
          entry.jsdoc,
        );
        if (!entry.isDefault) return [declaration];
        return [
          declaration,
          ts.factory.createExportDeclaration(
            undefined,
            true,
            ts.factory.createNamedExports([
              ts.factory.createExportSpecifier(false, entry.name!, "default"),
            ]),
          ),
        ];
      }
      if (ts.isTypeNode(node))
        throw new Error(`Expected an expression for ${entry.name}`);
      const statement = entry.isDefault
        ? ts.factory.createExportAssignment(undefined, false, node)
        : ts.factory.createVariableStatement(
            [ts.factory.createModifier(ts.SyntaxKind.ExportKeyword)],
            ts.factory.createVariableDeclarationList(
              [
                ts.factory.createVariableDeclaration(
                  entry.name!,
                  undefined,
                  entry.typeDeclaration,
                  node,
                ),
              ],
              ts.NodeFlags.Const,
            ),
          );
      return [withComment(statement, entry.jsdoc)];
    });
  }

  public async contents({
    importPaths,
    leadingDeclarations = [],
  }: RenderOptions = {}): Promise<string> {
    await this.finished();
    return formatStatements(
      [
        ...this.externalImportStatements(importPaths),
        ...this.importStatements(),
        ...leadingDeclarations,
        ...[...this.localTypes].map(([name, type]) =>
          typeAlias(name, type, false),
        ),
        ...this.exportStatements(),
        ...[...this.statementBuilders.values()].flatMap((build) => build()),
      ],
      this.comments,
    );
  }
}
