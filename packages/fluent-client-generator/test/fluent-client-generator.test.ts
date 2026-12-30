import { execFileSync } from "node:child_process";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "@jest/globals";
import { usingTemporaryFiles } from "using-temporary-files";

import { runCli } from "../src/cli.js";
import { generateFluentClient, watchFluentClient } from "../src/index.js";

const document = JSON.stringify({
  openapi: "3.1.0",
  info: { title: "Pets", version: "1" },
  paths: {
    "/pets": {
      get: {
        responses: {
          200: {
            description: "Pets",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Pet" },
              },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Pet: {
        type: "object",
        properties: {
          name: { type: ["string", "null"] },
        },
      },
    },
  },
});

const overlay = JSON.stringify({
  overlay: "1.0.0",
  info: { title: "Add age", version: "1" },
  actions: [
    {
      target: "$.components.schemas.Pet.properties",
      update: { age: { type: "integer" } },
    },
  ],
});

describe("generateFluentClient", () => {
  it("writes a leaf client directly into the chosen directory", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.json", document);
      const files = await generateFluentClient({
        spec: $.path("openapi.json"),
        destination: $.path("client"),
      });

      expect(files.toSorted()).toEqual([
        "index.ts",
        "response-validators.ts",
        "types/components/schemas/Pet.ts",
      ]);
      expect(await $.read("client/index.ts")).toContain(
        "export const routeDefinition",
      );
    });
  });

  it("generates Petstore routes and syntactically valid response validators", async () => {
    await usingTemporaryFiles(async ($) => {
      await generateFluentClient({
        spec: fileURLToPath(
          new URL(
            "../../../test-fixtures/openapi/petstore.yaml",
            import.meta.url,
          ),
        ),
        destination: $.path("client"),
      });

      await expect($.read("client/index.ts")).resolves.toContain(
        '"/pet/{petId}"',
      );
      const validators = await $.read("client/response-validators.ts");
      execFileSync(process.execPath, ["--input-type=module", "--check"], {
        input: stripTypeScriptTypes(validators),
      });
    });
  });

  it("generates form-encoded whole-query metadata for the example spec", async () => {
    await usingTemporaryFiles(async ($) => {
      await generateFluentClient({
        spec: fileURLToPath(
          new URL(
            "../../../test-fixtures/openapi/example.yaml",
            import.meta.url,
          ),
        ),
        destination: $.path("client"),
      });

      const client = await $.read("client/index.ts");
      expect(client).toContain('"/search"');
      expect(client).toContain(
        'mediaType: "application/x-www-form-urlencoded"',
      );
    });
  });

  it("applies overlay additions and removals to the client routes", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add(
        "openapi.yaml",
        [
          "openapi: 3.0.3",
          "info: { title: Overlay example, version: 1 }",
          "paths:",
          "  /old:",
          "    get:",
          "      responses: { '200': { description: old } }",
        ].join("\n"),
      );
      await $.add(
        "overlay.yaml",
        [
          "overlay: 1.0.0",
          "actions:",
          "  - target: $.paths",
          "    update:",
          "      /new:",
          "        get:",
          "          responses: { '200': { description: new } }",
          "  - target: $.paths['/old']",
          "    remove: true",
        ].join("\n"),
      );

      await generateFluentClient({
        spec: $.path("openapi.yaml"),
        destination: $.path("client"),
        overlays: [$.path("overlay.yaml")],
      });

      const client = await $.read("client/index.ts");
      expect(client).toContain('"/new"');
      expect(client).not.toContain('"/old"');
    });
  });

  it("writes the client entry points for a configured portfolio", async () => {
    await usingTemporaryFiles(async ($) => {
      const contract = (path: string) =>
        JSON.stringify({
          openapi: "3.0.3",
          info: { title: "Store", version: "1.0.0" },
          paths: {
            [path]: { get: { responses: { 200: { description: "ok" } } } },
          },
        });
      await $.add("catalog-v1.json", contract("/customers"));
      await $.add("catalog-v2.json", contract("/orders"));
      const first = $.path("catalog-v1.json");
      const second = $.path("catalog-v2.json");
      const files = await generateFluentClient({
        destination: $.path("out"),
        spec: [
          { source: first, group: "catalog", version: "v1", prefix: "/v1" },
          { source: first, group: "billing", prefix: "/billing" },
          { source: second, group: "catalog", version: "v2", prefix: "/v2" },
        ],
      });

      expect(files).toHaveLength(8);
      const rootClient = await $.read("out/index.ts");
      expect(rootClient).toContain('prefix: "/v1"');
      expect(rootClient.indexOf('prefix: "/v1"')).toBeLessThan(
        rootClient.indexOf('prefix: "/billing"'),
      );
      expect(rootClient.indexOf('prefix: "/billing"')).toBeLessThan(
        rootClient.indexOf('prefix: "/v2"'),
      );
      const catalog = await $.read("out/catalog/index.ts");
      expect(catalog).toContain("Parameters<typeof createClient2>[0]");
      expect(catalog).toContain('options.versions?.["v2"]');
      const v2 = await $.read("out/catalog/v2/index.ts");
      expect(v2).toContain("export const routeDefinition");
      expect(v2).toContain('"/orders"');
      await expect($.read("out/catalog/v1/index.ts")).resolves.toContain(
        '"/customers"',
      );
      expect(await $.read("out/billing/response-validators.ts")).toContain(
        "export const responseValidators",
      );
    });
  });

  it("writes a root mount for one versioned unnamed source", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.json", document);
      expect(
        await generateFluentClient({
          spec: {
            source: $.path("openapi.json"),
            version: " v1 ",
            prefix: "/one",
          },
          destination: $.path("client"),
        }),
      ).toEqual(expect.arrayContaining(["index.ts", "v1/index.ts"]));
      expect(await $.read("client/index.ts")).toContain('prefix: "/one"');
    });
  });

  it.each([
    [[], "Supply an OpenAPI document"],
    ["_", "Supply an OpenAPI document"],
    [[{ source: "a" }, { source: "b", group: "b" }], "non-empty group"],
    [[{ source: "a", group: "../a" }], "portable relative directory"],
    [[{ source: "a", group: "C:/a" }], "portable relative directory"],
    [[{ source: "a", group: "a//b" }], "portable relative directory"],
    [[{ source: "a", group: "a/COM1.log" }], "portable relative directory"],
    [[{ source: "a", version: "v1/nested" }], "portable directory name"],
    [[{ source: "a", version: "\\v1" }], "portable directory name"],
    [[{ source: "a", version: ".." }], "portable directory name"],
    [
      [
        { source: "a", group: "pets" },
        { source: "b", group: "pets", version: "v2" },
      ],
      "mix versioned and unversioned",
    ],
    [
      [
        { source: "a", group: "pets", version: "v1" },
        { source: "b", group: "pets", version: "V1" },
      ],
      "More than one spec writes to output directory",
    ],
    [
      [
        { source: "a", group: "Pets", version: "v1" },
        { source: "b", group: "pets", version: "v2" },
      ],
      "differ only by case",
    ],
    [
      [
        { source: "a", group: "Service/pets" },
        { source: "b", group: "service/orders" },
      ],
      "differ only by case",
    ],
    [
      [
        { source: "a", group: "pets", version: "v1" },
        { source: "b", group: "pets/v1", version: "v2" },
      ],
      "overlaps a client output directory",
    ],
    [
      [
        { source: "a", group: "pets" },
        { source: "b", group: "pets/types" },
      ],
      "overlaps generated client files",
    ],
    [[{ source: "a", group: "index.ts" }], "overlaps generated client files"],
    [
      [
        { source: "a", group: "pets", version: "v1" },
        { source: "b", group: "pets/v1/index.ts" },
      ],
      "overlaps generated client files",
    ],
  ] as const)(
    "preflights invalid spec configuration %j",
    async (spec, message) => {
      await usingTemporaryFiles(async ($) => {
        await expect(
          generateFluentClient({ spec, destination: $.path("client") }),
        ).rejects.toThrow(message);
        await expect($.read("client/index.ts")).rejects.toThrow();
      });
    },
  );

  it("checks every source before writes and keeps existing output files", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.json", document);
      await $.add("client/stocks", "saved user file");
      const first = { source: $.path("openapi.json"), group: "pets" };
      const destination = $.path("client");
      await expect(
        generateFluentClient({
          spec: [first, { source: $.path("missing.json"), group: "inventory" }],
          destination,
        }),
      ).rejects.toThrow("missing.json");
      await expect(
        generateFluentClient({
          spec: [first, { source: $.path("openapi.json"), group: "stocks" }],
          destination,
        }),
      ).rejects.toThrow("must be a directory within the selected output");
      expect(await $.read("client/stocks")).toBe("saved user file");
      await expect($.read("client/pets/index.ts")).rejects.toThrow();
    });
  });

  it("closes a watcher if initial generation fails", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("broken.json", "{");
      await expect(
        watchFluentClient({
          spec: $.path("broken.json"),
          destination: $.path("client"),
        }),
      ).rejects.toThrow();
      await expect($.read("client/index.ts")).rejects.toThrow();
    });
  });
});

