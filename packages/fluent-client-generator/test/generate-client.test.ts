import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { expect, it } from "@jest/globals";
import ts from "typescript";
import { usingTemporaryFiles } from "using-temporary-files";

import { generateSchemas } from "@counterfact/generator";
import { Specification } from "@counterfact/generator/typescript";

import { generateFetchClient } from "../src/generate-fetch-client.js";
import { generateFluentClient } from "../src/index.js";

const string = { type: "string" };
const integer = { type: "integer" };
const json = (schema: object) => ({ "application/json": { schema } });
const parameter = (
  name: string,
  placement: string,
  schema = string,
  required = true,
) => ({ name, in: placement, required, schema });

function clientDiagnostics(consumer: string): string[] {
  const program = ts.createProgram([consumer], {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    paths: {
      "@counterfact/client/fetch": [
        fileURLToPath(new URL("../../client/src/fetch.ts", import.meta.url)),
      ],
      "@counterfact/types/client-route": [
        fileURLToPath(
          new URL("../../types/src/client-route.ts", import.meta.url),
        ),
      ],
    },
  });
  return ts
    .getPreEmitDiagnostics(program)
    .map((diagnostic) =>
      ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
    );
}

it("generates and type-checks a reusable route prefix against inherited and operation inputs", async () => {
  await usingTemporaryFiles(async ($) => {
    await $.add(
      "api.json",
      JSON.stringify({
        openapi: "3.2.0",
        info: { title: "Orders", version: "1" },
        security: [{ userToken: ["orders:read"] }],
        paths: {
          "/image": {
            put: {
              requestBody: { required: true, content: { "image/png": {} } },
              responses: { 204: { description: "Uploaded" } },
            },
          },
          "/search": {
            parameters: [
              {
                in: "querystring",
                name: "filters",
                required: true,
                content: {
                  "application/x-www-form-urlencoded": {
                    schema: {
                      type: "object",
                      required: ["term"],
                      properties: {
                        term: string,
                        tags: { type: "array", items: string },
                      },
                    },
                    encoding: { tags: { explode: false } },
                  },
                },
              },
            ],
            get: {
              responses: {
                200: {
                  description: "Report",
                  content: { "application/pdf": {} },
                },
              },
            },
          },
          "/lookup": {
            get: {
              parameters: [
                {
                  in: "querystring",
                  name: "search",
                  content: json({ type: ["string", "null"] }),
                },
              ],
              responses: { 204: { description: "Found" } },
            },
          },
          "/download": {
            get: {
              operationId: "downloadReport",
              tags: ["reports"],
              parameters: [parameter("format", "query")],
              responses: {
                200: {
                  description: "Report",
                  content: { "application/pdf": {} },
                },
                404: { description: "Missing", content: json(string) },
              },
            },
          },
          "/{tenantId}/v1/orders/{orderId}": {
            $ref: "#/components/pathItems/Orders",
          },
          "/{tenantId}/v1/customers": {
            parameters: [parameter("tenantId", "path")],
            get: {
              security: [],
              responses: { 204: { description: "No content" } },
            },
          },
        },
        components: {
          securitySchemes: {
            userToken: {
              type: "openIdConnect",
              openIdConnectUrl: "https://example.test/oidc",
            },
            session: { type: "apiKey", in: "cookie", name: "session" },
          },
          pathItems: {
            Orders: {
              parameters: [
                { $ref: "#/components/parameters/Tenant" },
                parameter("orderId", "path", integer),
                parameter("locale", "query", integer, false),
              ],
              get: {
                parameters: [
                  parameter("locale", "query"),
                  parameter("orderId", "query", integer, false),
                ],
                responses: {
                  200: {
                    description: "Order",
                    content: json({ $ref: "#/components/schemas/Order" }),
                  },
                  404: {
                    description: "Missing",
                    content: json({
                      type: "object",
                      required: ["error"],
                      properties: { error: string },
                    }),
                  },
                },
              },
              post: {
                parameters: [parameter("body", "query")],
                requestBody: {
                  required: true,
                  content: json({ $ref: "#/components/schemas/Order" }),
                },
                responses: { 204: { description: "Updated" } },
              },
            },
          },
          parameters: { Tenant: parameter("tenantId", "path") },
          schemas: {
            Order: {
              type: "object",
              required: ["id"],
              properties: { id: integer },
            },
          },
        },
      }),
    );

    const typeOptions = { preferInterfaces: true };
    const specification = await Specification.fromFile($.path("api.json"));
    specification.typeOptions = typeOptions;
    expect(
      await generateFetchClient(specification, $.path("generated"), "v1"),
    ).toEqual([
      "v1/index.ts",
      "v1/types/components/schemas/Order.ts",
      "v1/response-validators.ts",
    ]);

    await generateSchemas({
      spec: $.path("api.json"),
      destination: $.path("schemas"),
      typeOptions,
      version: "v1",
    });
    const schema = await $.read(
      "generated/v1/types/components/schemas/Order.ts",
    );
    expect(schema).toContain("export interface Order");
    expect(schema).toBe(await $.read("schemas/v1/Order.ts"));

    const generated = await $.read("generated/v1/index.ts");
    expect(generated).toContain("responseSchemas:");
    expect(generated).toContain("explode: false");
    expect(generated).toContain("./response-validators.js");
    expect(generated).not.toContain("$defs");
    expect(generated).toContain(
      "export const routeDefinition: FetchRouteDefinition<Operations>",
    );
    expect(generated).not.toContain("downloadReport");
    expect(generated).toContain('security: [{ userToken: ["orders:read"] }]');
    expect(generated).toContain("security: []");

    await $.add(
      "consumer.ts",
      `
      import { createClient } from "./generated/v1/index.js";
      const route = createClient({
        baseUrl: "https://example.test",
        auth: {
          userToken: async ({ scopes, signal }) => scopes.join(":") + String(signal?.aborted),
          session: () => ({ credentials: "include" }),
        },
      });
      const image = route("/image").method("put");
      await image.body(new Blob()).send();
      await image.body(new ArrayBuffer(0)).send();
      // @ts-expect-error a raw PNG body is not a string
      await image.body("base64").send();
      createClient({ baseUrl: "https://example.test", auth: {
        // @ts-expect-error auth providers must use declared scheme names
        unknownScheme: () => "key",
      } });
      createClient({ baseUrl: "https://example.test", auth: {
        // @ts-expect-error cookie auth uses the browser-managed credentials option
        session: () => "cookie",
      } });
      const base = route("/{tenantId}/v1");
      // @ts-expect-error prefixes without an operation do not expose methods
      base.method("get");
      // @ts-expect-error misspelled path parameter
      base.path({ tenant: "acme" });
      const tenant = base.path({ tenantId: "acme" });
      const orders = tenant.segment("orders").segment("{orderId}");
      tenant.segment("orders/{orderId}");
      // @ts-expect-error misspelled descendant
      tenant.segment("order/{orderId}");
      // @ts-expect-error undeclared HTTP verb
      orders.method("delete");
      const get = orders.method("get");
      // @ts-expect-error orderId and locale are both required
      get.send();
      const identified = get.path({ orderId: 42 });
      // @ts-expect-error locale is still required
      identified.send();
      // @ts-expect-error the operation's string locale overrides the path item
      identified.query({ locale: 42 });
      const uncertain: { locale?: string } = {};
      // @ts-expect-error an optional property does not prove locale is present
      identified.query(uncertain).send();
      const result = await identified.query({ locale: "en-US" }).send();
      if (result.matchedStatus === "200") {
        const code: 200 = result.status;
        const id: number = result.body.id;
        // @ts-expect-error this is the success body
        result.body.error;
      }
      if (result.matchedStatus === "404") {
        const error: string = result.body.error;
      }
      const search = route("/search").method("get");
      // @ts-expect-error required whole-query value is missing
      search.send();
      // @ts-expect-error streaming also needs the whole-query value
      search.stream();
      // @ts-expect-error .query() needs the complete value
      search.query({ tags: ["sale"] });
      // @ts-expect-error the Parameter Object's name is not a wrapper
      search.query({ filters: { term: "boots" } });
      await search.query({ term: "boots", tags: ["sale"] }).query({ term: "shoes" }).send();
      await search.query({ term: "boots" }).stream();
      const lookup = route("/lookup").method("get");
      await lookup.send();
      await lookup.query("shoes").send();
      await lookup.query(null).send();
      // @ts-expect-error undefined is not a supplied query value
      lookup.query(undefined);
      // @ts-expect-error the JSON query schema is a string or null
      lookup.query({ search: "shoes" });
      const download = route("/download").method("get");
      // @ts-expect-error the stream method requires the operation's query
      await download.stream();
      const completed = download.query({ format: "pdf" });
      const streamed = await completed.stream({ signal: new AbortController().signal });
      if (streamed.matchedStatus === "200") {
        const bytes: ReadableStream<Uint8Array> = streamed.body;
      } else {
        const message: string = streamed.body;
      }
      const buffered = await completed.send();
      if (buffered.matchedStatus === "200") {
        const bytes: ArrayBuffer = buffered.body;
      }
      // @ts-expect-error routes are selected by path and method
      route.operations();
      // @ts-expect-error a JSON-only route cannot be streamed
      await identified.query({ locale: "en-US" }).stream();
      const update = orders.method("post").path({ orderId: 42 });
      // @ts-expect-error the post body is required
      update.send();
      // @ts-expect-error the payload is typed from the Order schema
      update.body({ id: "42" });
      // @ts-expect-error undefined is not a body
      update.body(undefined);
      await update.query({ body: "summary" }).body({ id: 42 }).send();
      await tenant.segment("customers").method("get").send({ authenticate: false, redirect: "manual", credentials: "omit" });
    `,
    );

    expect(clientDiagnostics($.path("consumer.ts"))).toEqual([]);
  });
});

