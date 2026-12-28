import { usingTemporaryFiles } from "using-temporary-files";
import ts from "typescript";

import { CodeGenerator } from "../src/code-generator.js";
import { ScenarioFileGenerator } from "../src/scenario-file-generator.js";

const SPEC = [
  "openapi: 3.0.3",
  "info: { title: Pets, version: 1.0.0 }",
  "paths:",
  "  /pets/mine:",
  "    get:",
  "      responses:",
  "        '200': { description: ok }",
  "  /pets/{petId}:",
  "    get:",
  "      parameters:",
  "        - { name: petId, in: path, required: true, schema: { type: string } }",
  "      responses:",
  "        '200':",
  "          description: ok",
  "          content:",
  "            application/json:",
  "              schema: { $ref: '#/components/schemas/Pet' }",
  "  /pets/{petId}/toys/{toyId}:",
  "    get:",
  "      parameters:",
  "        - { name: petId, in: path, required: true, schema: { type: string } }",
  "        - { name: toyId, in: path, required: true, schema: { type: string } }",
  "      responses:",
  "        '200': { description: ok }",
  "components:",
  "  schemas:",
  "    Pet:",
  "      type: object",
  "      required: [name]",
  "      properties:",
  "        name: { type: string }",
].join("\n");

const PET_CONTEXT = 'export class Context { readonly kind = "pet"; }\n';

function diagnostics(files: string[]): string[] {
  const program = ts.createProgram(files, {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    allowImportingTsExtensions: true,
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

async function generate(
  $: { path: (path: string) => string },
  options: { prune?: boolean } = {},
): Promise<void> {
  await new CodeGenerator($.path("openapi.yaml"), $.path("out"), {
    pathParameterStyle: "underscore",
    routes: true,
    types: true,
    ...options,
  }).generate();
}

describe("the underscore path parameter style", () => {
  it("writes route and path type files without braces in their names", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);

      await generate($);

      for (const path of [
        "out/routes/pets/mine.ts",
        "out/routes/pets/__petId.ts",
        "out/routes/pets/__petId/toys/__toyId.ts",
        "out/types/paths/pets/mine.types.ts",
        "out/types/paths/pets/__petId.types.ts",
        "out/types/paths/pets/__petId/toys/__toyId.types.ts",
      ]) {
        await expect($.read(path)).resolves.toBeDefined();
      }

      await expect($.read("out/routes/pets/{petId}.ts")).rejects.toThrow();
      await expect(
        $.read("out/types/paths/pets/{petId}.types.ts"),
      ).rejects.toThrow();
    });
  });

  it("keeps brace-style logical route paths in the generated code", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);

      await generate($);

      expect(await $.read("out/routes/pets/__petId/toys/__toyId.ts")).toContain(
        'Routes["/pets"]["/{petId}"]["/toys"]["/{toyId}"]',
      );

      const index = await $.read("out/types/index.ts");
      expect(index).toContain('from "./paths/pets/__petId.types.js"');
      expect(index).toContain('"/{petId}"');
      expect(index).not.toContain('__petId"');
    });
  });

  it("resolves contexts and middleware below parameter directories", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);
      await $.add("out/routes/pets/__petId/_.context.ts", PET_CONTEXT);

      await generate($);
      await new ScenarioFileGenerator(
        $.path("out"),
        $.path("out"),
        "underscore",
      ).generate();

      expect(await $.read("out/types/paths/pets/__petId.types.ts")).toContain(
        'from "../../../routes/pets/__petId/_.context.ts"',
      );
      expect(await $.read("out/types/_.context.ts")).toContain(
        "loadContext(path: `/pets/${string}`): PetsPetIdContext;",
      );

      const helpers = await $.read("out/types/helpers.ts");
      expect(helpers).toContain('"/pets/{petId}": Middleware');
      expect(helpers).toContain('"/pets/{petId}/toys": Middleware');
      expect(helpers).not.toContain('"/pets/__petId');

      expect(
        diagnostics([
          $.path("out/routes/pets/mine.ts"),
          $.path("out/routes/pets/__petId.ts"),
          $.path("out/routes/pets/__petId/toys/__toyId.ts"),
          $.path("out/types/_.context.ts"),
          $.path("out/types/helpers.ts"),
        ]),
      ).toEqual([]);
    });
  });

  it("does not prune route files spelled with the configured style", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);
      await generate($);
      await $.add("out/routes/pets/stale.ts", "export const GET = () => {};\n");

      await generate($, { prune: true });

      await expect($.read("out/routes/pets/__petId.ts")).resolves.toBeDefined();
      await expect(
        $.read("out/routes/pets/__petId/toys/__toyId.ts"),
      ).resolves.toBeDefined();
      await expect(
        $.read("out/types/paths/pets/__petId.types.ts"),
      ).resolves.toBeDefined();
      await expect($.read("out/routes/pets/stale.ts")).rejects.toThrow();
    });
  });

  it("rejects OpenAPI paths it cannot read back from file names", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add(
        "openapi.yaml",
        `${SPEC.replace("/pets/mine:", "/__internal:")}`,
      );

      await expect(generate($)).rejects.toThrow(
        /OpenAPI path "\/__internal".*reserves for path parameters/u,
      );
      await expect($.read("out/routes/__internal.ts")).rejects.toThrow();
    });
  });
});

describe("the default braces path parameter style", () => {
  it("keeps writing brace-named files", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);

      await new CodeGenerator($.path("openapi.yaml"), $.path("out"), {
        routes: true,
        types: true,
      }).generate();

      await expect($.read("out/routes/pets/{petId}.ts")).resolves.toBeDefined();
      await expect(
        $.read("out/types/paths/pets/{petId}/toys/{toyId}.types.ts"),
      ).resolves.toBeDefined();
    });
  });
});