describe("fluent-client-generator CLI", () => {
  it("applies schema presentation and overlay flags to a positional spec", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.json", document);
      await $.add("overlay.json", overlay);
      await runCli(
        [
          $.path("openapi.json"),
          $.path("client"),
          "--enum-style",
          "enum",
          "--prefer-interfaces",
          "--ignore-nullable",
          "--validation-jsdoc",
          "--overlay",
          $.path("overlay.json"),
        ],
        "0.1.0",
      );

      const schema = await $.read("client/types/components/schemas/Pet.ts");
      expect(schema).toContain("export interface Pet");
      expect(schema).toContain("age?: number");
      expect(schema).toContain("name?: string");
      expect(schema).not.toContain("| null");
    });
  });

  it("uses its own config and gives explicit arguments precedence", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.json", document);
      await $.add("overlay.json", overlay);
      await $.add(
        "client.yaml",
        JSON.stringify({
          spec: [
            {
              source: $.path("openapi.json"),
              group: "services/pets",
              overlays: [$.path("overlay.json")],
            },
          ],
          destination: $.path("default"),
          overlay: [$.path("missing-overlay.json")],
          "prefer-interfaces": true,
        }),
      );
      await runCli(["--config", $.path("client.yaml")], "0.1.0");
      expect(
        await $.read("default/services/pets/types/components/schemas/Pet.ts"),
      ).toContain("age?: number");
      expect(await $.read("default/index.ts")).toContain(
        "./services/pets/index.js",
      );
      await runCli(
        [
          $.path("openapi.json"),
          $.path("overridden"),
          "--config",
          $.path("client.yaml"),
          "--overlay",
          $.path("overlay.json"),
        ],
        "0.1.0",
      );
      expect(await $.read("overridden/index.ts")).toContain(
        "export const routeDefinition",
      );
      expect(
        await $.read("overridden/types/components/schemas/Pet.ts"),
      ).toContain("age?: number");
    });
  });

  it("generates the initial client when watch mode starts", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.json", document);
      const watcher = await runCli(
        [$.path("openapi.json"), $.path("client"), "--watch"],
        "0.1.0",
      );
      try {
        expect(watcher?.files).toContain("index.ts");
        expect(await $.read("client/index.ts")).toContain(
          "export const routeDefinition",
        );
      } finally {
        await watcher?.close();
      }
    });
  });

  it.each([
    ["null", "Supply a destination directory"],
    ["[]", "YAML mapping"],
    ["serve: true", "Unknown Fetch client config option: serve"],
    ["watch: enabled", "watch config option must be a boolean"],
    ["preferInterfaces: enabled", "must be booleans"],
    ["enumStyle: unknown", "--enum-style must be one of"],
  ])(
    "reports invalid or missing options from config %s",
    async (config, message) => {
      await usingTemporaryFiles(async ($) => {
        await $.add("client.yaml", config);
        await expect(
          runCli(["--config", $.path("client.yaml")], "0.1.0"),
        ).rejects.toThrow(message);
      });
    },
  );

  it.each([
    ["spec: cats.yaml\noverlay: string", "Overlays must be paths or URLs"],
    ["spec: { source: cats.yaml, group: 1 }", "portable relative directory"],
    ["spec: { source: cats.yaml, version: 1 }", "portable directory name"],
    [
      "spec: { source: cats.yaml, prefix: 1 }",
      "The spec prefix must be a string",
    ],
  ])(
    "reports malformed config data %s before generation",
    async (config, message) => {
      await usingTemporaryFiles(async ($) => {
        await $.add(
          "client.yaml",
          `destination: ${JSON.stringify($.path("client"))}\n${config}`,
        );
        await expect(
          runCli(["--config", $.path("client.yaml")], "0.1.0"),
        ).rejects.toThrow(message);
        await expect($.read("client/index.ts")).rejects.toThrow();
      });
    },
  );
});

