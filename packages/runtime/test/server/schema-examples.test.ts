import { describe, expect, it } from "@jest/globals";
import type { OpenApiOperation } from "@counterfact/types";

import { createResponseBuilder } from "../../src/server/response-builder.js";
import { withoutInvalidExamples } from "../../src/server/schema-examples.js";

async function randomBody(schema: { [key: string]: unknown }) {
  const operation: OpenApiOperation = {
    responses: { 200: { content: { "application/json": { schema } } } },
  };
  const response = await createResponseBuilder(operation, {
    alwaysFakeOptionals: true,
  })[200]?.random();

  return response?.content?.[0]?.body;
}

describe("random responses and schema examples", () => {
  it("generates a value when a property's example has the wrong type", async () => {
    const body = await randomBody({
      properties: {
        createdAt: { example: "1654104600000", type: "integer" },
        name: { example: "Fluffy", type: "string" },
      },
      required: ["createdAt", "name"],
      type: "object",
    });

    expect(body).toStrictEqual({
      createdAt: expect.any(Number),
      name: "Fluffy",
    });
  });

  it("generates an object from its properties when the object's example is invalid", async () => {
    const body = await randomBody({
      example: { id: "one" },
      properties: { id: { example: 7, type: "integer" } },
      required: ["id"],
      type: "object",
    });

    expect(body).toStrictEqual({ id: 7 });
  });

  it("checks examples in array items", async () => {
    const body = await randomBody({
      items: { example: "1", type: "integer" },
      minItems: 2,
      type: "array",
    });

    expect(body).toStrictEqual(
      expect.arrayContaining([expect.any(Number), expect.any(Number)]),
    );
    expect(body).not.toContain("1");
  });

  it("generates required headers that match their schema", async () => {
    const operation: OpenApiOperation = {
      responses: {
        200: {
          content: {},
          headers: {
            "x-total": {
              required: true,
              schema: { example: "many", type: "integer" },
            },
          },
        },
      },
    };
    const response = await createResponseBuilder(operation)[200]?.random();

    expect(response?.headers?.["x-total"]).toStrictEqual(expect.any(Number));
  });

  it("checks examples in OpenAPI 2 responses", async () => {
    const operation: OpenApiOperation = {
      produces: ["application/json"],
      responses: { 200: { schema: { example: "1", type: "integer" } } },
    };
    const response = await createResponseBuilder(operation)[200]?.random();

    expect(response?.content?.[0]?.body).toStrictEqual(expect.any(Number));
  });
});

describe("withoutInvalidExamples", () => {
  it("keeps only the valid entries of examples", () => {
    expect(
      withoutInvalidExamples({ examples: [1, "2", 3], type: "integer" }),
    ).toStrictEqual({ examples: [1, 3], type: "integer" });
    expect(
      withoutInvalidExamples({ examples: ["2"], type: "integer" }),
    ).toStrictEqual({ type: "integer" });
  });

  it("does not change the schema it is given", () => {
    const schema = {
      properties: { id: { example: "1", type: "integer" as const } },
    };

    withoutInvalidExamples(schema);

    expect(schema.properties.id.example).toBe("1");
  });

  it("keeps properties that are named example and examples", () => {
    const schema = {
      properties: {
        example: { type: "string" as const },
        examples: { type: "array" as const },
      },
      type: "object" as const,
    };

    expect(withoutInvalidExamples(schema)).toStrictEqual(schema);
  });

  it("accepts null for a nullable schema", () => {
    const schema = { example: null, nullable: true, type: "string" as const };

    expect(withoutInvalidExamples(schema)).toStrictEqual(schema);
  });

  it("keeps an example when the schema cannot be checked", () => {
    const schema = {
      example: "1",
      exclusiveMinimum: true,
      minimum: 0,
      type: "integer",
    };

    expect(withoutInvalidExamples(schema as never)).toStrictEqual(schema);
  });

  it("handles recursive schemas", () => {
    const node: { [key: string]: unknown } = {
      properties: { id: { example: "1", type: "integer" } },
      type: "object",
    };
    (node.properties as { [key: string]: unknown }).child = node;

    const result = withoutInvalidExamples(node) as typeof node;
    const properties = result.properties as { [key: string]: unknown };

    expect(properties.child).toBe(result);
    expect(properties.id).toStrictEqual({ type: "integer" });
  });
});
