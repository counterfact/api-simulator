import { EventEmitter, on } from "node:events";
import { it } from "node:test";
import { fileURLToPath } from "node:url";

import { expect } from "expect";
import ts from "typescript";
import { usingTemporaryFiles } from "using-temporary-files";

import { generateFluentClient, watchFluentClient } from "../dist/index.js";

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
    await generateFluentClient({
      destination: $.path("api"),
      spec: [
        v1,
        v2,
        {
          source: $.path("inventory.json"),
          group: "inventory",
          prefix: "/service/v2",
        },
        v3,
      ],
    });
    const entry = "api/greetings/index.ts";
    expect(await $.read(entry)).toContain('"/service/v2"');
    const mounts = Array.from(
      { length: 60 },
      (_, index) =>
        `{ prefix: "/mount${index}", definition: v1Definition, options }`,
    );
    await $.add(
      "consumer.ts",
      `import { createPrefixedFetchRoute } from "@counterfact/client/fetch";
       import { createClient } from "./api/index.js";
       import { createClient as createGreetingsClient } from "./api/greetings/index.js";
       import { createClient as createV1Client, routeDefinition as v1Definition } from "./api/greetings/v1/index.js";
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
        "@counterfact/client/*": [fileURLToPath(new URL("*.d.ts", clientDist))],
      },
    });
    expect(
      ts
        .getPreEmitDiagnostics(program)
        .map((diagnostic) =>
          ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
        ),
    ).toEqual([]);
  });
});

async function nextUpdate(events, matches) {
  const signal = AbortSignal.timeout(5000);
  for await (const [update] of on(events, "update", { signal })) {
    if (matches(update)) return update;
  }
}

const overlay = (path) =>
  JSON.stringify({
    overlay: "1.0.0",
    info: { title: "Local operations", version: "1" },
    actions: [{ target: "$.paths", update: { [path]: operation() } }],
  });

it("regenerates affected groups and recovers from invalid spec saves", async () => {
  await usingTemporaryFiles(async ($) => {
    await $.add("v1.json", spec({ "/greeting": operation() }));
    await $.add("v2.json", spec({ "/greeting": operation() }));
    await $.add("inventory.json", spec({ "/stock": operation() }));
    await $.add("overlay.json", overlay("/extra"));

    const events = new EventEmitter();
    const watcher = await watchFluentClient(
      {
        destination: $.path("api"),
        spec: [
          {
            source: $.path("v1.json"),
            group: "greetings",
            version: "v1",
            prefix: "/v1",
          },
          {
            source: $.path("v2.json"),
            group: "greetings",
            version: "v2",
            prefix: "/v2",
            overlays: [$.path("overlay.json")],
          },
          { source: $.path("inventory.json"), group: "inventory" },
        ],
      },
      (update) => events.emit("update", update),
    );
    try {
      const v1 = "api/greetings/v1/index.ts";
      const v2 = "api/greetings/v2/index.ts";
      const rootBefore = await $.read("api/index.ts");
      const v1Before = await $.read(v1);
      expect(await $.read(v2)).toContain('"/extra"');

      const failed = nextUpdate(events, (update) => "error" in update);
      await $.add("v2.json", "{");
      expect((await failed).error).toBeInstanceOf(Error);
      expect(await $.read(v2)).toContain('"/greeting"');

      const unrelated = nextUpdate(events, (update) =>
        update.files?.includes("inventory/index.ts"),
      );
      await $.add("inventory.json", spec({ "/available": operation() }));
      await unrelated;
      expect(await $.read("api/inventory/index.ts")).toContain('"/available"');

      const recovered = nextUpdate(events, (update) =>
        update.files?.includes("greetings/v2/index.ts"),
      );
      await $.add("v2.json", spec({ "/newer": operation("locale") }));
      await recovered;
      expect(await $.read(v2)).toContain('"/newer"');
      expect(await $.read(v2)).not.toContain('"/greeting"');
      expect(await $.read(v1)).toBe(v1Before);
      expect(await $.read("api/greetings/index.ts")).toContain('"/v1"');
      expect(await $.read("api/greetings/index.ts")).toContain('"/v2"');

      const overlaid = nextUpdate(events, (update) =>
        update.files?.includes("greetings/v2/index.ts"),
      );
      await $.add("overlay.json", overlay("/revised"));
      await overlaid;
      expect(await $.read(v2)).toContain('"/revised"');
      expect(await $.read(v2)).not.toContain('"/extra"');
      expect(await $.read(v1)).toBe(v1Before);
      expect(await $.read("api/index.ts")).toBe(rootBefore);
    } finally {
      await watcher.close();
    }
  });
});
