import { describe, expect, it } from "@jest/globals";
import { usingTemporaryFiles } from "using-temporary-files";

import { runCli } from "../src/cli.js";

const spec = JSON.stringify({
  openapi: "3.1.0",
  info: { title: "Pets", version: "1" },
  paths: {},
  components: {
    schemas: {
      Pet: {
        type: "object",
        properties: { name: { type: "string" } },
      },
    },
  },
});

describe("sta-client-generator CLI", () => {
  it("accepts positional paths and applies schema presentation flags", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.json", spec);
      await runCli(
        [
          $.path("openapi.json"),
          $.path("sdk"),
          "--prefer-interfaces",
          "--ignore-nullable",
          "--validation-jsdoc",
          "--enum-style",
          "const",
        ],
        "0.1.0",
      );
      expect(await $.read("sdk/types/Pet.ts")).toContain(
        "export interface Pet",
      );
    });
  });

  it("uses its own YAML config, and explicit CLI options take precedence", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.json", spec);
      await $.add(
        "overlay.yaml",
        `overlay: "1.0.0"
info:
  title: Add owner
  version: "1"
actions:
  - target: "$.components.schemas.Pet.properties"
    update:
      owner:
        type: string
`,
      );
      await $.add(
        "sdk.yaml",
        JSON.stringify({
          spec: { source: $.path("openapi.json"), group: "store" },
          destination: $.path("sdk"),
          "api-class-name": "PetShop",
          "enum-style": "enum",
          "prefer-interfaces": true,
          overlay: [$.path("missing-overlay.yaml")],
        }),
      );

      await runCli(
        [
          "--config",
          $.path("sdk.yaml"),
          "--api-class-name",
          "PetStore",
          "--overlay",
          $.path("overlay.yaml"),
        ],
        "0.1.0",
      );
      expect(await $.read("sdk/store/types/Pet.ts")).toContain(
        "owner?: string",
      );
      expect(await $.read("sdk/store/clients/index.ts")).toContain(
        "export class PetStore",
      );
    });
  });

  it.each([
    ["[]", "YAML mapping"],
    ["plugins: []", "Unknown SDK config option: plugins"],
    ["ignoreNullable: maybe", "must be booleans"],
    ["enumStyle: keys", "--enum-style must be one of"],
    ["overlay: api.yaml", "Overlays must be paths or URLs"],
  ])("reports invalid config %s before writing", async (config, message) => {
    await usingTemporaryFiles(async ($) => {
      await $.add("sdk.yaml", config);
      await $.add("openapi.json", spec);
      await expect(
        runCli(
          [
            $.path("openapi.json"),
            $.path("sdk"),
            "--config",
            $.path("sdk.yaml"),
          ],
          "0.1.0",
        ),
      ).rejects.toThrow(message);
      await expect($.read("sdk/http-client.ts")).rejects.toThrow();
    });
  });
});
