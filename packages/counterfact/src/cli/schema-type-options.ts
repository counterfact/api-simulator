import { ENUM_STYLES, type SchemaTypeOptions } from "@counterfact/generator";

/** CLI and YAML options that change how schema types are declared. */
interface SchemaTypeCliOptions {
  enumStyle?: unknown;
  ignoreNullable?: unknown;
  preferInterfaces?: unknown;
  validationJsdoc?: unknown;
}

function readBooleanOption(value: unknown, flag: string): boolean {
  if (value !== undefined && typeof value !== "boolean") {
    throw new Error(`${flag} must be a boolean.`);
  }
  return value === true;
}

export function resolveSchemaTypeOptions(
  options: SchemaTypeCliOptions,
): SchemaTypeOptions {
  const resolved: SchemaTypeOptions = {};

  if (options.enumStyle !== undefined) {
    const style = String(options.enumStyle);
    const enumStyle = ENUM_STYLES.find((candidate) => candidate === style);
    if (enumStyle === undefined) {
      throw new Error(
        `--enum-style must be one of ${ENUM_STYLES.join(", ")} (received ${JSON.stringify(style)}).`,
      );
    }
    resolved.enumStyle = enumStyle;
  }

  if (readBooleanOption(options.ignoreNullable, "--ignore-nullable"))
    resolved.ignoreNullable = true;
  if (readBooleanOption(options.preferInterfaces, "--prefer-interfaces"))
    resolved.preferInterfaces = true;
  if (readBooleanOption(options.validationJsdoc, "--validation-jsdoc"))
    resolved.validationJsDoc = true;

  return resolved;
}
