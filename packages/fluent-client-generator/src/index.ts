import { once } from "node:events";
import { lstat } from "node:fs/promises";
import { resolve } from "node:path";

import type { SchemaTypeOptions } from "@counterfact/generator";
import { Specification } from "@counterfact/generator/typescript";
import {
  getLocalOpenApiSourcePaths,
  isPathParameterStyle,
  type PathParameterStyle,
} from "@counterfact/openapi";
import { watch } from "chokidar";

import { generateFetchClient } from "./generate-fetch-client.js";
import {
  generateConsolidatedClient,
  generateVersionedClient,
  type ClientVersion,
} from "./generate-versioned-client.js";

export interface FluentClientSpec {
  /** OpenAPI document path or URL. */
  source: string;
  /** Output directory relative to the destination. Required for multiple specs. */
  group?: string;
  /** Optional version subdirectory within the group. */
  version?: string;
  /** Route prefix for this version in the group and root client. */
  prefix?: string;
  /** Ordered overlay sources for this spec. Replaces the top-level overlays. */
  overlays?: readonly string[];
}

export interface GenerateFluentClientOptions {
  /** An OpenAPI document path or URL, or one or more spec descriptors. */
  spec: string | FluentClientSpec | readonly FluentClientSpec[];
  /** Root directory for generated files. */
  destination: string;
  /** Overlay document paths or URLs, applied in order. */
  overlays?: readonly string[];
  /** Schema declaration settings. */
  typeOptions?: SchemaTypeOptions;
  pathParameterStyle?: PathParameterStyle;
}

export type FluentClientUpdate =
  { files: readonly string[] } | { error: unknown };

export interface FluentClientWatch {
  /** Files written by the initial generation, relative to the destination. */
  files: readonly string[];
  close(): Promise<void>;
}

function isSpecList(
  spec: GenerateFluentClientOptions["spec"],
): spec is readonly FluentClientSpec[] {
  return Array.isArray(spec);
}

function validateSegments(segments: string[], kind: "group" | "version"): void {
  if (
    segments.some(
      (part) =>
        part === "" ||
        /[<>:"\\|?*]/u.test(part) ||
        Array.from(part).some((character) => character.charCodeAt(0) < 32) ||
        /[. ]$/u.test(part) ||
        /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part),
    )
  ) {
    const layout = kind === "group" ? "relative directory" : "directory name";
    throw new Error(`The spec ${kind} must be a portable ${layout}.`);
  }
}

function overlaySources(overlays: readonly string[]): readonly string[] {
  if (
    !Array.isArray(overlays) ||
    overlays.some(
      (source) => typeof source !== "string" || source.trim() === "",
    )
  ) {
    throw new Error(
      "Overlays must be paths or URLs to OpenAPI overlay documents.",
    );
  }
  return overlays;
}

function planSpec(entry: FluentClientSpec, overlays: readonly string[]) {
  if (
    !entry ||
    typeof entry.source !== "string" ||
    entry.source.trim() === "" ||
    entry.source === "_"
  ) {
    throw new Error(
      "Supply an OpenAPI document for each Fetch client to generate.",
    );
  }
  const { source, group = "", version: label = "", prefix = "" } = entry;
  if (typeof group !== "string") {
    throw new Error("The spec group must be a portable relative directory.");
  }
  if (typeof label !== "string" || label.includes("/")) {
    throw new Error("The spec version must be a portable directory name.");
  }
  if (typeof prefix !== "string") {
    throw new Error("The spec prefix must be a string.");
  }
  const version = label.trim();
  const groupParts = group === "" ? [] : group.split("/");
  validateSegments(groupParts, "group");
  if (version !== "") validateSegments([version], "version");
  const outputParts = version === "" ? groupParts : [...groupParts, version];
  return {
    source,
    group,
    version,
    prefix,
    groupParts,
    outputParts,
    overlays: overlaySources(entry.overlays ?? overlays),
  };
}

