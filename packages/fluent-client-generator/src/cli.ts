import { readFile } from "node:fs/promises";

import { isPathParameterStyle } from "@counterfact/openapi";
import { ENUM_STYLES } from "@counterfact/generator";
import { Command } from "commander";
import { load as loadYaml } from "js-yaml";

import {
  generateFluentClient,
  watchFluentClient,
  type FluentClientWatch,
  type GenerateFluentClientOptions,
} from "./index.js";

interface CliOptions {
  spec?: GenerateFluentClientOptions["spec"];
  destination?: string;
  overlay?: string[];
  enumStyle?: string;
  pathParameterStyle?: string;
  ignoreNullable?: boolean;
  preferInterfaces?: boolean;
  validationJsdoc?: boolean;
  watch?: boolean;
}

const configKeys = new Set([
  "spec",
  "destination",
  "overlay",
  "enumStyle",
  "pathParameterStyle",
  "ignoreNullable",
  "preferInterfaces",
  "validationJsdoc",
  "watch",
]);

async function loadConfig(path: string): Promise<CliOptions> {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The caller explicitly chooses this local configuration file.
  const config: unknown = loadYaml(await readFile(path, "utf8"));
  if (config === undefined || config === null) return {};
  if (typeof config !== "object" || Array.isArray(config)) {
    throw new Error("The Fetch client config must be a YAML mapping.");
  }

  const normalized = Object.entries(config).map(
    ([key, value]) =>
      [
        key.replace(/-(?<letter>[a-z])/gu, (_, letter: string) =>
          letter.toUpperCase(),
        ),
        value,
      ] as const,
  );
  const unknown = normalized.find(([key]) => !configKeys.has(key));
  if (unknown)
    throw new Error(`Unknown Fetch client config option: ${unknown[0]}.`);

  return Object.fromEntries(normalized) as CliOptions;
}

function presentationOptions({
  enumStyle,
  ignoreNullable,
  preferInterfaces,
  validationJsdoc,
}: CliOptions): GenerateFluentClientOptions["typeOptions"] {
  const selectedStyle = ENUM_STYLES.find((style) => style === enumStyle);
  if (enumStyle !== undefined && selectedStyle === undefined) {
    throw new Error(
      `--enum-style must be one of ${ENUM_STYLES.join(", ")} (received ${JSON.stringify(enumStyle)}).`,
    );
  }
  for (const value of [ignoreNullable, preferInterfaces, validationJsdoc]) {
    if (value !== undefined && typeof value !== "boolean") {
      throw new Error(
        "The schema presentation options ignoreNullable, preferInterfaces and validationJsdoc must be booleans.",
      );
    }
  }
  return {
    enumStyle: selectedStyle,
    ignoreNullable,
    preferInterfaces,
    validationJsDoc: validationJsdoc,
  };
}

function reportFiles(files: readonly string[]): void {
  process.stdout.write(`Generated Fetch client (${files.length} files)\n`);
}

export async function runCli(
  argv: string[],
  version: string,
): Promise<FluentClientWatch | undefined> {
  const program = new Command()
    .name("fluent-client-generator")
    .description("Generate strongly typed fluent Fetch clients from OpenAPI.")
    .version(version)
    .argument("[openapi.yaml]", "path or URL to an OpenAPI document")
    .argument("[destination]", "output directory")
    .option("--config <path>", "path to a Fetch client YAML config file")
    .option(
      "--overlay <path>",
      "path or URL to an OpenAPI overlay file to apply (repeatable)",
      (value: string, previous: string[] = []) => [...previous, value],
    )
    .option(
      "--enum-style <style>",
      "named enum style: union (default), enum, or const",
    )
    .option(
      "--path-parameter-style <style>",
      "schema module file naming: braces (default) or underscore",
    )
    .option("--ignore-nullable", "omit | null from nullable schema types")
    .option("--prefer-interfaces", "declare named object schemas as interfaces")
    .option("--validation-jsdoc", "document schema constraints in JSDoc")
    .option(
      "--watch",
      "regenerate when local OpenAPI documents or overlays change",
    )
    .parse(argv, { from: "user" });

  const { config, ...flags } = program.opts<CliOptions & { config?: string }>();
  const file = config === undefined ? {} : await loadConfig(config);
  const options = { ...file, ...flags };
  const [source, destination] = program.args;
  const pathParameterStyle = options.pathParameterStyle;
  if (
    pathParameterStyle !== undefined &&
    !isPathParameterStyle(pathParameterStyle)
  )
    throw new Error(
      "Invalid path parameter style: expected braces or underscore.",
    );
  const input = {
    pathParameterStyle,
    spec: source ?? options.spec ?? "",
    destination: destination ?? options.destination ?? "",
    overlays: options.overlay,
    typeOptions: presentationOptions(options),
  };

  if (options.watch !== undefined && typeof options.watch !== "boolean") {
    throw new Error("The watch config option must be a boolean.");
  }
  if (options.watch) {
    const watcher = await watchFluentClient(input, (update) => {
      if ("files" in update) {
        reportFiles(update.files);
      } else {
        process.stderr.write(
          `Could not regenerate Fetch client: ${update.error instanceof Error ? update.error.message : String(update.error)}\n`,
        );
      }
    });
    reportFiles(watcher.files);
    return watcher;
  }

  reportFiles(await generateFluentClient(input));
  return undefined;
}
