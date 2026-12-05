import { usingTemporaryFiles } from "using-temporary-files";

import { generatePlugins } from "../../src/cli/generate-plugins.js";

const spec = JSON.stringify({
  openapi: "3.1.0",
  info: { title: "Plugin fixture", version: "1" },
  paths: {},
});

const plugin = `
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
export default async (inputs, options) => {
  for (const { specification, destination, version } of inputs) {
    await mkdir(destination, { recursive: true });
    await writeFile(join(destination, 'plugin.json'), JSON.stringify({
      version,
      options,
      title: specification.getRequirement('#/info/title').data,
      typeOptions: specification.typeOptions,
    }));
  }
  return inputs.length;
};`;

describe("generatePlugins", () => {
  it("resolves ESM exports and relative modules from the selected config", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.json", spec);
      await $.add("project/local.mjs", plugin);
      await $.add(
        "project/node_modules/example/package.json",
        JSON.stringify({
          name: "example",
          exports: { import: "./entry.mjs" },
        }),
      );
      await $.add("project/node_modules/example/entry.mjs", plugin);
      const options = { "keep-key": [{ active: true }] };

      const count = await generatePlugins({
        configPath: $.path("project/counterfact.yaml"),
        basePath: $.path("output"),
        source: $.path("openapi.json"),
        specs: [
          { source: $.path("openapi.json"), group: "service", version: "v1" },
          { source: $.path("openapi.json"), group: "service", version: "v2" },
        ],
        overlays: [],
        typeOptions: { preferInterfaces: true },
        plugins: [
          { module: "example", output: "packages/example", options },
          { module: "./local.mjs", output: "local" },
        ],
      });

      expect(count).toBe(4);
      expect(
        JSON.parse(
          await $.read("output/packages/example/service/v2/plugin.json"),
        ),
      ).toEqual({
        version: "v2",
        options,
        title: "Plugin fixture",
        typeOptions: { preferInterfaces: true },
      });
      expect(
        JSON.parse(await $.read("output/local/service/v1/plugin.json")),
      ).toEqual({
        version: "v1",
        title: "Plugin fixture",
        typeOptions: { preferInterfaces: true },
      });
    });
  });

  it.each([
    [
      "missing directory",
      [{ module: "./first.mjs" }, { module: "./first.mjs", output: "next" }],
      /portable relative directory/u,
    ],
    [
      "parent traversal",
      [{ module: "./first.mjs", output: "../escape" }],
      /portable relative directory/u,
    ],
    [
      "Windows drive",
      [{ module: "./first.mjs", output: "C:/escape" }],
      /portable relative directory/u,
    ],
    [
      "case duplicate",
      [
        { module: "./first.mjs", output: "Foo" },
        { module: "./first.mjs", output: "foo" },
      ],
      /must be distinct/u,
    ],
    [
      "nested roots",
      [
        { module: "./first.mjs", output: "Foo" },
        { module: "./first.mjs", output: "foo/bar" },
      ],
      /cannot be nested/u,
    ],
    [
      "missing later module",
      [
        { module: "./first.mjs", output: "first" },
        { module: "./absent.mjs", output: "later" },
      ],
      /Could not load generation plugin/u,
    ],
    [
      "invalid later export",
      [
        { module: "./first.mjs", output: "first" },
        { module: "./invalid.mjs", output: "later" },
      ],
      /must export a default function/u,
    ],
  ])(
    "preflights %s before writing any output",
    async (_label, plugins, diagnostic) => {
      await usingTemporaryFiles(async ($) => {
        await $.add("openapi.json", spec);
        await $.add("first.mjs", plugin);
        await $.add("invalid.mjs", "export const extra = 1;");
        await expect(
          generatePlugins({
            configPath: $.path("config.yaml"),
            basePath: $.path("output"),
            source: $.path("openapi.json"),
            overlays: [],
            plugins,
          }),
        ).rejects.toThrow(diagnostic);
        await expect($.read("output/first/plugin.json")).rejects.toThrow();
      });
    },
  );
});
