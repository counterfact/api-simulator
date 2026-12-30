import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import nodePath from "node:path";
/* eslint-disable security/detect-non-literal-fs-filename -- generated files are written under the caller-provided destination tree. */

import createDebug from "debug";
import { assertPathParameterStyleCompatible } from "@counterfact/openapi";

import { centralTypes } from "./central-types.js";
import { ensureDirectoryExists } from "../util/ensure-directory-exists.js";
import { OperationCoder } from "./operation-coder.js";
import {
  assertNoNormalizedPathCollisions,
  normalizeOpenApiPath,
} from "./openapi-path.js";
import type { SecurityScheme } from "./operation-type-coder.js";
import {
  Requirement,
  type Specification,
  pathOperations,
} from "@counterfact/generator/typescript";
import type { Repository } from "./repository.js";

const debug = createDebug("counterfact:typescript-generator:generate");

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

/**
 * Initialises the `.cache` directory that holds compiled JS output.
 *
 * Creates a `.gitignore` file that excludes the `.cache` sub-directory and a
 * `README.md` inside `.cache` that explains its purpose.
 *
 * @param destination - The root output directory.
 */
export async function prepareCache(destination: string): Promise<void> {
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
}

/** Registers route scaffolding and companion types for one specification. */
export async function registerMockRoutes(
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
  assertPathParameterStyleCompatible(
    openApiPaths,
    repository.pathParameterStyle,
  );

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
}
