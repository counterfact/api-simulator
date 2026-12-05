import {
  generateFetchClient,
  generateSchemas,
  generateConsolidatedClient,
  generateVersionedClient,
  type ClientVersion,
  type SchemaTypeOptions,
} from "@counterfact/generator";
import { Specification } from "@counterfact/generator/typescript";

import type { SpecConfig } from "../app.js";
import { pathJoin } from "../util/forward-slash-path.js";

/**
 * Options that start servers, watchers, or other generators.
 * Standalone generation selects a single output target.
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

export type StandaloneFlag = "--generate-schemas-only" | "--generate-client";

export interface StandaloneValidationInput {
  flag?: StandaloneFlag;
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
  flag = "--generate-schemas-only",
  conflictingOptions,
  destinationProvided,
  source,
  specs,
}: StandaloneValidationInput): void {
  if (conflictingOptions.length > 0) {
    throw new Error(
      `${flag} cannot be combined with ${conflictingOptions.map(toFlag).join(", ")}.`,
    );
  }

  if (!destinationProvided) {
    const directory = flag === "--generate-schemas-only" ? "schemas" : "client";
    throw new Error(
      `${flag} requires a destination directory, for example: counterfact openapi.yaml ./${directory} ${flag}`,
    );
  }

  const entries = specs ?? [{ source, group: "" }];

  if (entries.length === 0 || entries.some((entry) => entry.source === "_")) {
    throw new Error(`${flag} requires an OpenAPI document.`);
  }

  if (entries.length > 1 && entries.some((entry) => entry.group === "")) {
    throw new Error(
      `${flag} requires every spec to define a non-empty group when more than one spec is configured.`,
    );
  }

  const seen = new Set<string>();
  const versionedByGroup = new Map<string, boolean>();

  for (const entry of entries) {
    const version = entry.version?.trim() ?? "";
    const directory = outputDirectory(entry.group, version);

    if (seen.has(directory)) {
      throw new Error(
        `${flag} found more than one spec for group ${JSON.stringify(entry.group)} and version ${JSON.stringify(version)}; each group and version must write to a unique output directory (${JSON.stringify(directory)}).`,
      );
    }

    seen.add(directory);

    const group = outputDirectory(entry.group);
    const wasVersioned = versionedByGroup.get(group);

    if (wasVersioned !== undefined && wasVersioned !== (version !== "")) {
      throw new Error(
        `${flag} cannot mix versioned and unversioned specs in group ${JSON.stringify(entry.group)}.`,
      );
    }

    versionedByGroup.set(group, version !== "");
  }
}

export interface StandaloneRunInput {
  target?: "schemas" | "client";
  basePath: string;
  overlays: readonly string[];
  source: string;
  specs?: SpecConfig[] | undefined;
  typeOptions?: SchemaTypeOptions;
}

/**
 * Writes the requested standalone output for every spec under its group and
 * version. Specs run one at a time so output is deterministic.
 */
export async function generateStandalone({
  basePath,
  overlays,
  source,
  specs,
  target = "schemas",
  typeOptions,
}: StandaloneRunInput): Promise<number> {
  let count = 0;
  const clientsByGroup = new Map<string, ClientVersion[]>();
  const entries = specs ?? [{ source, group: "" }];
  for (const spec of entries) {
    const destination = spec.group ? pathJoin(basePath, spec.group) : basePath;
    const version = spec.version?.trim() ?? "";
    const specOverlays = spec.overlays ?? overlays;

    if (target === "schemas") {
      count += (
        await generateSchemas({
          source: spec.source,
          destination,
          overlays: specOverlays,
          version,
          typeOptions,
        })
      ).length;
    } else {
      const specification = await Specification.fromFile(
        spec.source,
        specOverlays,
      );
      specification.typeOptions = typeOptions ?? {};
      count += (await generateFetchClient(specification, destination, version))
        .length;
      if (version !== "") {
        const versions = clientsByGroup.get(destination) ?? [];
        versions.push({ version, prefix: spec.prefix ?? "" });
        clientsByGroup.set(destination, versions);
      }
    }
  }

  for (const [destination, versions] of clientsByGroup) {
    count += (await generateVersionedClient(destination, versions)).length;
  }

  if (target === "client") {
    count += (
      await generateConsolidatedClient(
        basePath,
        entries.map(({ group, prefix, version }) => ({
          group,
          prefix: prefix ?? "",
          version: version?.trim() ?? "",
        })),
        "",
      )
    ).length;
  }
  return count;
}
