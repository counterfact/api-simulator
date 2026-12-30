import { describe, expect, it } from "@jest/globals";
import Ajv from "ajv";
import Ajv2020 from "ajv/dist/2020.js";

import { ClientResponseSchemas } from "../src/client-response-schemas.js";
import { Requirement } from "../src/requirement.js";
import { Specification } from "../src/specification.js";
import { standaloneClientValidators } from "../src/standalone-client-validators.js";

function specificationFor(document: Record<string, unknown>): Specification {
  const specification = new Specification();
  specification.rootRequirement = new Requirement(document, "#", specification);
  return specification;
}

function responseSchemasFor(openapi: string) {
  const specification = specificationFor({
    openapi,
    info: { title: "Calendar", version: "1" },
    paths: {},
    components: {
      schemas: {
        Definition: {
          type: "object",
          properties: {
            recurrence: {
              $ref: "#/components/schemas/Recurrence",
              description: "OpenAPI 3.0 ignores nullable without a type",
              nullable: true,
            },
            default: {
              allOf: [{ $ref: "#/components/schemas/Recurrence" }],
              nullable: true,
            },
            optional: {
              $ref: "#/components/schemas/Recurrence",
              nullable: false,
            },
            note: { type: "string", nullable: true },
          },
        },
        Recurrence: {
          type: "object",
          properties: { rule: { type: "string" } },
        },
      },
    },
  });
  const schemas = new ClientResponseSchemas(specification);
  schemas.add(specification.getRequirement("#/components/schemas/Definition"));
  return schemas.output()!;
}

describe("ClientResponseSchemas", () => {
  it.each(["3.0.3", "3.1.0"])(
    "compiles OpenAPI %s validators for nullable schemas without a type",
    (openapi) => {
      const output = responseSchemasFor(openapi);

      expect(() => standaloneClientValidators(output)).not.toThrow();
    },
  );

  it.each([
    { openapi: "3.0.3", Validator: Ajv },
    { openapi: "3.1.0", Validator: Ajv2020 },
  ])(
    "applies nullable in OpenAPI $openapi only beside a type, as generated types do",
    ({ openapi, Validator }) => {
      const output = responseSchemasFor(openapi);
      const ajv = new Validator({ strict: false });
      ajv.addSchema(output.schema);
      const [pointer] = Object.values(output.validators);
      const validate = ajv.getSchema(pointer!)!;

      expect(validate({ note: null })).toBe(true);
      expect(validate({ recurrence: { rule: "daily" } })).toBe(true);
      expect(validate({ recurrence: null })).toBe(false);
      expect(validate({ default: null })).toBe(false);
      expect(validate({ optional: null })).toBe(false);
    },
  );
});
