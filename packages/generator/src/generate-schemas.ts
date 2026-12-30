import {
  isPathParameterStyle,
  type PathParameterStyle,
} from "@counterfact/openapi";
import {
  canonicalModules,
  registerCanonicalSchemas,
} from "./canonical-schemas.js";
import { ScriptRegistry } from "./script-registry.js";
import { Specification } from "./specification.js";
import type { SchemaTypeOptions } from "./type-options.js";
import { writeGeneratedFiles } from "./write-generated-files.js";

export interface GenerateSchemasOptions {
  /** OpenAPI document path or URL. */
  spec: string;
  /** Root directory for generated files. */
  destination: string;
  /** Overlay document paths or URLs, applied in order. */
  overlays?: readonly string[];
  /** Optional output subdirectory for the schema modules. */
  version?: string;
  /** Schema declaration settings. */
  typeOptions?: SchemaTypeOptions;
  pathParameterStyle?: PathParameterStyle;
}

/**
 * Writes canonical schema modules directly to the destination, with an optional
 * version subdirectory. Returns generated file paths relative to the destination.
 */
export async function generateSchemas({
  spec,
  destination,
  overlays,
  version = "",
  typeOptions = {},
  pathParameterStyle = "braces",
}: GenerateSchemasOptions): Promise<string[]> {
  if (!isPathParameterStyle(pathParameterStyle))
    throw new Error(
      "Invalid path parameter style: expected braces or underscore.",
    );
  const specification = await Specification.fromFile(spec, overlays);
  specification.typeOptions = typeOptions;

  if (specification.getRequirement("#/swagger") !== undefined) {
    throw new Error(
      "Schema-only generation does not support Swagger 2.0 documents because their schemas live under #/definitions. Convert the document to OpenAPI 3.x first.",
    );
  }

  const repository = new ScriptRegistry("types/", pathParameterStyle);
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
