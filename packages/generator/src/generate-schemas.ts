import {
  canonicalModules,
  registerCanonicalSchemas,
} from "./canonical-schemas.js";
import { ScriptRegistry } from "./script-registry.js";
import { Specification } from "./specification.js";
import type { SchemaTypeOptions } from "./type-options.js";
import { writeGeneratedFiles } from "./write-generated-files.js";

export interface GenerateSchemasOptions {
  source: string;
  destination: string;
  overlays?: readonly string[];
  version?: string;
  typeOptions?: SchemaTypeOptions;
}

/**
 * Writes canonical schema modules directly to the destination, with an optional
 * version subdirectory. Returns generated file paths relative to the destination.
 */
export async function generateSchemas({
  source,
  destination,
  overlays,
  version = "",
  typeOptions = {},
}: GenerateSchemasOptions): Promise<string[]> {
  const specification = await Specification.fromFile(source, overlays);
  specification.typeOptions = typeOptions;

  if (specification.getRequirement("#/swagger") !== undefined) {
    throw new Error(
      "Schema-only generation does not support Swagger 2.0 documents because their schemas live under #/definitions. Convert the document to OpenAPI 3.x first.",
    );
  }

  const repository = new ScriptRegistry("types/");
  registerCanonicalSchemas(specification, version, repository);

  const outputPrefix = version === "" ? "" : `${version}/`;
  const modules = await canonicalModules(repository, version);
  return writeGeneratedFiles(
    destination,
    modules.map(({ path, script }) => ({
      outputPath: outputPrefix + path,
      contents: () => script.contents(),
    })),
  );
}