// Referenced operation schemas use the same physical module names as simulator output.
const INLINE_PATH_SCHEMA_SPEC = [
  "openapi: 3.0.3",
  "info: { title: Pets, version: 1.0.0 }",
  "paths:",
  "  /pets/{petId}:",
  "    get:",
  "      parameters:",
  "        - { name: petId, in: path, required: true, schema: { type: string } }",
  "      responses:",
  "        '200':",
  "          description: ok",
  "          content:",
  "            application/json:",
  "              schema:",
  "                type: object",
  "                properties:",
  "                  name: { type: string }",
  "  /owners/{ownerId}:",
  "    get:",
  "      parameters:",
  "        - { name: ownerId, in: path, required: true, schema: { type: string } }",
  "      responses:",
  "        '200':",
  "          description: ok",
  "          content:",
  "            application/json:",
  "              schema:",
  "                $ref: '#/paths/~1pets~1{petId}/get/responses/200/content/application~1json/schema'",
].join("\n");

const INLINE_SCHEMA_MODULE =
  "paths/~1pets~1{petId}/get/responses/200/content/application~1json/schema";

describe("path parameter file naming", () => {
  it("escapes braces in referenced path schema modules but keeps logical paths", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", INLINE_PATH_SCHEMA_SPEC);
      await generateFluentClient({
        spec: $.path("openapi.yaml"),
        destination: $.path("out"),
        pathParameterStyle: "underscore",
      });
      const escaped = INLINE_SCHEMA_MODULE.replace("{petId}", "~2petId~3");
      await expect($.read(`out/types/${escaped}.ts`)).resolves.toBeDefined();
      await expect(
        $.read(`out/types/${INLINE_SCHEMA_MODULE}.ts`),
      ).rejects.toThrow();
      const index = await $.read("out/index.ts");
      expect(index).toContain(`/${escaped}.js"`);
      expect(index).toContain('"/pets/{petId}"');
    });
  });
});