it("shares canonical module spelling and exports with standalone schema generation", async () => {
  await usingTemporaryFiles(async ($) => {
    const schemaRef = (name: string) => ({
      $ref: `#/components/schemas/${name}`,
    });
    const responses = { 204: { description: "Accepted" } };
    const post = (content: object) => ({
      post: { requestBody: { required: true, content }, responses },
    });
    await $.add(
      "api.json",
      JSON.stringify({
        openapi: "3.1.0",
        info: { title: "Canonical models", version: "1" },
        paths: {
          "/lower": post(json(schemaRef("record"))),
          "/alias": post(json(schemaRef("RecordAlias"))),
          "/fragment": post(
            json({ $ref: "#/components/parameters/Limit/schema" }),
          ),
          "/upload": post({
            "multipart/form-data": {
              schema: schemaRef("Upload"),
              encoding: { payload: { contentType: "application/json" } },
            },
          }),
        },
        components: {
          parameters: { Limit: parameter("limit", "query", integer) },
          schemas: {
            Metadata: {
              type: "object",
              required: ["encoded"],
              properties: { encoded: { type: "string", format: "binary" } },
            },
            record: string,
            Record: integer,
            RecordAlias: schemaRef("record"),
            Unused: {
              type: "object",
              properties: { active: { type: "boolean" } },
            },
            Upload: {
              type: "object",
              required: ["file", "payload", "raw"],
              properties: {
                file: { type: "string", format: "binary" },
                payload: schemaRef("Metadata"),
                raw: {},
              },
            },
          },
        },
      }),
    );
    const source = $.path("api.json");
    const typeOptions = { preferInterfaces: true };
    const standalone = await generateSchemas({
      spec: source,
      destination: $.path("standalone"),
      typeOptions,
    });
    expect([...standalone].sort()).toEqual([
      "Metadata.ts",
      "Record.ts",
      "RecordAlias.ts",
      "Unused.ts",
      "Upload.ts",
    ]);
    const files = await generateFluentClient({
      spec: source,
      destination: $.path("client"),
      typeOptions,
    });

    const schemaDirectory = "types/components/schemas/";
    expect(
      files.filter((path) => path.startsWith(schemaDirectory)).sort(),
    ).toEqual(standalone.map((path) => schemaDirectory + path).sort());
    for (const path of standalone) {
      expect(await $.read(`client/${schemaDirectory}${path}`)).toBe(
        await $.read(`standalone/${path}`),
      );
    }
    const client = await $.read("client/index.ts");
    expect(client).toContain("./types/components/schemas/Record.js");
    expect(client).not.toContain("adapterBody");

    await $.add(
      "consumer.ts",
      `
      import { createClient } from "./client/index.js";
      const route = createClient({ baseUrl: "https://example.test" });
      const lower = route("/lower").method("post");
      await lower.body("lower-case model").send();
      // @ts-expect-error the upper-case model is a different declaration
      lower.body(1);
      const alias = route("/alias").method("post");
      await alias.body("alias model").send();
      // @ts-expect-error alias targets the string declaration
      alias.body(1);
      const fragment = route("/fragment").method("post");
      await fragment.body(1).send();
      // @ts-expect-error the operation-only reference targets an integer
      fragment.body("1");
      const upload = route("/upload").method("post");
      const file = new Blob();
      const raw = new Uint8Array();
      const payload = { encoded: "encoded bytes" };
      await upload.body({ file, raw, payload }).send();
      await upload.body({ file: raw, raw, payload }).send();
      await upload.body(new FormData()).send();
      // @ts-expect-error the JSON part retains its canonical binary-string type
      upload.body({ file, raw, payload: { encoded: new Blob() } });
      // @ts-expect-error file parts accept binary input
      upload.body({ file: "plain string", raw, payload });
      `,
    );
    expect(clientDiagnostics($.path("consumer.ts"))).toEqual([]);
  });
});

