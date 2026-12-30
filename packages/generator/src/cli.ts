import { isPathParameterStyle } from "@counterfact/openapi";
import { parseArgs } from "node:util";

import { generateSchemas } from "./generate-schemas.js";
import { ENUM_STYLES } from "./type-options.js";

const usage = "Usage: counterfact-schemas <openapi> <destination> [options]";

export async function runCli(args: string[], version: string): Promise<void> {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "V" },
      overlay: { type: "string", multiple: true },
      "path-parameter-style": { type: "string" },
      "enum-style": { type: "string" },
      "ignore-nullable": { type: "boolean" },
      "prefer-interfaces": { type: "boolean" },
      "validation-jsdoc": { type: "boolean" },
    },
  });

  if (values.help) {
    process.stdout.write(
      `${usage}

Generate TypeScript schema modules from an OpenAPI document.

Options:
  --overlay <source>   Apply an overlay (repeatable)
  --path-parameter-style <style> Schema module naming: braces or underscore
  --enum-style <style> Named enum style: ${ENUM_STYLES.join(", ")}
  --ignore-nullable    Omit null from nullable types
  --prefer-interfaces  Declare named object schemas as interfaces
  --validation-jsdoc   Document validation constraints
  -h, --help           Show help
  -V, --version        Show the package version
`,
    );
    return;
  }
  if (values.version) {
    process.stdout.write(`${version}\n`);
    return;
  }

  const [spec, destination] = positionals;
  if (positionals.length !== 2 || !spec?.trim() || !destination?.trim()) {
    throw new Error(`Provide an OpenAPI source and a destination.\n${usage}`);
  }

  const enumStyle = ENUM_STYLES.find((style) => style === values["enum-style"]);
  if (values["enum-style"] !== undefined && enumStyle === undefined) {
    throw new Error(`--enum-style must be one of ${ENUM_STYLES.join(", ")}.`);
  }

  const pathParameterStyle = values["path-parameter-style"];
  if (
    pathParameterStyle !== undefined &&
    !isPathParameterStyle(pathParameterStyle)
  )
    throw new Error(
      "Invalid path parameter style: expected braces or underscore.",
    );
  const files = await generateSchemas({
    pathParameterStyle,
    spec,
    destination,
    overlays: values.overlay,
    typeOptions: {
      enumStyle,
      ignoreNullable: values["ignore-nullable"],
      preferInterfaces: values["prefer-interfaces"],
      validationJsDoc: values["validation-jsdoc"],
    },
  });
  process.stdout.write(
    files.length === 0
      ? "No schemas found.\n"
      : `Generated ${files.length} schema module${files.length === 1 ? "" : "s"}.\n`,
  );
}
