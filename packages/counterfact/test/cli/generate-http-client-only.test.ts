import { describe, expect, it } from "@jest/globals";
import { usingTemporaryFiles } from "using-temporary-files";

import {
  generateHttpClientOnly,
  validateHttpClientOnlyOptions,
} from "../../src/cli/generate-http-client-only.js";

const valid = { conflictingOptions: [], source: "openapi.yaml" };

describe("validateHttpClientOnlyOptions", () => {
  it("accepts a single spec", () => {
    expect(() => validateHttpClientOnlyOptions(valid)).not.toThrow();
  });

  it("rejects explicit conflicting options by flag name", () => {
    expect(() =>
      validateHttpClientOnlyOptions({
        ...valid,
        conflictingOptions: ["serve", "generateSchemasOnly"],
      }),
    ).toThrow(
      "--generate-http-client-only cannot be combined with --serve, --generate-schemas-only.",
    );
  });

  it("requires an OpenAPI document", () => {
    expect(() =>
      validateHttpClientOnlyOptions({ ...valid, source: "_" }),
    ).toThrow(/requires an OpenAPI document/u);
    expect(() =>
      validateHttpClientOnlyOptions({ ...valid, specs: [] }),
    ).toThrow(/requires an OpenAPI document/u);
  });

  it("rejects versioned specs", () => {
    expect(() =>
      validateHttpClientOnlyOptions({
        ...valid,
        specs: [{ source: "a.yaml", group: "a", version: "v1" }],
      }),
    ).toThrow(/does not support versioned APIs/u);
  });

  it("rejects specs that would write the same client directory", () => {
    expect(() =>
      validateHttpClientOnlyOptions({
        ...valid,
        specs: [
          { source: "a.yaml", group: "catalog" },
          { source: "b.yaml", group: "catalog/" },
        ],
      }),
    ).toThrow('each client gets its own directory ("catalog/clients")');
  });
});

function spec(path: string, schemaName: string): string {
  return [
    "openapi: 3.0.3",
    "info: { title: T, version: 1.0.0 }",
    "paths:",
    `  /${path}:`,
    "    get:",
    "      responses:",
    "        '200':",
    "          description: OK",
    "          content:",
    "            application/json:",
    `              schema: { $ref: '#/components/schemas/${schemaName}' }`,
    "components:",
    "  schemas:",
    `    ${schemaName}: { type: object, properties: { id: { type: string } } }`,
  ].join("\n");
}

describe("generateHttpClientOnly", () => {
  it("writes a standalone client for each group and nothing else", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("pets.yaml", spec("pets", "Pet"));
      await $.add("billing.yaml", spec("invoices", "Invoice"));

      const written = await generateHttpClientOnly({
        basePath: $.path("out"),
        clientOptions: {},
        overlays: [],
        source: "_",
        specs: [
          { source: $.path("pets.yaml"), group: "pets" },
          { source: $.path("billing.yaml"), group: "billing" },
        ],
        typeOptions: { preferInterfaces: true },
      });

      expect(written).toContain("pets/types/Pet.ts");
      expect(written).toContain("billing/http-client.ts");
      expect(written).toContain("billing/clients/Invoices.ts");
      expect(await $.read("out/pets/types/Pet.ts")).toContain(
        "export interface Pet {",
      );
      expect(await $.read("out/pets/clients/Pets.ts")).toContain(
        'import type { Pet } from "../types/Pet.js";',
      );
      await expect($.read("out/pets/types/index.ts")).rejects.toThrow();
      await expect($.read("out/pets/http-client/index.ts")).rejects.toThrow();
    });
  });
});
