import ts from "typescript";
import { usingTemporaryFiles } from "using-temporary-files";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { expect } from "expect";
import { counterfact } from "../dist/app.js";
async function eventually(assertion) {
  let failure;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    try {
      await assertion();
      return;
    } catch (error) {
      failure = error;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
  throw failure;
}
const operation = (query) => ({
  get: {
    parameters: query
      ? [{ in: "query", name: query, schema: { type: "string" } }]
      : [],
    responses: {
      200: {
        description: "Greeting",
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: { message: { type: "string" } },
            },
          },
        },
      },
    },
  },
});
const spec = (paths) =>
  JSON.stringify({
    openapi: "3.0.3",
    info: { title: "Greetings", version: "1" },
    paths,
  });
it("generates root and scoped clients with precise route contracts", async () => {
  await usingTemporaryFiles(async ($) => {
    await $.add(
      "v1.json",
      spec({ "/": operation(), "/greeting": operation() }),
    );
    await $.add(
      "v2.json",
      spec({ "/greeting": operation("locale"), "/newer": operation() }),
    );
    await $.add(
      "v3.json",
      spec({ "/greeting": { ...operation(), post: operation("name").get } }),
    );
    await $.add(
      "inventory.json",
      spec({
        "/stock": operation(),
        "/greeting": { post: operation("quantity").get },
      }),
    );
    const [v1, v2, v3] = ["v1", "v2", "v3"].map((version) => ({
      source: $.path(`${version}.json`),
      group: "greetings",
      version,
      prefix: version === "v3" ? "/service/v2/" : `/service/${version}`,
    }));
    const simulator = await counterfact(
      {
        basePath: $.path("api"),
        startServer: false,
        buildCache: false,
        watch: { routes: false, types: false },
      },
      [
        v1,
        v2,
        {
          source: $.path("inventory.json"),
          group: "inventory",
          prefix: "/service/v2",
        },
        v3,
      ],
    );
    const { stop } = await simulator.start();
    try {
      const entry = "api/greetings/client/index.ts";
      expect(await $.read(entry)).toContain('"/service/v2"');
      const mounts = Array.from(
        { length: 60 },
        (_, index) =>
          `{ prefix: "/mount${index}", definition: v1Definition, options }`,
      );
      await $.add(
        "consumer.ts",
        `import { createPrefixedFetchRoute } from "@counterfact/client/fetch";
         import { createClient } from "./api/client/index.js";
         import { createClient as createGreetingsClient } from "./api/greetings/client/index.js";
         import { createClient as createV1Client, routeDefinition as v1Definition } from "./api/greetings/client/v1/index.js";
         const options = { baseUrl: "https://example.test" };
         const largeClient = createPrefixedFetchRoute([${mounts.join(",")}]);
         largeClient("/mount59/greeting").method("get").send();
         const route = createClient(options);
         route("/service/v1").method("get").send();
         route("/service/v1/").method("get").send();
         route("/service/v1/greeting").method("get").send();
         route("/service").segment("v2/newer").method("get").send();
         route("/service/v2/greeting").method("get").query({ locale: "en" }).send();
         route("/service/v2/stock").method("get").send();
         route("/service/v2/greeting").method("post").query({ quantity: "1" }).send();
         // @ts-expect-error Inventory precedes v3 in config order.
         route("/service/v2/greeting").method("post").query({ name: "Avery" });
         const greetings = createGreetingsClient(options);
         greetings("/service/v2/greeting").method("post").query({ name: "Avery" }).send();
         // @ts-expect-error The scoped client excludes the inventory group.
         greetings("/service/v2/stock");
         createV1Client(options)("/greeting").method("get").send();
         // @ts-expect-error Only v2 has this route.
         route("/service/v1/newer");
         // @ts-expect-error Only v2 has this query parameter.
         route("/service/v1/greeting").method("get").query({ locale: "en" });
         // @ts-expect-error The configured prefix belongs in the route path.
         route("/greeting");
         // @ts-expect-error The fluent client selects versions by URL.
         route.version("v2");
         createGreetingsClient({ ...options, versions: { v2: { baseUrl: "https://v2.example.test" } } });
         // @ts-expect-error The scoped client has no configured v4.
         createGreetingsClient({ ...options, versions: { v4: {} } });
         // @ts-expect-error A per-version override keeps the leaf client's option types.
         createGreetingsClient({ ...options, versions: { v2: { baseUrl: 42 } } });`,
      );
      const clientDist = new URL("../../client/dist/", import.meta.url);
      const program = ts.createProgram([$.path("consumer.ts")], {
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: [],
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        paths: {
          "@counterfact/client/*": [
            fileURLToPath(new URL("*.d.ts", clientDist)),
          ],
        },
      });
      expect(
        ts
          .getPreEmitDiagnostics(program)
          .map((diagnostic) =>
            ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
          ),
      ).toEqual([]);
    } finally {
      await stop();
    }
  });
});

