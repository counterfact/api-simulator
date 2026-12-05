import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

// eslint-disable-next-line import/no-unresolved -- The isolated package consumer verifies the generator’s ESM subpath export.
import { Specification } from "@counterfact/generator/experimental";
import generate from "@counterfact/swagger-typescript-api-adapter";
import ts from "typescript";

const scratch = await mkdtemp(
  path.join(process.cwd(), "generated-http-client-"),
);

try {
  const specPath = path.join(scratch, "openapi.json");
  const destination = path.join(scratch, "api");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packed consumer writes its contract into a fresh temporary directory.
  await writeFile(
    specPath,
    JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Pets", version: "1" },
      paths: {
        "/pets": {
          get: {
            operationId: "listPets",
            responses: {
              200: {
                description: "OK",
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/Pet" },
                  },
                },
              },
            },
          },
        },
        "/owners": {
          get: {
            operationId: "listOwners",
            responses: { 204: { description: "OK" } },
          },
        },
      },
      components: {
        schemas: {
          Pet: { type: "object", properties: { name: { type: "string" } } },
        },
      },
    }),
  );
  const specification = await Specification.fromFile(specPath);
  const count = await generate([{ destination, specification, version: "" }]);
  assert.equal(count, 5);

  const program = ts.createProgram(
    [path.join(destination, "clients/index.ts")],
    {
      module: ts.ModuleKind.NodeNext,
      target: ts.ScriptTarget.ES2022,
      strict: true,
      types: [],
    },
  );
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(
    diagnostics.length,
    0,
    diagnostics
      .map(({ messageText }) =>
        ts.flattenDiagnosticMessageText(messageText, "\n"),
      )
      .join("\n"),
  );
  assert.equal(program.emit().emitSkipped, false);

  const { Api, HttpClient } = await import(
    pathToFileURL(path.join(destination, "clients/index.js")).href
  );
  const { Pets } = await import(
    pathToFileURL(path.join(destination, "clients/Pets.js")).href
  );
  let requestedUrl;
  class Transport extends HttpClient {
    mergeRequestParams(params, securityParams) {
      const result = super.mergeRequestParams(params, securityParams);
      return {
        ...result,
        headers: { ...result.headers, "x-test-provider": "custom" },
      };
    }
  }
  const transport = new Transport({
    baseUrl: "https://example.test",
    customFetch: async (url, init) => {
      requestedUrl = String(url);
      assert.equal(new Headers(init.headers).get("x-test-provider"), "custom");
      return Response.json({ name: "Ada" });
    },
  });
  const api = new Api(transport);
  assert.equal(api.pets.http, transport);
  assert.equal(api.owners.http, transport);
  assert.deepEqual((await new Pets(transport).listPets()).data, {
    name: "Ada",
  });
  assert.equal(requestedUrl, "https://example.test/pets");
} finally {
  await rm(scratch, { recursive: true, force: true });
}