type PlannedSpec = ReturnType<typeof planSpec>;

function validateLayout(entries: readonly PlannedSpec[]): void {
  const groupModes = new Map<string, boolean>();
  const directorySpellings = new Map<string, string>();
  const leaves = new Set<string>();

  for (const { group, version, outputParts } of entries) {
    const versioned = version !== "";
    const previousMode = groupModes.get(group);
    if (previousMode !== undefined && previousMode !== versioned) {
      throw new Error(
        `Cannot mix versioned and unversioned specs in group ${JSON.stringify(group)}.`,
      );
    }
    groupModes.set(group, versioned);

    const directory = outputParts.join("/");
    const folded = directory.toLowerCase();
    if (leaves.has(folded)) {
      throw new Error(
        `More than one spec writes to output directory ${JSON.stringify(directory)}.`,
      );
    }
    leaves.add(folded);

    for (const [index] of outputParts.entries()) {
      const path = outputParts.slice(0, index + 1).join("/");
      const key = path.toLowerCase();
      const spelling = directorySpellings.get(key);
      if (spelling !== undefined && spelling !== path) {
        throw new Error(
          `Output directories ${JSON.stringify(spelling)} and ${JSON.stringify(path)} differ only by case.`,
        );
      }
      directorySpellings.set(key, path);
    }
  }

  const entryPoints = new Set([
    "",
    ...leaves,
    ...[...groupModes.keys()].map((group) => group.toLowerCase()),
  ]);
  for (const { group, version, outputParts } of entries) {
    if (version !== "" && leaves.has(group.toLowerCase())) {
      throw new Error(
        `Group entry point ${JSON.stringify(group)} overlaps a client output directory.`,
      );
    }
    for (const [index, part] of outputParts.entries()) {
      const parent = outputParts.slice(0, index).join("/").toLowerCase();
      const name = part.toLowerCase();
      if (
        (name === "index.ts" && entryPoints.has(parent)) ||
        (leaves.has(parent) &&
          ["types", "response-validators.ts"].includes(name))
      ) {
        throw new Error(
          `Output directory ${JSON.stringify(outputParts.join("/"))} overlaps generated client files.`,
        );
      }
    }
  }
}

function planGeneration({
  spec,
  destination,
  overlays = [],
  typeOptions,
  pathParameterStyle = "braces",
}: GenerateFluentClientOptions) {
  if (!isPathParameterStyle(pathParameterStyle))
    throw new Error(
      "Invalid path parameter style: expected braces or underscore.",
    );
  if (typeof destination !== "string" || destination.trim() === "") {
    throw new Error(
      "Supply a destination directory, for example: fluent-client-generator openapi.yaml ./client.",
    );
  }
  const specs =
    typeof spec === "string"
      ? [{ source: spec }]
      : isSpecList(spec)
        ? spec
        : [spec];
  if (specs.length === 0) {
    throw new Error(
      "Supply an OpenAPI document for each Fetch client to generate.",
    );
  }
  const entries = specs.map((entry) => planSpec(entry, overlays));
  if (entries.length > 1 && entries.some(({ group }) => group === "")) {
    throw new Error(
      "Every spec must define a non-empty group when more than one spec is configured.",
    );
  }
  validateLayout(entries);
  return {
    entries,
    destination: resolve(destination),
    typeOptions,
    pathParameterStyle,
  };
}

