import { ENUM_STYLES, type SchemaTypeOptions } from "@counterfact/generator";

/** CLI and YAML options that change how schema types are declared. */
interface SchemaTypeCliOptions {
  enumStyle?: unknown;
  ignoreNullable?: unknown;
  preferInterfaces?: unknown;
  validationJsdoc?: unknown;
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

  if (options.ignoreNullable) resolved.ignoreNullable = true;
  if (options.preferInterfaces) resolved.preferInterfaces = true;
  if (options.validationJsdoc) resolved.validationJsDoc = true;

  return resolved;
}
