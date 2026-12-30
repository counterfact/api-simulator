import { lstat } from "node:fs/promises";
import { resolve } from "node:path";

import type { SchemaTypeOptions } from "@counterfact/generator";
import { Specification } from "@counterfact/generator/typescript";

import { generateClient } from "./client-generator.js";
import { resolveOptions, type StaClientOptions } from "./options.js";

export type { StaClientOptions } from "./options.js";

export interface StaClientSpec {
  /** OpenAPI document path or URL. */
  source: string;
  /** Output directory relative to the destination. Required for multiple specs. */
  group?: string;
  /** Ordered overlay sources for this spec. Replaces the top-level overlays. */
  overlays?: readonly string[];
}

export interface GenerateStaClientOptions extends StaClientOptions {
  /** An OpenAPI document path or URL, or one or more spec descriptors. */
  spec: string | StaClientSpec | readonly StaClientSpec[];
  /** Root directory for generated files. */
  destination: string;
  /** Overlay document paths or URLs, applied in order. */
  overlays?: readonly string[];
  /** Schema declaration settings. */
  typeOptions?: SchemaTypeOptions;
}

function isSpecList(
  spec: GenerateStaClientOptions["spec"],
): spec is readonly StaClientSpec[] {
  return Array.isArray(spec);
}

function groupParts(group: string): string[] {
  if (group === "") return [];

  const parts = group.split("/");
  if (
    parts.some(
      (part) =>
        part === "" ||
        /[<>:"\\|?*]/u.test(part) ||
        Array.from(part).some((character) => character.charCodeAt(0) < 32) ||
        /[. ]$/u.test(part) ||
        /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu.test(part),
    )
  ) {
    throw new Error("The spec group must be a portable relative directory.");
  }
  return parts;
}

function checkSeparateGroups(groups: readonly string[][]): void {
  const seen = new Set<string>();
  for (const group of groups
    .map((parts) => parts.join("/").toLowerCase())
    .sort()) {
    const parts = group.split("/");
    if (
      seen.has(group) ||
      parts.some((_, index) => seen.has(parts.slice(0, index).join("/")))
    ) {
      throw new Error(
        "SDK output directories must be distinct and cannot be nested.",
      );
    }
    seen.add(group);
  }
}

async function outputDirectory(
  root: string,
  parts: readonly string[],
): Promise<string> {
  let directory = root;
  for (const part of parts) {
    directory = resolve(directory, part);
    try {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- Every group segment is validated before resolving under the destination.
      if (!(await lstat(directory)).isDirectory()) {
        throw new Error(
          `SDK output path ${JSON.stringify(directory)} must be a directory within the selected output.`,
        );
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return directory;
}

function planSpec(entry: StaClientSpec) {
  if (
    !entry ||
    typeof entry.source !== "string" ||
    entry.source.trim() === "" ||
    entry.source === "_"
  ) {
    throw new Error("Supply an OpenAPI document for each SDK to generate.");
  }
  if (
    "version" in entry &&
    entry.version !== undefined &&
    String(entry.version).trim() !== ""
  ) {
    throw new Error(
      "The standalone HTTP client does not support versioned APIs.",
    );
  }
  if (entry.group !== undefined && typeof entry.group !== "string") {
    throw new Error("The spec group must be a portable relative directory.");
  }
  return {
    source: entry.source,
    overlays: entry.overlays,
    parts: groupParts(entry.group ?? ""),
  };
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

/** Writes a self-contained SDK for each source and returns paths relative to the destination. */
export async function generateStaClient(
  input: GenerateStaClientOptions,
): Promise<string[]> {
  const options = resolveOptions(input);
  const { destination, overlays = [], spec, typeOptions } = input;
  if (typeof destination !== "string" || destination.trim() === "") {
    throw new Error(
      "Supply a destination directory, for example: sta-client-generator openapi.yaml ./sdk.",
    );
  }

  const entries =
    typeof spec === "string"
      ? [{ source: spec }]
      : isSpecList(spec)
        ? spec
        : [spec];
  if (entries.length === 0) {
    throw new Error("Supply an OpenAPI document for each SDK to generate.");
  }
  const plan = entries.map(planSpec);
  if (plan.length > 1 && plan.some(({ parts }) => parts.length === 0)) {
    throw new Error(
      "Every spec must define a non-empty group when more than one spec is configured.",
    );
  }
  checkSeparateGroups(plan.map(({ parts }) => parts));

  const root = resolve(destination);
  const specifications = await Promise.all(
    plan.map(async ({ source, overlays: specOverlays, parts }) => {
      const directory = await outputDirectory(root, parts);
      const specification = await Specification.fromFile(
        source,
        overlaySources(specOverlays ?? overlays),
      );
      if (typeOptions) specification.typeOptions = typeOptions;
      return { directory, parts, specification };
    }),
  );

  const written: string[] = [];
  for (const { directory, parts, specification } of specifications) {
    for (const path of await generateClient(
      specification,
      directory,
      options,
    )) {
      written.push([...parts, path].join("/"));
    }
  }
  return written;
}
