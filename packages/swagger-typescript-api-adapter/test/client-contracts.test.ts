import { describe, expect, it } from "@jest/globals";

import {
  createTypeScriptModule,
  operationParameters,
  prepareCanonicalSchemas,
  printNode,
  Requirement,
  Specification,
} from "@counterfact/generator/experimental";

import { DataContracts } from "../src/client-contracts.js";

function specificationFor(document: Record<string, unknown>): Specification {
  const specification = new Specification();
  specification.rootRequirement = new Requirement(document, "#", specification);
  return specification;
}

async function contractsFor(document: Record<string, unknown>) {
  const specification = specificationFor(document);
  const contracts = new DataContracts(
    await prepareCanonicalSchemas(specification),
  );
  const script = createTypeScriptModule("clients/Module.ts", [], []);
  return { contracts, script, specification };
}

const OPENAPI = {
  openapi: "3.1.0",
  paths: {
    "/things/{id}": {
      parameters: [
        { in: "path", name: "id", required: true, schema: { type: "string" } },
        { $ref: "#/components/parameters/Limit" },
      ],
      get: {
        parameters: [
          {
            in: "path",
            name: "id",
            required: true,
            schema: { type: "integer" },
          },
        ],
        responses: {},
      },
    },
  },
  components: {
    parameters: {
      Limit: { in: "query", name: "limit", schema: { type: "integer" } },
    },
    requestBodies: {
      Thing: {
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/Thing" },
          },
        },
      },
    },
    responses: {
      NotFound: {
        description: "Missing",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/Problem" },
          },
        },
      },
    },
    schemas: {
      Thing: { type: "object" },
      Problem: { type: "object" },
    },
  },
};