it(
  "retains sibling versions when either watched specification changes",
  { timeout: 30_000 },
  async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("v1.json", spec({ "/greeting": operation() }));
      await $.add("v2.json", spec({ "/greeting": operation() }));
      const simulator = await counterfact(
        {
          basePath: $.path("api"),
          startServer: false,
          buildCache: false,
          startRepl: false,
        },
        ["v1", "v2"].map((version) => ({
          source: $.path(`${version}.json`),
          group: "greetings",
          version,
          prefix: `/${version}`,
        })),
      );
      const { stop } = await simulator.start();
      const shared = "api/greetings/types/paths/greeting.types.ts";
      const expectBothVersions = async () => {
        const content = await $.read(shared);
        expect(content).toContain("v1: HTTP_GET_$_v1");
        expect(content).toContain("v2: HTTP_GET_$_v2");
      };
      try {
        await expectBothVersions();
        const v1Client = "api/greetings/client/v1/index.ts";
        const v2Client = "api/greetings/client/v2/index.ts";
        const v1Before = await $.read(v1Client);
        await $.add(
          "v2.json",
          spec({
            "/greeting": operation("foo"),
            "/newer": operation(),
          }),
        );
        await eventually(async () => {
          expect(
            await $.read("api/greetings/types/v2/paths/greeting.types.ts"),
          ).toContain("foo?: string");
          expect(await $.read("api/greetings/types/index.ts")).toContain(
            '"/newer"',
          );
          await expectBothVersions();
          expect(await $.read(v2Client)).toContain('"/newer"');
          expect(await $.read(v1Client)).toBe(v1Before);
        });
        await $.add(
          "api/greetings/routes/greeting.ts",
          `
        import type { Routes } from "../types/index.js";
        export const GET: Routes["/greeting"]["GET"] = ($) => {
          if ($.minVersion("v2")) {
            const version: "v2" = $.version;
            const foo: string | undefined = $.query.foo;
            return $.response.status(200).random();
          }
          const version: "v1" = $.version;
          // @ts-expect-error Only v2 has query parameters.
          $.query;
          return $.response.status(200).random();
        };
      `,
        );
        // A second watcher event can still be publishing shared type files.
        await eventually(async () => {
          const program = ts.createProgram(
            [$.path("api/greetings/routes/greeting.ts")],
            {
              strict: true,
              noEmit: true,
              skipLibCheck: true,
              types: [],
              target: ts.ScriptTarget.ES2022,
              module: ts.ModuleKind.ESNext,
              moduleResolution: ts.ModuleResolutionKind.Bundler,
              allowImportingTsExtensions: true,
            },
          );
          expect(
            ts
              .getPreEmitDiagnostics(program)
              .map((diagnostic) =>
                ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
              ),
          ).toEqual([]);
        });
        await Promise.all([
          $.add("v1.json", spec({ "/greeting": operation("bar") })),
          $.add(
            "v2.json",
            spec({ "/greeting": operation("updated"), "/newer": operation() }),
          ),
        ]);
        await eventually(async () => {
          expect(
            await $.read("api/greetings/types/v1/paths/greeting.types.ts"),
          ).toContain("bar?: string");
          expect(
            await $.read("api/greetings/types/v2/paths/greeting.types.ts"),
          ).toContain("updated?: string");
          expect(await $.read("api/greetings/types/index.ts")).toContain(
            '"/newer"',
          );
          await expectBothVersions();
        });
        await $.add("v2.json", spec({ "/newer": operation() }));
        await eventually(async () => {
          expect(await $.read(v1Client)).toContain('"/greeting"');
          expect(await $.read(v2Client)).not.toContain('"/greeting"');
          const content = await $.read(shared);
          expect(content).toContain("v1: HTTP_GET_$_v1");
          expect(content).not.toContain("v2: HTTP_GET_$_v2");
          expect(await $.read("api/greetings/types/index.ts")).toContain(
            '"/newer"',
          );
        });
      } finally {
        await stop();
      }
    });
  },
);
