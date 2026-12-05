import fs from "node:fs/promises";

import { adoptSpellings } from "./adopt-spellings.js";
import { namedSchemaCoders } from "./component-coders.js";
import { ensureDirectoryExists } from "./ensure-directory-exists.js";
import { pathJoin } from "./forward-slash-path.js";
import { resolveDestinationPath } from "./output-path.js";
import { ScriptRegistry } from "./script-registry.js";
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

    for (const [, coder] of namedSchemaCoders(specification, version)) {
      repository.get(coder.modulePath()).exportType(coder);
    }
    return repository;
  },

  async write(
    repository: ScriptRegistry,
    destination: string,
    version: string,
  ): Promise<string[]> {
    await repository.finished();

    const schemaPrefix = `${pathJoin("types", version, "components", "schemas")}/`;
    const outputPrefix = version === "" ? "" : `${version}/`;
    const schemaScripts = Array.from(repository.scripts).filter(([path]) =>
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
        outputPrefix + repository.outputPath(path).slice(schemaPrefix.length),
      script,
    }));

    await adoptSpellings(
      destination,
      outputs.map(({ outputPath }) => outputPath),
    );

    await Promise.all(
      outputs.map(async ({ outputPath, script }) => {
        const fullPath = resolveDestinationPath(destination, outputPath);

        await ensureDirectoryExists(fullPath);
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- The destination path has already been checked.
        await fs.writeFile(fullPath, await script.contents());
      }),
    );

    return outputs.map(({ outputPath }) => outputPath);
  },
};
