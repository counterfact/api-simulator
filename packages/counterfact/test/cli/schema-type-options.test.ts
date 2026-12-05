import { describe, expect, it } from "@jest/globals";

import { resolveSchemaTypeOptions } from "../../src/cli/schema-type-options.js";

describe("resolveSchemaTypeOptions", () => {
  it("leaves default declarations unchanged", () => {
    expect(resolveSchemaTypeOptions({ preferInterfaces: false })).toEqual({});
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
});