describe("DataContracts types", () => {
  it("writes unknown for a missing schema and imports referenced schemas from types/", async () => {
    const { contracts, script, specification } = await contractsFor(OPENAPI);

    expect(printNode(contracts.type(script, undefined))).toBe("unknown");
    expect(
      printNode(
        contracts.type(
          script,
          new Requirement(
            { $ref: "#/components/schemas/Thing" },
            "#/x",
            specification,
          ),
        ),
      ),
    ).toBe("Thing");
    expect(await script.contents([])).toContain(
      'import type { Thing } from "../types/Thing.js";',
    );
  });

  it("merges path-level and operation-level parameters, resolving references", async () => {
    const { contracts, script, specification } = await contractsFor(OPENAPI);
    const pathItem = specification.getRequirement("#/paths/~1things~1{id}");
    const parameters = operationParameters(pathItem, pathItem.get("get")!);

    expect([...parameters.keys()]).toEqual(["path:id", "query:limit"]);
    // The operation's declaration wins.
    expect(
      printNode(contracts.parameterType(script, parameters.get("path:id")!)),
    ).toBe("number");
    expect(
      printNode(
        contracts.parameterObject(script, [parameters.get("query:limit")!]),
      ),
    ).toBe("{ limit?: number; }");
  });

  it("types parameters from content and Swagger 2.0 inline types", async () => {
    const { contracts, script, specification } = await contractsFor({});
    const parameter = (data: Record<string, unknown>) =>
      new Requirement(data, "#/p", specification);

    expect(
      printNode(
        contracts.parameterType(
          script,
          parameter({
            in: "query",
            name: "filter",
            content: {
              "application/json": { schema: { type: "boolean" } },
            },
          }),
        ),
      ),
    ).toBe("boolean");
    expect(
      printNode(
        contracts.parameterType(
          script,
          parameter({
            in: "query",
            name: "tags",
            type: "array",
            items: { type: "string" },
          }),
        ),
      ),
    ).toBe("Array<string>");
    expect(
      printNode(
        contracts.parameterObject(script, [
          parameter({
            in: "query",
            name: "page-size",
            required: true,
            type: "integer",
          }),
        ]),
      ),
    ).toBe('{ "page-size": number; }');
  });

  it("prefers JSON media types and falls back to every media type", async () => {
    const { contracts, script, specification } = await contractsFor({});
    const content = (data: Record<string, unknown>) =>
      new Requirement(data, "#/c", specification);

    expect(
      printNode(
        contracts.contentType(
          script,
          content({
            "text/plain": { schema: { type: "string" } },
            "application/json; charset=utf-8": {
              schema: { type: "number" },
            },
            "application/problem+json": { schema: { type: "boolean" } },
          }),
        ),
      ),
    ).toBe("number | boolean");
    expect(
      printNode(
        contracts.contentType(
          script,
          content({
            "text/plain": { schema: { type: "string" } },
            "image/png": {},
          }),
        ),
      ),
    ).toBe("string | unknown");
    expect(printNode(contracts.contentType(script, content({})))).toBe(
      "unknown",
    );
  });

  it("types OpenAPI 3 request bodies, following references", async () => {
    const { contracts, script, specification } = await contractsFor(OPENAPI);
    const operation = (data: Record<string, unknown>) =>
      new Requirement(data, "#/o", specification);
    const none = new Map<string, Requirement>();

    expect(
      printNode(
        contracts.bodyType(
          script,
          operation({
            requestBody: { $ref: "#/components/requestBodies/Thing" },
          }),
          none,
        )!,
      ),
    ).toBe("Thing");
    expect(
      printNode(
        contracts.bodyType(script, operation({ requestBody: {} }), none)!,
      ),
    ).toBe("unknown");
    expect(contracts.bodyType(script, operation({}), none)).toBeUndefined();
  });

  it("types Swagger 2.0 body and form parameters", async () => {
    const { contracts, script, specification } = await contractsFor({
      swagger: "2.0",
      definitions: { Pet: { type: "object" } },
    });
    const parameters = (...list: Record<string, unknown>[]) =>
      new Map(
        list.map((data) => [
          `${String(data["in"])}:${String(data["name"])}`,
          new Requirement(data, "#/p", specification),
        ]),
      );
    const operation = new Requirement({}, "#/o", specification);

    expect(
      printNode(
        contracts.bodyType(
          script,
          operation,
          parameters({
            in: "body",
            name: "pet",
            schema: { $ref: "#/definitions/Pet" },
          }),
        )!,
      ),
    ).toBe("Pet");
    expect(
      printNode(
        contracts.bodyType(
          script,
          operation,
          parameters(
            { in: "formData", name: "name", required: true, type: "string" },
            { in: "formData", name: "age", type: "integer" },
          ),
        )!,
      ),
    ).toBe("{ name: string; age?: number; }");
  });

  it("unions success and error responses separately", async () => {
    const { contracts, script, specification } = await contractsFor(OPENAPI);
    const operation = new Requirement(
      {
        responses: {
          200: {
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Thing" },
              },
            },
          },
          "2XX": { content: { "text/plain": { schema: { type: "string" } } } },
          204: { description: "No content" },
          404: { $ref: "#/components/responses/NotFound" },
          default: { content: {} },
        },
      },
      "#/o",
      specification,
    );

    expect(printNode(contracts.responseType(script, operation, true))).toBe(
      // Numeric status codes come first, as in any JavaScript object.
      "Thing | void | string",
    );
    expect(printNode(contracts.responseType(script, operation, false))).toBe(
      "Problem | void",
    );
  });

  it("writes each distinct type once when responses or media types share a schema", async () => {
    const { contracts, script, specification } = await contractsFor(OPENAPI);
    const problem = {
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/Problem" },
        },
        "application/problem+json": {
          schema: { $ref: "#/components/schemas/Problem" },
        },
      },
    };
    const operation = new Requirement(
      {
        responses: {
          200: { description: "OK" },
          204: { description: "No content" },
          400: problem,
          404: { $ref: "#/components/responses/NotFound" },
          500: problem,
          503: { content: { "text/plain": { schema: { type: "string" } } } },
        },
      },
      "#/o",
      specification,
    );

    expect(printNode(contracts.responseType(script, operation, true))).toBe(
      "void",
    );
    expect(printNode(contracts.responseType(script, operation, false))).toBe(
      "Problem | string",
    );
  });

  it("reads Swagger 2.0 response schemas and writes unknown without responses", async () => {
    const { contracts, script, specification } = await contractsFor({
      swagger: "2.0",
      definitions: { Pet: { type: "object" } },
    });
    const operation = (data: Record<string, unknown>) =>
      new Requirement(data, "#/o", specification);

    expect(
      printNode(
        contracts.responseType(
          script,
          operation({
            responses: { 200: { schema: { $ref: "#/definitions/Pet" } } },
          }),
          true,
        ),
      ),
    ).toBe("Pet");
    expect(
      printNode(contracts.responseType(script, operation({}), false)),
    ).toBe("unknown");
  });
});
