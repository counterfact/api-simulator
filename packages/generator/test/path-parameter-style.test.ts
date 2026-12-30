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

// /owners/{ownerId} reuses the inline response schema of /pets/{petId}, so its
// types import a module named after a JSON pointer into #/paths.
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
        "out/routes/pets/_petId_.ts",
        "out/routes/pets/_petId_/toys/_toyId_.ts",
        "out/types/paths/pets/mine.types.ts",
        "out/types/paths/pets/_petId_.types.ts",
        "out/types/paths/pets/_petId_/toys/_toyId_.types.ts",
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

      expect(await $.read("out/routes/pets/_petId_/toys/_toyId_.ts")).toContain(
        'Routes["/pets"]["/{petId}"]["/toys"]["/{toyId}"]',
      );

      const index = await $.read("out/types/index.ts");
      expect(index).toContain('from "./paths/pets/_petId_.types.js"');
      expect(index).toContain('"/{petId}"');
      expect(index).not.toContain('_petId_"');
    });
  });

  it("resolves contexts and middleware below parameter directories", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SPEC);
      await $.add("out/routes/pets/_petId_/_.context.ts", PET_CONTEXT);

      await generate($);
      await new ScenarioFileGenerator(
        $.path("out"),
        $.path("out"),
        "underscore",
      ).generate();

      expect(await $.read("out/types/paths/pets/_petId_.types.ts")).toContain(
        'from "../../../routes/pets/_petId_/_.context.ts"',
      );
      expect(await $.read("out/types/_.context.ts")).toContain(
        "loadContext(path: `/pets/${string}`): PetsPetIdContext;",
      );

      const helpers = await $.read("out/types/helpers.ts");
      expect(helpers).toContain('"/pets/{petId}": Middleware');
      expect(helpers).toContain('"/pets/{petId}/toys": Middleware');
      expect(helpers).not.toContain('"/pets/_petId_');

      expect(
        diagnostics([
          $.path("out/routes/pets/mine.ts"),
          $.path("out/routes/pets/_petId_.ts"),
          $.path("out/routes/pets/_petId_/toys/_toyId_.ts"),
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

      await expect($.read("out/routes/pets/_petId_.ts")).resolves.toBeDefined();
      await expect(
        $.read("out/routes/pets/_petId_/toys/_toyId_.ts"),
      ).resolves.toBeDefined();
      await expect(
        $.read("out/types/paths/pets/_petId_.types.ts"),
      ).resolves.toBeDefined();
      await expect($.read("out/routes/pets/stale.ts")).rejects.toThrow();
    });
  });

  it("keeps braces out of files named after references into #/paths", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", INLINE_PATH_SCHEMA_SPEC);

      await generate($);

      const escaped = INLINE_SCHEMA_MODULE.replace("{petId}", "~2petId~3");
      // The project's types and the Fetch client's own copy of them.
      for (const directory of ["out/types", "out/client/types"]) {
        await expect(
          $.read(`${directory}/${escaped}.ts`),
        ).resolves.toBeDefined();
        await expect(
          $.read(`${directory}/${INLINE_SCHEMA_MODULE}.ts`),
        ).rejects.toThrow();
      }

      expect(await $.read("out/client/index.ts")).toContain(`/${escaped}.js"`);
      expect(diagnostics([$.path("out/routes/owners/_ownerId_.ts")])).toEqual(
        [],
      );
    });
  });

  it("rejects OpenAPI paths it cannot read back from file names", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add(
        "openapi.yaml",
        `${SPEC.replace("/pets/mine:", "/_internal_:")}`,
      );

      await expect(generate($)).rejects.toThrow(
        /OpenAPI path "\/_internal_".*reserves for path parameters/u,
      );
      await expect($.read("out/routes/_internal_.ts")).rejects.toThrow();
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
