import { lstat } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import {
  Specification,
  type GenerationInput,
  type GenerationPlugin,
} from "@counterfact/generator/experimental";
import { resolve as resolveImport } from "import-meta-resolve";

import type { StandaloneRunInput } from "./generate-standalone.js";

function directorySegments(value: unknown, label: string): string[] {
  if (typeof value === "string") {
    const segments = value.split("/");
    if (
      segments.every(
        (part) =>
          part !== "" &&
          !/[<>:"\\|?*]/u.test(part) &&
          Array.from(part).every(
            (character) => character.charCodeAt(0) >= 32,
          ) &&
          !/[. ]$/u.test(part) &&
          !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part),
      )
    ) {
      return segments;
    }
  }
  throw new Error(`${label} must be a portable relative directory.`);
}

async function resolveOutput(
  basePath: string,
  parts: readonly string[],
): Promise<string> {
  let directory = basePath;
  for (const part of parts) {
    directory = resolve(directory, part);
    try {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- Every segment is validated before resolving it under the selected root.
      const stat = await lstat(directory);
      if (!stat.isDirectory()) {
        throw new Error(
          `Plugin output path ${JSON.stringify(directory)} must be a directory within the selected output.`,
        );
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return directory;
}

function assertSeparateDirectories(directories: readonly string[][]): void {
  const sorted = directories
    .map((parts) => parts.join("/").toLowerCase())
    .sort();
  const seen = new Set<string>();
  for (const directory of sorted) {
    const parts = directory.split("/");
    if (
      seen.has(directory) ||
      parts.some((_, index) => seen.has(parts.slice(0, index).join("/")))
    ) {
      throw new Error(
        "Generation output directories must be distinct and cannot be nested.",
      );
    }
    seen.add(directory);
  }
}

function planPlugins(config: unknown) {
  if (!Array.isArray(config) || config.length === 0) {
    throw new Error(
      "--generate-plugins requires a non-empty plugins list in the config file.",
    );
  }

  const plugins = (config as unknown[]).map((entry, index) => {
    const label = `Plugin ${index + 1}`;
    if (
      typeof entry !== "object" ||
      entry === null ||
      !("module" in entry) ||
      typeof entry.module !== "string" ||
      entry.module.trim() === ""
    ) {
      throw new Error(`${label} must specify a module.`);
    }
    const output = "output" in entry ? entry.output : undefined;
    return {
      module: entry.module.trim(),
      output:
        config.length === 1 && output === undefined
          ? []
          : directorySegments(output, `${label} output`),
      options: "options" in entry ? entry.options : undefined,
    };
  });
  assertSeparateDirectories(plugins.map(({ output }) => output));
  return plugins;
}

async function loadPlugin(
  module: string,
  configUrl: string,
): Promise<GenerationPlugin> {
  let loaded: { default?: unknown };
  try {
    const url = resolveImport(module, configUrl);
    if (!url.startsWith("file:")) {
      throw new Error("Generation plugins must resolve to local files.");
    }
    loaded = (await import(url)) as { default?: unknown };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Could not load generation plugin ${JSON.stringify(module)}. ${message}`,
      { cause: error },
    );
  }
  if (typeof loaded.default !== "function") {
    throw new Error(
      `Generation plugin ${JSON.stringify(module)} must export a default function.`,
    );
  }
  return loaded.default as GenerationPlugin;
}

export async function generatePlugins({
  configPath,
  plugins,
  basePath,
  overlays,
  source,
  specs,
  typeOptions,
}: Omit<StandaloneRunInput, "target"> & {
  configPath: string;
  plugins: unknown;
}): Promise<number> {
  const plan = planPlugins(plugins);
  const entries = (specs ?? [{ source, group: "" }]).map((entry) => {
    const version = entry.version?.trim() ?? "";
    return {
      ...entry,
      version,
      directory: [
        ...(entry.group === ""
          ? []
          : directorySegments(entry.group, "The spec group")),
        ...(version === ""
          ? []
          : directorySegments(version, "The spec version")),
      ],
    };
  });
  assertSeparateDirectories(entries.map(({ directory }) => directory));

  const destinations = await Promise.all(
    plan.map(({ output }) =>
      Promise.all(
        entries.map(({ directory }) =>
          resolveOutput(basePath, [...output, ...directory]),
        ),
      ),
    ),
  );

  const configUrl = pathToFileURL(configPath).href;
  const loadedPlugins = await Promise.all(
    plan.map(async (entry) => ({
      ...entry,
      generate: await loadPlugin(entry.module, configUrl),
    })),
  );
  const specifications = await Promise.all(
    entries.map(async (entry) => {
      const specification = await Specification.fromFile(
        entry.source,
        entry.overlays ?? overlays,
      );
      if (typeOptions) specification.typeOptions = typeOptions;
      return { ...entry, specification };
    }),
  );

  const runs = loadedPlugins.map(({ generate, options }, pluginIndex) => {
    const inputs: GenerationInput[] = specifications.map(
      ({ specification, version }, specIndex) => ({
        specification,
        // eslint-disable-next-line security/detect-object-injection -- Both indices come from the same configuration lists used to compute destinations.
        destination: destinations[pluginIndex]![specIndex]!,
        version,
      }),
    );
    return { generate, inputs, options };
  });

  let count = 0;
  for (const { generate, inputs, options } of runs) {
    count += await generate(inputs, options);
  }
  return count;
}
