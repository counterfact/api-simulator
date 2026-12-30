import { readFile } from "node:fs/promises";

import { ENUM_STYLES } from "@counterfact/generator";
import { Command, InvalidArgumentError } from "commander";
import { load as loadYaml } from "js-yaml";

import { generateStaClient, type GenerateStaClientOptions } from "./index.js";

interface CliOptions extends Partial<GenerateStaClientOptions> {
  overlay?: string[];
  enumStyle?: string;
  ignoreNullable?: boolean;
  preferInterfaces?: boolean;
  validationJsdoc?: boolean;
}

const CONFIG_KEYS = new Set([
  "spec",
  "destination",
  "overlay",
  "enumStyle",
  "pathParameterStyle",
  "ignoreNullable",
  "preferInterfaces",
  "validationJsdoc",
  "apiClassName",
  "moduleClassSuffix",
  "moduleNameFirstTag",
  "moduleNameIndex",
  "unwrapResponseData",
  "typePrefix",
  "typeSuffix",
]);

async function loadConfig(path: string): Promise<CliOptions> {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The CLI explicitly accepts a local configuration path from the caller.
  const config: unknown = loadYaml(await readFile(path, "utf8"));
  if (config === undefined || config === null) return {};
  if (typeof config !== "object" || Array.isArray(config)) {
    throw new Error("The SDK config must be a YAML mapping.");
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
  const unknown = normalized.find(([key]) => !CONFIG_KEYS.has(key));
  if (unknown) throw new Error(`Unknown SDK config option: ${unknown[0]}.`);

  return Object.fromEntries(normalized) as CliOptions;
}

function parseModuleIndex(value: string): number {
  const index = Number(value);
  if (!/^\d+$/u.test(value) || !Number.isSafeInteger(index)) {
    throw new InvalidArgumentError("expected a non-negative safe integer");
  }
  return index;
}

function presentationOptions({
  enumStyle,
  ignoreNullable,
  preferInterfaces,
  validationJsdoc,
}: CliOptions): GenerateStaClientOptions["typeOptions"] {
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

export async function runCli(argv: string[], version: string): Promise<void> {
  const program = new Command()
    .name("sta-client-generator")
    .description(
      "Generate self-contained, class-based TypeScript SDKs from OpenAPI.",
    )
    .version(version)
    .argument("[openapi.yaml]", "path or URL to an OpenAPI document")
    .argument("[destination]", "output directory")
    .option("--config <path>", "path to an SDK YAML config file")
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
      "--api-class-name <name>",
      "name of the class that combines every module (default Api)",
    )
    .option("--module-class-suffix <suffix>", "suffix for each module class")
    .option("--module-name-first-tag", "group operations by their first tag")
    .option(
      "--module-name-index <index>",
      "group operations by a zero-based path segment",
      parseModuleIndex,
    )
    .option("--unwrap-response-data", "resolve with the response body")
    .parse(argv, { from: "user" });

  const { config, ...flags } = program.opts<CliOptions & { config?: string }>();
  const file = config === undefined ? {} : await loadConfig(config);
  const options = { ...file, ...flags };
  const [source, destination] = program.args;
  const written = await generateStaClient({
    ...options,
    spec: source ?? options.spec ?? "",
    destination: destination ?? options.destination ?? "",
    overlays: options.overlay,
    typeOptions: presentationOptions(options),
  });

  process.stdout.write(
    `Generated STA-compatible SDK (${written.length} files)\n`,
  );
}
