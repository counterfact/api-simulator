import { usingTemporaryFiles } from "using-temporary-files";
import ts from "typescript";

import { generateSchemas } from "../src/generate-schemas.js";
import { SPEC } from "./fixtures/schema-generation.js";

function versionedSpec(petProperty: string): string {
  return [
    "openapi: 3.0.3",
    "info: { title: Versioned, version: 1.0.0 }",
    "paths: {}",
    "components:",
    "  schemas:",
    "    Pet:",
    "      type: object",
    "      required: [id]",
    "      properties:",
    "        id: { type: string }",
    `        ${petProperty}: { $ref: '#/components/schemas/Owner' }`,
    "    Owner:",
    "      type: object",
    "      properties:",
    "        name: { type: string }",
  ].join("\n");
}

function diagnostics(files: string[]): string[] {
  const program = ts.createProgram(files, {
    strict: true,
    noEmit: true,
    types: [],
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  });

  return ts
    .getPreEmitDiagnostics(program)
    .map((diagnostic) =>
      ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
    );
}

describe("generateSchemas", () => {
  it("writes only the schemas, directly into the destination", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);

      const written = await generateSchemas({
        spec: $.path("openapi.yaml"),
        destination: $.path("out"),
      });

      expect([...written].sort()).toEqual(["Owner.ts", "Pet.ts"]);
      expect(await $.read("out/Pet.ts")).toContain('from "./Owner.js"');

      for (const unexpected of [
        "out/.gitignore",
        "out/.cache/README.md",
        "out/types/index.ts",
        "out/types/components/parameters/Limit.ts",
        "out/types/components/schemas/Pet.ts",
        "out/counterfact-types/index.ts",
        "out/routes/_.context.ts",
        "out/index.ts",
      ]) {
        await expect($.read(unexpected)).rejects.toThrow();
      }
    });
  });

  it("writes into the selected directory without touching other files", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);
      await $.add("out/notes.ts", "export const notes = [];");

      const written = await generateSchemas({
        spec: $.path("openapi.yaml"),
        destination: $.path("out"),
        version: "v1",
      });

      expect([...written].sort()).toEqual(["v1/Owner.ts", "v1/Pet.ts"]);
      expect(await $.read("out/v1/Pet.ts")).toContain('from "./Owner.js"');
      expect(await $.read("out/notes.ts")).toBe("export const notes = [];");
      await expect($.read("out/Pet.ts")).rejects.toThrow();
    });
  });

  it("returns the physical output paths and reuses the escaped version directory", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);
      await $.add("out/V∶1/notes.txt", "keep this file");

      const written = await generateSchemas({
        spec: $.path("openapi.yaml"),
        destination: $.path("out"),
        version: "v:1",
      });

      expect([...written].sort()).toEqual(["v∶1/Owner.ts", "v∶1/Pet.ts"]);
      const sources = await Promise.all(
        written.map((path) => $.read(`out/${path}`)),
      );
      expect(sources.join("\n")).toContain('from "./Owner.js"');
      expect(await $.read("out/v∶1/notes.txt")).toBe("keep this file");
    });
  });

  it("writes schemas that compile on their own", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);

      await generateSchemas({
        spec: $.path("openapi.yaml"),
        destination: $.path("out"),
      });

      expect(
        diagnostics([$.path("out/Pet.ts"), $.path("out/Owner.ts")]),
      ).toEqual([]);
    });
  });

  it("writes nothing when the spec has no schemas", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add(
        "openapi.yaml",
        [
          "openapi: 3.0.3",
          "info: { title: Empty, version: 1.0.0 }",
          "paths: {}",
        ].join("\n"),
      );

      const written = await generateSchemas({
        spec: $.path("openapi.yaml"),
        destination: $.path("out"),
      });

      expect(written).toEqual([]);
      await expect($.read("out/types/index.ts")).rejects.toThrow();
    });
  });

  it("writes each version's schemas into its own directory", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("v1.yaml", versionedSpec("owner"));
      await $.add("v2.yaml", versionedSpec("keeper"));

      const first = await generateSchemas({
        spec: $.path("v1.yaml"),
        destination: $.path("out"),
        version: "v1",
      });
      const second = await generateSchemas({
        spec: $.path("v2.yaml"),
        destination: $.path("out"),
        version: "v2",
      });

      expect([...first].sort()).toEqual(["v1/Owner.ts", "v1/Pet.ts"]);
      expect([...second].sort()).toEqual(["v2/Owner.ts", "v2/Pet.ts"]);

      const v1 = await $.read("out/v1/Pet.ts");
      const v2 = await $.read("out/v2/Pet.ts");

      expect(v1).toContain("owner");
      expect(v1).not.toContain("keeper");
      expect(v2).toContain("keeper");
      expect(v1).toContain('from "./Owner.js"');
      expect(v1).not.toContain("../");
      expect(v2).not.toContain("../");
      expect(
        diagnostics([
          $.path("out/v1/Pet.ts"),
          $.path("out/v1/Owner.ts"),
          $.path("out/v2/Pet.ts"),
          $.path("out/v2/Owner.ts"),
        ]),
      ).toEqual([]);
    });
  });

  it("rejects Swagger 2.0 documents instead of silently writing nothing", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add(
        "swagger.yaml",
        [
          "swagger: '2.0'",
          "info: { title: Legacy, version: '1' }",
          "paths: {}",
          "definitions:",
          "  Pet: { type: object, properties: { id: { type: string } } }",
        ].join("\n"),
      );

      await expect(
        generateSchemas({
          spec: $.path("swagger.yaml"),
          destination: $.path("out"),
        }),
      ).rejects.toThrow(/Swagger 2\.0/u);
    });
  });

  it("fails naming the schema when it depends on a non-schema component", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add(
        "openapi.yaml",
        [
          "openapi: 3.0.3",
          "info: { title: Bad, version: 1.0.0 }",
          "paths: {}",
          "components:",
          "  parameters:",
          "    Limit: { name: limit, in: query, schema: { type: integer } }",
          "  schemas:",
          "    Bad:",
          "      type: object",
          "      properties:",
          "        limit: { $ref: '#/components/parameters/Limit' }",
        ].join("\n"),
      );

      await expect(
        generateSchemas({
          spec: $.path("openapi.yaml"),
          destination: $.path("out"),
        }),
      ).rejects.toThrow(/schema "Bad".*not a schema/u);
      await expect($.read("out/Bad.ts")).rejects.toThrow();
    });
  });
});
