import {
  generateSchemas,
  type SchemaTypeOptions,
} from "@counterfact/generator";
import type { PathParameterStyle } from "@counterfact/openapi";

import type { SpecConfig } from "../app.js";
import { pathJoin } from "../util/forward-slash-path.js";

/**
 * Options that start servers, watchers, or simulator generation.
 */
export const STANDALONE_CONFLICTING_OPTIONS = [
  "generate",
  "generateRoutes",
  "generateTypes",
  "watch",
  "watchRoutes",
  "watchTypes",
  "serve",
  "repl",
  "buildCache",
  "prune",
] as const;

const toFlag = (option: string): string =>
  `--${option.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`;

const outputDirectory = (...segments: string[]): string =>
  pathJoin(...segments)
    .replace(/\/+$/u, "")
    .replace(/^\.$/u, "");

export const SCHEMAS_ONLY_FLAG = "--generate-schemas-only";

export interface StandaloneValidationInput {
  /** Conflicting options that were explicitly passed on the command line. */
  conflictingOptions: readonly string[];
  /** Whether the user supplied the destination instead of relying on the default. */
  destinationProvided: boolean;
  source: string;
  specs?: SpecConfig[] | undefined;
}

/**
 * Reject conflicting actions and output directories shared by multiple specs.
 */
export function validateStandaloneOptions({
  conflictingOptions,
  destinationProvided,
  source,
  specs,
}: StandaloneValidationInput): void {
  if (conflictingOptions.length > 0) {
    throw new Error(
      `${SCHEMAS_ONLY_FLAG} cannot be combined with ${conflictingOptions.map(toFlag).join(", ")}.`,
    );
  }

  if (!destinationProvided) {
    throw new Error(
      `${SCHEMAS_ONLY_FLAG} requires a destination directory, for example: counterfact openapi.yaml ./schemas ${SCHEMAS_ONLY_FLAG}`,
    );
  }

  const entries = specs ?? [{ source, group: "" }];

  if (entries.length === 0 || entries.some((entry) => entry.source === "_")) {
    throw new Error(`${SCHEMAS_ONLY_FLAG} requires an OpenAPI document.`);
  }

  if (entries.length > 1 && entries.some((entry) => entry.group === "")) {
    throw new Error(
      `${SCHEMAS_ONLY_FLAG} requires every spec to define a non-empty group when more than one spec is configured.`,
    );
  }

  const seen = new Set<string>();
  const versionedByGroup = new Map<string, boolean>();

  for (const entry of entries) {
    const version = entry.version?.trim() ?? "";
    const directory = outputDirectory(entry.group, version);

    if (seen.has(directory)) {
      throw new Error(
        `${SCHEMAS_ONLY_FLAG} found more than one spec for group ${JSON.stringify(entry.group)} and version ${JSON.stringify(version)}; each group and version must write to a unique output directory (${JSON.stringify(directory)}).`,
      );
    }

    seen.add(directory);

    const group = outputDirectory(entry.group);
    const wasVersioned = versionedByGroup.get(group);

    if (wasVersioned !== undefined && wasVersioned !== (version !== "")) {
      throw new Error(
        `${SCHEMAS_ONLY_FLAG} cannot mix versioned and unversioned specs in group ${JSON.stringify(entry.group)}.`,
      );
    }

    versionedByGroup.set(group, version !== "");
  }
}

export interface StandaloneRunInput {
  basePath: string;
  overlays: readonly string[];
  pathParameterStyle?: PathParameterStyle | undefined;
  source: string;
  specs?: SpecConfig[] | undefined;
  typeOptions?: SchemaTypeOptions;
}

/**
 * Writes the schema files for every spec under its group and
 * version. Specs run one at a time so output is deterministic.
 */
export async function generateStandalone({
  basePath,
  overlays,
  pathParameterStyle,
  source,
  specs,
  typeOptions,
}: StandaloneRunInput): Promise<number> {
  let count = 0;
  const entries = specs ?? [{ source, group: "" }];
  for (const spec of entries) {
    const destination = spec.group ? pathJoin(basePath, spec.group) : basePath;
    count += (
      await generateSchemas({
        spec: spec.source,
        destination,
        overlays: spec.overlays ?? overlays,
        version: spec.version?.trim() ?? "",
        typeOptions,
        pathParameterStyle,
      })
    ).length;
  }
  return count;
}