async function checkOutputDirectory(
  root: string,
  parts: readonly string[],
): Promise<void> {
  let directory = root;
  for (const part of parts) {
    directory = resolve(directory, part);
    try {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- The group and version segments have been checked as portable relative segments.
      if (!(await lstat(directory)).isDirectory()) {
        throw new Error(
          `Client output path ${JSON.stringify(directory)} must be a directory within the selected output.`,
        );
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

async function generate(
  {
    entries,
    destination,
    typeOptions,
    pathParameterStyle,
  }: ReturnType<typeof planGeneration>,
  consolidate = true,
): Promise<string[]> {
  const specifications = await Promise.all(
    entries.map(async (entry) => {
      await checkOutputDirectory(destination, entry.outputParts);
      const specification = await Specification.fromFile(
        entry.source,
        entry.overlays,
      );
      if (typeOptions) specification.typeOptions = typeOptions;
      return [entry, specification] as const;
    }),
  );

  const files: string[] = [];
  const versionsByGroup = new Map<string, ClientVersion[]>();
  for (const [
    { group, groupParts, version, prefix },
    specification,
  ] of specifications) {
    const written = await generateFetchClient(
      specification,
      resolve(destination, ...groupParts),
      version,
      pathParameterStyle,
    );
    files.push(...written.map((path) => [...groupParts, path].join("/")));
    if (version !== "") {
      const versions = versionsByGroup.get(group) ?? [];
      versions.push({ version, prefix });
      versionsByGroup.set(group, versions);
    }
  }

  for (const [group, versions] of versionsByGroup) {
    const written = await generateVersionedClient(
      resolve(destination, group),
      versions,
    );
    files.push(
      ...written.map((path) => (group === "" ? path : `${group}/${path}`)),
    );
  }
  if (consolidate) {
    files.push(...(await generateConsolidatedClient(destination, entries)));
  }
  return files;
}

/** Generates fluent Fetch clients and returns paths relative to the destination. */
export async function generateFluentClient(
  input: GenerateFluentClientOptions,
): Promise<string[]> {
  return generate(planGeneration(input));
}

/**
 * Generates clients and regenerates them after local documents or overlays change.
 * Failed saves are reported to onUpdate and later saves can still regenerate.
 */
export async function watchFluentClient(
  input: GenerateFluentClientOptions,
  onUpdate?: (update: FluentClientUpdate) => void,
): Promise<FluentClientWatch> {
  const plan = planGeneration(input);
  const entriesByGroup = new Map<string, PlannedSpec[]>();
  const watchedPaths = new Set<string>();
  const groupsByPath = new Map<string, Set<string>>();
  const keyForPath = (path: string) =>
    process.platform === "win32" ? path.toLowerCase() : path;
  for (const entry of plan.entries) {
    const entries = entriesByGroup.get(entry.group) ?? [];
    entries.push(entry);
    entriesByGroup.set(entry.group, entries);
    for (const path of getLocalOpenApiSourcePaths([
      entry.source,
      ...entry.overlays,
    ])) {
      const key = keyForPath(path);
      watchedPaths.add(path);
      const groups = groupsByPath.get(key) ?? new Set<string>();
      groups.add(entry.group);
      groupsByPath.set(key, groups);
    }
  }
  if (watchedPaths.size === 0) {
    return { files: await generate(plan), close: async () => {} };
  }

  const watcher = watch([...watchedPaths], {
    ignoreInitial: true,
    usePolling: process.platform === "win32",
  });
  let closing: Promise<void> | undefined;
  let pending = Promise.resolve();
  const close = () => (closing ??= watcher.close().then(() => pending));

  try {
    await once(watcher, "ready");
    const initial = generate(plan);
    pending = initial.then(
      () => undefined,
      () => undefined,
    );
    watcher.on("error", (error) => onUpdate?.({ error }));
    watcher.on("all", (event, path) => {
      if (event !== "add" && event !== "change" && event !== "unlink") return;
      const groups = groupsByPath.get(keyForPath(resolve(path)));
      if (!groups) return;
      const attempt = pending.then(async () => {
        for (const group of groups) {
          if (closing) return undefined;
          let update: FluentClientUpdate;
          try {
            update = {
              files: await generate(
                { ...plan, entries: entriesByGroup.get(group)! },
                false,
              ),
            };
          } catch (error) {
            update = { error };
          }
          if (!closing) onUpdate?.(update);
        }
        return undefined;
      });
      pending = attempt.catch(() => undefined);
    });
    return { files: await initial, close };
  } catch (error) {
    await close();
    throw error;
  }
}
