import { describe, expect, it } from "@jest/globals";
import ts from "typescript";
import { usingTemporaryFiles } from "using-temporary-files";

import { CodeGenerator } from "../../src/generation/code-generator.js";
import {
  generateSchemas,
  type SchemaTypeOptions,
} from "@counterfact/generator";
import { SPEC as SCHEMAS_SPEC } from "../../../generator/test/fixtures/schema-generation.js";

type Files = Parameters<Parameters<typeof usingTemporaryFiles>[0]>[0];

const SPEC = {
  openapi: "3.1.0",
  info: { title: "Payments", version: "1" },
  paths: {
    "/payments": {
      post: {
        operationId: "createPayment",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/Payment" },
            },
          },
        },
        responses: {
          200: {
            description: "OK",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Payment" },
              },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Method: {
        type: "integer",
        enum: [0, 1, 2],
        "x-enumNames": ["None", "OutOfBand", "Secure Token"],
      },
      Status: {
        type: "string",
        enum: ["active", "closed"],
        "x-enum-varnames": ["Active", "Closed"],
      },
      Plain: { type: "string", enum: ["a", "b"] },
      Payment: {
        type: "object",
        required: ["code", "method"],
        properties: {
          code: {
            type: "string",
            description: "The payment code.\nUse an uppercase code.",
            minLength: 1,
            maxLength: 8,
          },
          method: { $ref: "#/components/schemas/Method" },
          status: { $ref: "#/components/schemas/Status" },
          plain: { $ref: "#/components/schemas/Plain" },
          memo: { type: "string", nullable: true },
          note: { type: ["string", "null"] },
        },
      },
      AuditedPayment: {
        allOf: [
          { $ref: "#/components/schemas/Payment" },
          { type: "object", properties: { auditor: { type: "string" } } },
        ],
      },
    },
  },
};

async function generate($: Files, typeOptions?: SchemaTypeOptions) {
  await $.add("spec.json", JSON.stringify(SPEC));
  await new CodeGenerator($.path("spec.json"), $.path("api"), {
    types: true,
    typeOptions,
  }).generate();
}

function schema($: Files, name: string): Promise<string> {
  return $.read(`api/types/components/schemas/${name}.ts`);
}

/** Strictly compiles the modules that import generated schema types. */
function diagnostics(...files: string[]): string[] {
  const program = ts.createProgram(files, {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  });
  return ts
    .getPreEmitDiagnostics(program)
    .map(
      (diagnostic) =>
        `${diagnostic.file?.fileName ?? ""}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")}`,
    );
}

describe("schema type options", () => {
  it("keeps the standard declarations by default", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate($);

      expect(await schema($, "Method")).toContain(
        "export type Method = 0 | 1 | 2;",
      );
      const payment = await schema($, "Payment");
      expect(payment).toContain("export type Payment = {");
      expect(payment).toContain("memo?: string | null;");
      expect(payment).toContain("note?: string | null;");
      expect(payment).not.toContain("@minLength");
    });
  });

  it("declares named enums as TypeScript enums", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate($, { enumStyle: "enum" });

      expect(await schema($, "Method")).toContain(
        'export enum Method {\n  None = 0,\n  OutOfBand = 1,\n  "Secure Token" = 2,\n}',
      );
      expect(await schema($, "Status")).toContain(
        'export enum Status {\n  Active = "active",\n  Closed = "closed",\n}',
      );
      // Enums without member names remain unions.
      expect(await schema($, "Plain")).toContain(
        'export type Plain = "a" | "b";',
      );

      await $.add(
        "consumer.ts",
        `
        import { Method } from "./api/types/components/schemas/Method.js";
        import { Status } from "./api/types/components/schemas/Status.js";
        import type { Payment } from "./api/types/components/schemas/Payment.js";

        export const payment: Payment = {
          code: "A1",
          method: Method.OutOfBand,
          status: Status.Closed,
        };
        `,
      );
      expect(diagnostics($.path("consumer.ts"))).toEqual([]);
    });
  });

  it("declares named enums as const objects with a matching type", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate($, { enumStyle: "const" });

      expect(await schema($, "Status")).toContain(
        'export const Status = {\n  Active: "active",\n  Closed: "closed",\n} as const;\nexport type Status = (typeof Status)[keyof typeof Status];',
      );

      await $.add(
        "consumer.ts",
        `
        import { Status } from "./api/types/components/schemas/Status.js";
        import type { Payment } from "./api/types/components/schemas/Payment.js";

        export const payment: Payment = {
          code: "A1",
          method: 2,
          status: Status.Active,
        };
        `,
      );
      expect(diagnostics($.path("consumer.ts"))).toEqual([]);
    });
  });

  it("omits null, declares interfaces and documents constraints when asked", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate($, {
        ignoreNullable: true,
        preferInterfaces: true,
        validationJsDoc: true,
      });

      const payment = await schema($, "Payment");
      expect(payment).toContain("export interface Payment {");
      expect(payment).toContain(
        "  /**\n   * The payment code.\n   * Use an uppercase code.\n   * @minLength 1\n   * @maxLength 8\n   */\n  code: string;",
      );
      expect(payment).toContain("memo?: string;");
      expect(payment).toContain("note?: string;");
      // Compositions are not plain object types, so they stay type aliases.
      expect(await schema($, "AuditedPayment")).toContain(
        "export type AuditedPayment = Payment &",
      );
    });
  });

  it("writes identical canonical schemas for a version with equivalent options", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("spec.json", JSON.stringify(SPEC));
      const file = $.path("spec.json");
      const typeOptions = {
        enumStyle: "enum",
        ignoreNullable: true,
        preferInterfaces: true,
        validationJsDoc: true,
      } satisfies SchemaTypeOptions;
      await new CodeGenerator(
        file,
        $.path("api"),
        { types: true, typeOptions },
        "v2",
      ).generate();
      const written = await generateSchemas({
        source: file,
        destination: $.path("schemas"),
        typeOptions,
        version: "v2",
      });

      expect([...written].sort()).toEqual([
        "v2/AuditedPayment.ts",
        "v2/Method.ts",
        "v2/Payment.ts",
        "v2/Plain.ts",
        "v2/Status.ts",
      ]);
      const standalone = await Promise.all(
        written.map((path) => $.read(`schemas/${path}`)),
      );
      const mock = await Promise.all(
        written.map((path) =>
          $.read(`api/types/v2/components/schemas/${path.slice("v2/".length)}`),
        ),
      );
      expect(standalone).toEqual(mock);
    });
  });
  it("writes the same contents as generating types", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("openapi.yaml", SCHEMAS_SPEC);

      await new CodeGenerator($.path("openapi.yaml"), $.path("full"), {
        types: true,
      }).generate();
      await generateSchemas({
        source: $.path("openapi.yaml"),
        destination: $.path("out"),
      });

      for (const name of ["Pet", "Owner"]) {
        expect(await $.read(`out/${name}.ts`)).toBe(
          await $.read(`full/types/components/schemas/${name}.ts`),
        );
      }
    });
  });
});
