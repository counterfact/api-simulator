import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import nodePath from "node:path";
/* eslint-disable security/detect-non-literal-fs-filename -- generated files are written under the caller-provided destination tree. */

import createDebug from "debug";

import { centralTypes } from "./central-types.js";
import { ensureDirectoryExists } from "./ensure-directory-exists.js";
import { OperationCoder } from "./operation-coder.js";
import {
  assertNoNormalizedPathCollisions,
  normalizeOpenApiPath,
} from "./openapi-path.js";
import type { SecurityScheme } from "./operation-type-coder.js";
import { pathOperations } from "./path-operations.js";
import { Requirement } from "./requirement.js";
import type { Repository } from "./repository.js";
import type { Specification } from "./specification.js";

const debug = createDebug("counterfact:typescript-generator:generate");

export interface MockServerOptions {
  prune?: boolean;
  routes?: boolean;
  types?: boolean;
}

/**
 * Reads and returns the `#/paths` requirement from `specification`.
 *
 * Returns an empty set for a missing `paths` key and reports read errors.
 *
 * @param specification - The loaded OpenAPI specification.
 */
async function getPathsFromSpecification(
  specification: Specification,
): Promise<ReturnType<Specification["getRequirement"]>> {
  try {
    return (
      specification.getRequirement("#/paths") ??
      new Requirement({}, "#/paths", specification)
    );
  } catch (error) {
    process.stderr.write(
      `Could not find #/paths in the specification.\n${error as string}\n`,
    );

    return new Requirement({}, "#/paths", specification);
  }
}

/** Generates the simulator's route scaffolding and companion type files. */
export const mockServerPlugin = {
  /**
   * Initialises the `.cache` directory that holds compiled JS output.
   *
   * Creates a `.gitignore` file that excludes the `.cache` sub-directory and a
   * `README.md` inside `.cache` that explains its purpose.
   *
   * @param destination - The root output directory.
   */
  async prepare(destination: string): Promise<void> {
    debug("initializing the .cache directory");

    const gitignorePath = nodePath.join(destination, ".gitignore");
    const cacheReadmePath = nodePath.join(destination, ".cache", "README.md");

    debug("ensuring the directory containing .gitgnore exists");

    await ensureDirectoryExists(gitignorePath);

    debug("creating the .gitignore file if it doesn't already exist");

    if (!existsSync(gitignorePath)) {
      await fs.writeFile(gitignorePath, ".cache\n", "utf8");
    }

    debug("creating the .cache/README.md file");

    await ensureDirectoryExists(cacheReadmePath);
    await fs.writeFile(
      cacheReadmePath,
      "This directory contains compiled JS files from the paths directory. Do not edit these files directly.\n",
      "utf8",
    );

    debug("done initializing the .cache directory");
  },

  async register(
    specification: Specification,
    repository: Repository,
    version: string,
  ): Promise<void> {
    debug("reading the #/paths from the specification");

    centralTypes(repository).addComponents(specification, version);

    const paths = await getPathsFromSpecification(specification);

    debug("got %i paths", paths?.map?.length ?? 0);

    const openApiPaths = paths.map((_pathDefinition, key) => key);

    assertNoNormalizedPathCollisions(openApiPaths);

    const securityRequirement = specification.getRequirement(
      "#/components/securitySchemes",
    );

    const securitySchemes = Object.values(
      (securityRequirement?.data as Record<string, unknown>) ?? {},
    ) as SecurityScheme[];

    paths.forEach((pathDefinition, key) => {
      debug("processing path %s", key);

      const normalizedPath = normalizeOpenApiPath(key);
      const path = normalizedPath === "/" ? "/index" : normalizedPath;
      const routeFile = `routes${path}.ts`;
      repository.recordRouteFile(routeFile);
      for (const [operation, requestMethod] of pathOperations(pathDefinition)) {
        repository
          .route(routeFile, normalizedPath)
          .export(
            new OperationCoder(
              operation,
              version,
              requestMethod,
              securitySchemes,
            ),
          );
      }
    });
  },

  write(
    destination: string,
    repository: Repository,
    options: MockServerOptions,
    version: string,
  ): Promise<void> {
    return repository.writeFiles(destination, {
      ...options,
      keepVersionsFile: version !== "",
    });
  },
};