it.each([
  {
    openapi: "3.0.3",
    exclusiveMinimum: { minimum: 0, exclusiveMinimum: true },
    png: { schema: { type: "string", format: "binary" } },
  },
  {
    openapi: "3.1.0",
    exclusiveMinimum: { exclusiveMinimum: 0 },
    png: { schema: { contentMediaType: "image/png" } },
  },
])(
  "runs generated OpenAPI $openapi validators with string-to-code compilation disabled",
  async ({ openapi, exclusiveMinimum, png }) => {
    await usingTemporaryFiles(async ($) => {
      await $.add("package.json", '{"type":"module"}');
      await $.add(
        "node_modules/@counterfact/client/package.json",
        JSON.stringify({
          type: "module",
          exports: {
            "./fetch": "./fetch.js",
            "./validation-helpers": "./validation-helpers.js",
          },
        }),
      );
      for (const module of ["fetch", "validation-helpers"]) {
        const built = new URL(
          `../../client/dist/${module}.js`,
          import.meta.url,
        );
        await $.add(
          `node_modules/@counterfact/client/${module}.js`,
          `export * from ${JSON.stringify(built.href)};`,
        );
      }
      await $.add(
        "api.json",
        JSON.stringify({
          openapi,
          info: { title: "Orders", version: "1" },
          security: [{ userToken: ["orders:read"] }],
          paths: {
            "/image": {
              put: {
                security: [],
                requestBody: {
                  required: true,
                  content: { "image/png": png },
                },
                responses: { 204: { description: "Uploaded" } },
              },
            },
            "/orders/{orderId}": {
              parameters: [
                parameter("orderId", "path", integer),
                parameter("orderId", "query", integer),
                parameter("orderId", "header", integer),
                parameter("orderId", "cookie", integer),
              ],
              get: {
                responses: {
                  "200": {
                    description: "Order",
                    content: json({ $ref: "#/components/schemas/Order" }),
                  },
                  "4XX": {
                    description: "Request failed",
                    content: {
                      "text/*": {
                        schema: { type: "string", minLength: 2 },
                      },
                    },
                  },
                },
              },
            },
          },
          components: {
            securitySchemes: {
              userToken: {
                type: "oauth2",
                flows: {
                  clientCredentials: {
                    tokenUrl: "https://example.test/token",
                    scopes: { "orders:read": "Read orders" },
                  },
                },
              },
            },
            schemas: {
              Order: {
                type: "object",
                required: ["id", "items"],
                properties: {
                  id: { type: "integer", ...exclusiveMinimum },
                  child: { $ref: "#/components/schemas/Order" },
                  items: {
                    type: "array",
                    uniqueItems: true,
                    items: { type: "object" },
                  },
                },
              },
            },
          },
        }),
      );
      const specification = await Specification.fromFile($.path("api.json"));
      await generateFetchClient(specification, $.path("generated"), "");
      const validators = await $.read("generated/response-validators.ts");
      expect(validators).toContain("@counterfact/client/validation-helpers");
      expect(validators).not.toContain("require(");
      for (const module of ["index", "response-validators"]) {
        const source = await $.read(`generated/${module}.ts`);
        const { outputText } = ts.transpileModule(source, {
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
          },
        });
        await $.add(`generated/${module}.js`, outputText);
      }
      await $.add(
        "consumer.mjs",
        `
        import assert from "node:assert/strict";
        import { InvalidResponseError } from "@counterfact/client/fetch";
        import { createClient } from "./generated/index.js";
        const config = response => ({
          baseUrl: "https://example.test",
          auth: {
            userToken: ({ scopes }) => {
              assert.deepEqual(scopes, ["orders:read"]);
              return "generated-client-token";
            },
          },
          fetch: async (url, init) => {
            assert.equal(url.pathname, "/orders/42");
            assert.equal(url.searchParams.get("orderId"), "42");
            assert.equal(init.headers.get("orderId"), "42");
            assert.equal(init.headers.get("Cookie"), "orderId=42");
            assert.equal(init.headers.get("Authorization"), "Bearer generated-client-token");
            assert.equal(init.redirect, "manual");
            return response;
          },
        });
        const bytes = new Uint8Array([137, 80, 78, 71]);
        const upload = createClient({
          baseUrl: "https://example.test",
          fetch: async (url, init) => {
            const req = new Request(url, init);
            assert.equal(req.headers.get("content-type"), "image/png");
            assert.deepEqual(new Uint8Array(await req.arrayBuffer()), bytes);
            return new Response(null, { status: 204 });
          },
        })("/image").method("put");
        assert.equal((await upload.body(new Blob([bytes])).send()).status, 204);
        assert.equal((await upload.body(bytes.buffer).send()).status, 204);

        const send = response => createClient(config(response))("/orders/{orderId}")
          .method("get")
          .path({ orderId: 42 })
          .query({ orderId: 42 })
          .headers({ orderId: 42 })
          .cookies({ orderId: 42 })
          .send({ authenticate: true, redirect: "manual" });
        const nested = { id: 1, items: [], child: { id: 2, items: [] } };
        assert.deepEqual((await send(Response.json(nested))).body, nested);
        const invalid = error => error instanceof InvalidResponseError && error.reason === "schema-mismatch";
        await assert.rejects(send(Response.json({ ...nested, child: { id: 0, items: [] } })), invalid);
        await assert.rejects(send(Response.json({ ...nested, items: [{ name: "same" }, { name: "same" }] })), invalid);
        const throttled = await send(new Response("slow down", { status: 429 }));
        assert.equal(throttled.status, 429);
        assert.equal(throttled.matchedStatus, "4XX");
        assert.equal(throttled.mediaType, "text/*");
        assert.equal(throttled.body, "slow down");
        await assert.rejects(send(new Response("😀", { status: 429 })), invalid);
        assert.equal((await send(new Response("😀😀", { status: 429 }))).body, "😀😀");
        await assert.rejects(send(Response.json({ ...nested, id: 0 })), invalid);
      `,
      );
      // The subprocess reads only the generated fixture and the built client runtime.
      execFileSync(
        process.execPath,
        ["--disallow-code-generation-from-strings", "consumer.mjs"],
        { cwd: $.path(""), stdio: "pipe" },
      );
    });
  },
);
