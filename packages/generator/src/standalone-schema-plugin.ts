import {
  canonicalModules,
  registerCanonicalSchemas,
} from "./canonical-schemas.js";
import { ScriptRegistry } from "./script-registry.js";
import { writeGeneratedFiles } from "./write-generated-files.js";
import type { Specification } from "./specification.js";

/** Generates standalone copies of the canonical schema modules. */
export const standaloneSchemaPlugin = {
  register(
    specification: Specification,
    version: string,
    repository = new ScriptRegistry("types/"),
  ): ScriptRegistry {
    if (specification.getRequirement("#/swagger") !== undefined) {
      throw new Error(
        "Schema-only generation does not support Swagger 2.0 documents because their schemas live under #/definitions. Convert the document to OpenAPI 3.x first.",
      );
    }

    registerCanonicalSchemas(specification, version, repository);
    return repository;
  },

  async write(
    repository: ScriptRegistry,
    destination: string,
    version: string,
  ): Promise<string[]> {
    const outputPrefix = version === "" ? "" : `${version}/`;
    const modules = await canonicalModules(repository, version);

    return writeGeneratedFiles(
      destination,
      modules.map(({ path, script }) => ({
        outputPath: outputPrefix + path,
        contents: () => script.contents(),
      })),
    );
  },
};
