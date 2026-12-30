import type { PathParameterStyle } from "@counterfact/openapi";
import type ts from "typescript";

import { typeReference } from "./ast.js";
import { namedSchemaCoders } from "./component-coders.js";
import { pathJoin } from "./forward-slash-path.js";
import type { Requirement } from "./requirement.js";
import { SchemaTypeCoder } from "./schema-type-coder.js";
import { ScriptRegistry } from "./script-registry.js";
import type { Script } from "./script.js";
import type { Specification } from "./specification.js";

export function registerCanonicalSchemas(
  specification: Specification,
  version: string,
  repository: ScriptRegistry,
  collection = "components/schemas",
): void {
  for (const [, coder] of namedSchemaCoders(
    specification,
    version,
    collection,
  )) {
    repository.get(coder.modulePath()).exportType(coder);
  }
}

export async function canonicalModules(
  repository: ScriptRegistry,
  version: string,
  collection = "components/schemas",
): Promise<readonly { path: string; script: Script }[]> {
  await repository.finished();

  const schemaPrefix = `${pathJoin("types", version, collection)}/`;
  const schemaScripts = Array.from(repository.scripts).filter(([path]) =>
    path.startsWith(schemaPrefix),
  );

  for (const [path, script] of schemaScripts) {
    const unsupportedImport =
      script.externalImport.values().next().value?.modulePath ??
      [...script.imports.values()]
        .map((entry) => entry.script.path)
        .find((importedPath) => !importedPath.startsWith(schemaPrefix));

    if (unsupportedImport !== undefined) {
      throw new Error(
        `Cannot generate schema ${JSON.stringify(path.slice(schemaPrefix.length).replace(/\.ts$/u, ""))} on its own: it depends on ${JSON.stringify(unsupportedImport)}, which is not a schema.`,
      );
    }
  }

  return schemaScripts.map(([path, script]) => ({
    path: repository.outputPath(path).slice(schemaPrefix.length),
    script,
  }));
}

interface SchemaBinding {
  /** Export name in the generated module. */
  readonly name: string;
  /** TypeScript output file relative to the schema directory. */
  readonly path: string;
}

/** Prepare the complete schema output before rendering operation-specific types. */
export async function prepareCanonicalSchemas(
  specification: Specification,
  pathParameterStyle: PathParameterStyle = "braces",
) {
  const collection =
    specification.getRequirement("#/swagger") === undefined
      ? "components/schemas"
      : "definitions";
  const registry = new ScriptRegistry("types/", pathParameterStyle);
  registerCanonicalSchemas(specification, "", registry, collection);
  const modules = await canonicalModules(registry, "", collection);
  const bindings = new Map<string, SchemaBinding>();

  for (const { path, script } of modules) {
    for (const [name, entry] of script.exports) {
      // Delegation returns the immediate target, including named aliases.
      const target = (await entry.promise)?.requirement;
      if (target && !bindings.has(target.url)) {
        bindings.set(target.url, { name, path });
      }
    }
  }

  const files = modules.map(({ path, script }) => ({
    path,
    contents: () => script.contents(),
  }));

  function type(
    schema: Requirement,
    importBinding: (binding: SchemaBinding) => string,
  ): ts.TypeNode {
    const active = new Set<string>();
    // The renderer intercepts every reference, so this script receives no exports.
    const script = new ScriptRegistry("types/").get("inline.ts");

    class InlineSchemaTypeCoder extends SchemaTypeCoder {
      protected override child(requirement: Requirement): SchemaTypeCoder {
        return new InlineSchemaTypeCoder(requirement);
      }

      public override write(target: Script): ts.TypeNode {
        if (!this.requirement.isReference) return this.writeCode(target);
        const requirement = this.requirement.reference();
        const binding = bindings.get(requirement.url);
        if (binding) return typeReference(importBinding(binding));
        if (active.has(requirement.url)) {
          throw new Error(
            `Cannot inline recursive schema ${this.requirement.refUrl!}`,
          );
        }

        active.add(requirement.url);
        try {
          return this.child(requirement).write(target);
        } finally {
          active.delete(requirement.url);
        }
      }
    }

    return new InlineSchemaTypeCoder(schema).write(script);
  }

  return { files, type };
}

export type CanonicalSchemas = Awaited<
  ReturnType<typeof prepareCanonicalSchemas>
>;
