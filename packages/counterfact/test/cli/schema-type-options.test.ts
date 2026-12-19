import { describe, expect, it } from "@jest/globals";

import { resolveSchemaTypeOptions } from "../../src/cli/schema-type-options.js";

describe("resolveSchemaTypeOptions", () => {
  it("leaves default declarations unchanged", () => {
    expect(
      resolveSchemaTypeOptions({
        ignoreNullable: false,
        preferInterfaces: false,
        validationJsdoc: false,
      }),
    ).toEqual({});
  });

  it("maps schema presentation flags to the generator options", () => {
    expect(
      resolveSchemaTypeOptions({
        enumStyle: "const",
        ignoreNullable: true,
        preferInterfaces: true,
        validationJsdoc: true,
      }),
    ).toEqual({
      enumStyle: "const",
      ignoreNullable: true,
      preferInterfaces: true,
      validationJsDoc: true,
    });
  });

  it("rejects an unsupported enum style with the flag name", () => {
    expect(() => resolveSchemaTypeOptions({ enumStyle: "object" })).toThrow(
      '--enum-style must be one of union, enum, const (received "object").',
    );
  });

  it.each([
    [{ ignoreNullable: "false" }, "--ignore-nullable"],
    [{ preferInterfaces: 0 }, "--prefer-interfaces"],
    [{ validationJsdoc: null }, "--validation-jsdoc"],
  ])("rejects a non-boolean config value %j", (options, flag) => {
    expect(() => resolveSchemaTypeOptions(options)).toThrow(
      `${flag} must be a boolean.`,
    );
  });
});
