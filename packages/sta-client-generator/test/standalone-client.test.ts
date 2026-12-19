import { describe, expect, it } from "@jest/globals";
import { symlink } from "fs-extra";
import ts from "typescript";
import { usingTemporaryFiles } from "using-temporary-files";

import {
  generateSchemas,
  type SchemaTypeOptions,
} from "@counterfact/generator";
import { Specification } from "@counterfact/generator/typescript";

import {
  generateStaClient,
  type GenerateStaClientOptions,
  type StaClientOptions,
} from "../src/index.js";
import { generateClient } from "../src/client-generator.js";
import { resolveOptions } from "../src/options.js";

type Files = Parameters<Parameters<typeof usingTemporaryFiles>[0]>[0];

const SPEC = {
  openapi: "3.1.0",
  info: { title: "Accounts", version: "1" },
  paths: {
    "/accounts": {
      get: {
        operationId: "listAccounts",
        parameters: [
          { in: "query", name: "page", schema: { type: "integer" } },
          {
            in: "query",
            name: "status",
            required: true,
            schema: { $ref: "#/components/schemas/Status" },
          },
        ],
        responses: {
          200: {
            description: "OK",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/Account" },
                },
              },
            },
          },
        },
      },
      post: {
        operationId: "createAccount",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/new-account" },
            },
          },
        },
        responses: {
          201: {
            description: "Created",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Account" },
              },
            },
          },
          default: {
            description: "Error",
            content: {
              "application/problem+json": {
                schema: { $ref: "#/components/schemas/Problem" },
              },
            },
          },
        },
      },
    },
    "/accounts/{account-id}": {
      parameters: [
        {
          in: "path",
          name: "account-id",
          required: true,
          schema: { type: "integer" },
        },
      ],
      delete: {
        operationId: "closeAccount",
        responses: { 204: { description: "Closed" } },
      },
    },
  },
  components: {
    schemas: {
      Status: {
        type: "string",
        enum: ["open", "closed"],
        "x-enum-varnames": ["Open", "Closed"],
      },
      Account: {
        type: "object",
        required: ["id", "status", "owner"],
        properties: {
          id: { type: "integer" },
          status: { $ref: "#/components/schemas/Status" },
          owner: { $ref: "#/components/schemas/Owner" },
        },
      },
      Owner: {
        type: "object",
        required: ["name"],
        properties: { name: { type: "string" } },
      },
      "new-account": {
        type: "object",
        required: ["owner"],
        properties: { owner: { $ref: "#/components/schemas/Owner" } },
      },
      Problem: {
        type: "object",
        required: ["detail"],
        properties: { detail: { type: "string" } },
      },
      // Not referenced by any operation, but still part of the contract.
      Unused: { type: "boolean" },
      // Shares its file name with the HTTP provider, in another directory.
      "http-client": { type: "string" },
    },
  },
};

async function generate(
  $: Files,
  spec: object = SPEC,
  options: { httpClient?: unknown; typeOptions?: SchemaTypeOptions } = {
    httpClient: { moduleClassSuffix: "Client" },
    typeOptions: { enumStyle: "enum" },
  },
): Promise<string[]> {
  await $.add("spec.json", JSON.stringify(spec));
  return generateStaClient({
    ...(options.httpClient as StaClientOptions),
    spec: $.path("spec.json"),
    destination: $.path("api"),
    typeOptions: options.typeOptions,
  });
}

/** Strictly compiles `files` with the DOM library, as a browser app would. */
function diagnostics(...files: string[]): string[] {
  const program = ts.createProgram(files, {
    strict: true,
    noEmit: true,
    types: [],
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    verbatimModuleSyntax: true,
  });
  return ts
    .getPreEmitDiagnostics(program)
    .map(
      (diagnostic) =>
        `${diagnostic.file?.fileName ?? ""}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")}`,
    );
}

describe("standalone API client", () => {
  it("writes the client into the destination, with the schema types in types/", async () => {
    await usingTemporaryFiles(async ($) => {
      const written = await generate($);

      expect(written.sort()).toEqual([
        "clients/AccountsClient.ts",
        "clients/index.ts",
        "http-client.ts",
        "types/Account.ts",
        "types/Owner.ts",
        "types/Problem.ts",
        "types/Status.ts",
        "types/Unused.ts",
        "types/http-client.ts",
        "types/new-account.ts",
      ]);

      await expect($.read("api/http-client/index.ts")).rejects.toThrow();
      await expect($.read("api/types/index.ts")).rejects.toThrow();
      await expect($.read("api/routes/_.context.ts")).rejects.toThrow();
      await expect($.read("api/.cache/openapi.yaml")).rejects.toThrow();

      const account = await $.read("api/types/Account.ts");
      expect(account).toContain('import type { Owner } from "./Owner.js";');
      expect(account).toContain("export type Account = {");
      expect(await $.read("api/types/Status.ts")).toContain(
        "export enum Status {",
      );

      const module = await $.read("api/clients/AccountsClient.ts");
      expect(module).toContain(
        'import { HttpClient } from "../http-client.js";',
      );
      expect(module).toContain(
        'import type { Account } from "../types/Account.js";',
      );
      expect(module).toContain(
        'import type { new_account } from "../types/new-account.js";',
      );
      expect(module).toContain(
        "createAccount = (data: new_account, params: RequestParams = {}) =>",
      );
      expect(module).toContain("this.http.request<Account, Problem>({");

      const index = await $.read("api/clients/index.ts");
      expect(index).toContain('export * from "../http-client.js";');
      expect(index).not.toContain("data-contracts");
    });
  });

  it("writes the same types as schema-only generation", async () => {
    await usingTemporaryFiles(async ($) => {
      const written = await generate($);
      const schemaPaths = await generateSchemas({
        spec: $.path("spec.json"),
        destination: $.path("schemas"),
        typeOptions: { enumStyle: "enum" },
      });

      const types = written.filter((path) => path.startsWith("types/"));
      expect(types.map((path) => path.slice("types/".length)).sort()).toEqual(
        schemaPaths.sort(),
      );
      for (const path of types) {
        expect(await $.read(`api/${path}`)).toBe(
          await $.read(`schemas/${path.slice("types/".length)}`),
        );
      }
    });
  });

  it("type checks request arguments and response data against the OpenAPI document", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate($);
      await $.add(
        "consumer.ts",
        `
        import { Api } from "./api/clients/index.js";
        import type { Account } from "./api/types/Account.js";
        import type { Problem } from "./api/types/Problem.js";
        import { Status } from "./api/types/Status.js";
        import type { Unused } from "./api/types/Unused.js";

        export async function consume(api: Api): Promise<void> {
          const accounts: Account[] = (
            await api.accountsClient.listAccounts({ status: Status.Open })
          ).data;
          const created = await api.accountsClient.createAccount({
            owner: { name: "Ada" },
          });
          const account: Account = created.data;
          const problem: Problem = created.error;
          const closed: void = (await api.accountsClient.closeAccount(7)).data;
          const unused: Unused = true;

          // @ts-expect-error path parameters are typed from the document
          await api.accountsClient.closeAccount("seven");
          // @ts-expect-error required query parameters are enforced
          await api.accountsClient.listAccounts({ page: 1 });
          // @ts-expect-error request bodies are typed from the document
          await api.accountsClient.createAccount({ owner: {} });

          void [accounts, account, problem, closed, unused];
        }
        `,
      );

      expect(diagnostics($.path("consumer.ts"))).toEqual([]);
    });
  });

  it("reads Swagger 2.0 body, path and query parameters and definitions", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate(
        $,
        {
          swagger: "2.0",
          info: { title: "Pets", version: "1" },
          paths: {
            "/pets/{petId}": {
              put: {
                operationId: "updatePet",
                parameters: [
                  { in: "path", name: "petId", required: true, type: "string" },
                  { in: "query", name: "notify", type: "boolean" },
                  {
                    in: "body",
                    name: "pet",
                    required: true,
                    schema: { $ref: "#/definitions/Pet" },
                  },
                ],
                responses: {
                  200: {
                    description: "OK",
                    schema: { $ref: "#/definitions/Pet" },
                  },
                },
              },
            },
          },
          definitions: {
            Pet: {
              type: "object",
              required: ["name"],
              properties: { name: { type: "string" } },
            },
          },
        },
        {},
      );

      expect(await $.read("api/types/Pet.ts")).toContain(
        "export type Pet = { name: string };",
      );
      expect(await $.read("api/clients/Pets.ts")).toContain(
        "updatePet = (\n    petId: string,\n    data: Pet,\n    query?: { notify?: boolean },",
      );
      await $.add(
        "consumer.ts",
        `
        import { Api } from "./api/clients/index.js";
        import type { Pet } from "./api/types/Pet.js";

        export async function consume(api: Api): Promise<Pet> {
          return (await api.pets.updatePet("1", { name: "Rex" })).data;
        }
        `,
      );
      expect(diagnostics($.path("consumer.ts"))).toEqual([]);
    });
  });

  it("removes stale client files, including an earlier client's types, and keeps the rest", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate($);
      const header = [
        "// This code was automatically generated by Counterfact.",
        "// Do not edit this file. It is replaced whenever the client is regenerated.",
        "// For more information, see https://counterfact.dev",
        "export {};\n",
      ].join("\n");
      const unknown = header.split("\n")[0]! + "\nexport {};\n";
      await $.add("api/clients/Old.ts", header);
      await $.add("api/types/AccountDto.ts", header);
      await $.add("api/types/Unverified.ts", unknown);
      await $.add("api/clients/Mine.ts", "export {};\n");
      await $.add("api/types/Mine.ts", "export {};\n");

      const renamed = {
        ...SPEC,
        paths: {
          "/renamed": {
            get: { responses: { 200: { description: "OK" } } },
          },
        },
      };
      await generate($, renamed);
      await generate($, renamed);

      await expect($.read("api/clients/AccountsClient.ts")).rejects.toThrow();
      await expect($.read("api/clients/Old.ts")).rejects.toThrow();
      await expect($.read("api/types/AccountDto.ts")).rejects.toThrow();
      await expect($.read("api/clients/index.ts")).resolves.toContain(
        "RenamedClient",
      );
      await expect($.read("api/types/Unverified.ts")).resolves.toBe(unknown);
      expect(await $.read("api/clients/Mine.ts")).toBe("export {};\n");
      expect(await $.read("api/types/Mine.ts")).toBe("export {};\n");
    });
  });

  it.each(["types", "Clients"])(
    "rejects a linked %s output directory before writing or pruning",
    async (directory) => {
      await usingTemporaryFiles(async ($) => {
        const existing = "export type Kept = true;\n";
        await $.add("elsewhere/Account.ts", existing);
        await $.addDirectory("api");
        // eslint-disable-next-line security/detect-non-literal-fs-filename -- Both link paths belong to the isolated test fixture.
        await symlink(
          $.path("elsewhere"),
          $.path(`api/${directory}`),
          "junction",
        );

        await expect(generate($)).rejects.toThrow(
          "must be a regular directory",
        );
        await expect($.read("elsewhere/Account.ts")).resolves.toBe(existing);
        await expect($.read("api/http-client.ts")).rejects.toThrow();
      });
    },
  );

  it("rejects type name affixes, since the types keep their schema names", async () => {
    await usingTemporaryFiles(async ($) => {
      await expect(
        generate($, SPEC, { httpClient: { typeSuffix: "Dto" } }),
      ).rejects.toThrow("typePrefix and typeSuffix do not apply");
      await expect(
        generate($, SPEC, { httpClient: { typePrefix: "I" } }),
      ).rejects.toThrow("typePrefix and typeSuffix do not apply");
    });
  });

  it("applies the schema type options to the types", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate($, SPEC, {
        typeOptions: {
          enumStyle: "const",
          ignoreNullable: true,
          preferInterfaces: true,
          validationJsDoc: true,
        },
      });

      expect(await $.read("api/types/Status.ts")).toContain(
        'export const Status = {\n  Open: "open",\n  Closed: "closed",\n} as const;',
      );
      expect(await $.read("api/types/Account.ts")).toContain(
        "export interface Account {",
      );

      await $.add(
        "consumer.ts",
        `
        import type { Account } from "./api/types/Account.js";
        import { Status } from "./api/types/Status.js";

        export const account: Account = {
          id: 1,
          status: Status.Closed,
          owner: { name: "Ada" },
        };
        `,
      );
      expect(diagnostics($.path("consumer.ts"))).toEqual([]);
    });
  });

  it("honors the client options", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate($, SPEC, {
        httpClient: {
          apiClassName: "AccountsApi",
          unwrapResponseData: true,
        },
      });

      expect(await $.read("api/clients/index.ts")).toContain(
        "export class AccountsApi {",
      );
      await $.add(
        "consumer.ts",
        `
        import { AccountsApi } from "./api/clients/index.js";
        import type { Account } from "./api/types/Account.js";

        export async function consume(api: AccountsApi): Promise<Account> {
          return api.accounts.createAccount({ owner: { name: "Ada" } });
        }
        `,
      );
      expect(diagnostics($.path("consumer.ts"))).toEqual([]);
    });
  });

  it("serializes form bodies and inlines operation-only nested references", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate(
        $,
        {
          openapi: "3.1.0",
          info: { title: "Files", version: "1" },
          paths: {
            "/files": {
              post: {
                operationId: "upload",
                requestBody: {
                  content: {
                    "multipart/form-data": {
                      schema: {
                        type: "object",
                        properties: { name: { type: "string" } },
                      },
                    },
                  },
                },
                responses: {
                  200: {
                    description: "OK",
                    content: {
                      "application/json": {
                        schema: {
                          $ref: "#/components/schemas/Folder/properties/file",
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          components: {
            schemas: {
              Folder: {
                type: "object",
                properties: {
                  file: {
                    type: "object",
                    required: ["size"],
                    properties: { size: { type: "integer" } },
                  },
                },
              },
            },
          },
        },
        {},
      );

      const module = await $.read("api/clients/Files.ts");
      expect(module).toContain(
        'import { ContentType } from "../http-client.js";',
      );
      expect(module).toContain("type: ContentType.FormData,");
      expect(module).toContain(
        'import type { MultipartBody } from "../http-client.js";',
      );
      expect(module).toContain("data?: MultipartBody<{ name?: string }>");
      expect(module).toContain("this.http.request<{ size: number }, unknown>");
      await expect(
        $.read("api/types/Folder/properties/file.ts"),
      ).rejects.toThrow();

      await $.add(
        "consumer.ts",
        `
        import { Api } from "./api/clients/index.js";

        export async function consume(api: Api): Promise<number> {
          const file: { size: number } = (await api.files.upload({ name: "a.txt" })).data;
          return file.size;
        }
        `,
      );
      expect(diagnostics($.path("consumer.ts"))).toEqual([]);
    });
  });

  it("aliases schema types that collide with module classes", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate(
        $,
        {
          openapi: "3.1.0",
          info: { title: "Users", version: "1" },
          paths: {
            "/users": {
              get: {
                operationId: "listUsers",
                responses: {
                  200: {
                    description: "OK",
                    content: {
                      "application/json": {
                        schema: { $ref: "#/components/schemas/Users" },
                      },
                    },
                  },
                },
              },
            },
          },
          components: {
            schemas: { Users: { type: "array", items: { type: "string" } } },
          },
        },
        {},
      );

      expect(await $.read("api/types/Users.ts")).toContain(
        "export type Users = Array<string>;",
      );
      const module = await $.read("api/clients/Users.ts");
      expect(module).toContain(
        'import type { Users as Users2 } from "../types/Users.js";',
      );
      expect(module).toContain("this.http.request<Users2, unknown>({");
      expect(diagnostics($.path("api/clients/index.ts"))).toEqual([]);
    });
  });

  it("writes no types when the document has no schemas", async () => {
    await usingTemporaryFiles(async ($) => {
      const written = await generate(
        $,
        {
          openapi: "3.1.0",
          info: { title: "Health", version: "1" },
          paths: {
            "/health": {
              get: {
                operationId: "health",
                responses: {
                  200: {
                    description: "OK",
                    content: {
                      "text/plain": { schema: { type: "string" } },
                    },
                  },
                },
              },
            },
          },
        },
        {},
      );

      expect(written.sort()).toEqual([
        "clients/Health.ts",
        "clients/index.ts",
        "http-client.ts",
      ]);
      expect(diagnostics($.path("api/clients/index.ts"))).toEqual([]);
    });
  });

  it("names a shared error schema once in an operation's error type", async () => {
    const error = {
      description: "Error",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/Problem" },
        },
      },
    };

    await usingTemporaryFiles(async ($) => {
      await generate(
        $,
        {
          openapi: "3.1.0",
          info: { title: "Login", version: "1" },
          paths: {
            "/login": {
              post: {
                operationId: "login",
                responses: {
                  204: { description: "OK" },
                  400: error,
                  401: error,
                  500: error,
                },
              },
            },
          },
          components: {
            schemas: {
              Problem: {
                type: "object",
                properties: { message: { type: "string" } },
              },
            },
          },
        },
        {},
      );

      const module = await $.read("api/clients/Login.ts");

      expect(module).toContain("this.http.request<void, Problem>(");
      expect(module).not.toContain("Problem | Problem");
      expect(diagnostics($.path("api/clients/index.ts"))).toEqual([]);
    });
  });

  it("rejects versioned APIs", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("spec.json", JSON.stringify(SPEC));
      const first = { source: $.path("spec.json"), group: "first" };
      const second = {
        source: $.path("spec.json"),
        group: "preview",
        version: "v1",
      };
      await expect(
        generateStaClient({
          spec: [first, second],
          destination: $.path("api"),
        }),
      ).rejects.toThrow("does not support versioned APIs");
      await expect($.read("api/first/http-client.ts")).rejects.toThrow();
    });
  });

  it("lets generated multipart methods upload Blobs and Files, including through references", async () => {
    await usingTemporaryFiles(async ($) => {
      await generate(
        $,
        {
          openapi: "3.1.0",
          info: { title: "T", version: "1" },
          paths: {
            "/avatars": {
              post: {
                operationId: "upload",
                requestBody: {
                  required: true,
                  content: {
                    "multipart/form-data": {
                      schema: { $ref: "#/components/schemas/Avatar" },
                    },
                  },
                },
                responses: { 204: { description: "OK" } },
              },
            },
          },
          components: {
            schemas: {
              Avatar: {
                type: "object",
                required: ["image"],
                properties: {
                  image: { type: "string", format: "binary" },
                  extras: {
                    type: "array",
                    items: { type: "string", format: "binary" },
                  },
                  caption: { type: "string" },
                },
              },
            },
          },
        },
        {},
      );
      await $.add(
        "consumer.ts",
        `
        import { Api } from "./api/clients/index.js";
        import type { Avatar } from "./api/types/Avatar.js";

        export async function consume(): Promise<void> {
          const api = new Api();
          await api.avatars.upload({
            image: new File(["png"], "me.png", { type: "image/png" }),
            extras: [new Blob(["a"]), new Uint8Array([1])],
            caption: "me",
          });
          // The JSON representation of the contract is unchanged.
          const json: Avatar = { image: "aGk=" };
          void json;
          // @ts-expect-error other fields keep their schema types
          await api.avatars.upload({ image: new Blob([]), caption: 1 });
        }
        `,
      );

      expect(diagnostics($.path("consumer.ts"))).toEqual([]);
    });
  });
});

it("keeps the settled schema paths and symbols when rendering aliased operation types", async () => {
  await usingTemporaryFiles(async ($) => {
    const references = [
      "#/components/schemas/Some-Data",
      "#/components/schemas/some-data",
      "#/components/schemas/Some_Data",
      "#/components/schemas/Alias",
      "#/components/schemas/Outer/properties/active",
      "#/components/schemas/Outer/properties/id",
    ];
    const spec = {
      openapi: "3.1.0",
      info: { title: "Colliding names", version: "1" },
      components: {
        schemas: {
          "Some-Data": { type: "string" },
          "some-data": { type: "boolean" },
          Some_Data: {
            type: "object",
            required: ["active"],
            properties: {
              active: { $ref: "#/components/schemas/Outer/properties/active" },
            },
          },
          Alias: { $ref: "#/components/schemas/Some_Data" },
          Outer: {
            type: "object",
            properties: {
              id: { type: "integer" },
              active: { type: "boolean" },
            },
          },
          Unused: { type: "null" },
        },
      },
      paths: Object.fromEntries(
        references.map(($ref, index) => [
          `/models/${index}`,
          {
            get: {
              operationId: `read${index}`,
              responses: {
                200: {
                  description: "OK",
                  content: { "application/json": { schema: { $ref } } },
                },
              },
            },
          },
        ]),
      ),
    };
    await $.add("spec.json", JSON.stringify(spec));
    // Bundling follows aliases; overlays can also introduce them afterwards.
    await $.add(
      "overlay.json",
      JSON.stringify({
        overlay: "1.0.0",
        actions: [
          {
            target:
              "$.paths['/models/3'].get.responses['200'].content['application/json'].schema",
            update: { $ref: "#/components/schemas/Alias" },
          },
        ],
      }),
    );
    const overlays = [$.path("overlay.json")];
    const specification = await Specification.fromFile(
      $.path("spec.json"),
      overlays,
    );
    const typeOptions = { preferInterfaces: true };
    specification.typeOptions = typeOptions;
    const written = await generateClient(
      specification,
      $.path("api"),
      resolveOptions(undefined),
    );
    const expected = await generateSchemas({
      spec: $.path("spec.json"),
      destination: $.path("schemas"),
      typeOptions,
      overlays,
    });
    const actual = written
      .filter((path) => path.startsWith("types/"))
      .map((path) => path.slice("types/".length));
    expect(actual.sort()).toEqual(expected.sort());
    expect(actual).toContain("Outer/properties/active.ts");
    expect(actual).not.toContain("Outer/properties/id.ts");
    expect(actual).toContain("Unused.ts");
    for (const path of expected) {
      expect(await $.read(`api/types/${path}`)).toBe(
        await $.read(`schemas/${path}`),
      );
    }

    const module = await $.read("api/clients/Models.ts");
    expect(module).toContain('from "../types/Alias.js"');
    expect(module).toContain('from "../types/Some-Data.js"');
    expect(module).toContain('from "../types/Some_Data.js"');
    expect(module).toContain('from "../types/Outer/properties/active.js"');
    expect(module).toContain("this.http.request<number, unknown>");
    expect(diagnostics($.path("api/clients/index.ts"))).toEqual([]);
  });
});

it("rejects an API input that is not an options object", async () => {
  await expect(
    generateStaClient([] as unknown as GenerateStaClientOptions),
  ).rejects.toThrow("must be an object");
});

it.each([
  ["reserved API class", { apiClassName: "HttpClient" }, "reserved by"],
  [
    "invalid API class",
    { apiClassName: "bad-name" },
    "not a valid TypeScript class name",
  ],
  ["invalid module suffix", { moduleClassSuffix: "-bad" }, "moduleClassSuffix"],
  ["invalid module index", { moduleNameIndex: -1 }, "moduleNameIndex"],
  [
    "invalid boolean options",
    { unwrapResponseData: "true" },
    "must be booleans",
  ],
])(
  "rejects %s before writing any files",
  async (_description, options, message) => {
    await usingTemporaryFiles(async ($) => {
      await $.add("spec.json", JSON.stringify(SPEC));
      const input = {
        ...options,
        spec: $.path("spec.json"),
        destination: $.path("api"),
      } as StaClientOptions & { spec: string; destination: string };
      await expect(generateStaClient(input)).rejects.toThrow(message);
      await expect($.read("api/http-client.ts")).rejects.toThrow();
    });
  },
);

it.each([
  [["store", "Store"], "must be distinct"],
  [["store", "Store/v2"], "cannot be nested"],
  [["store", ""], "non-empty group"],
  [["store", "../escape"], "portable relative directory"],
  [["store", "C:/escape"], "portable relative directory"],
  [["store", "nul"], "portable relative directory"],
])("preflights groups %j before writing", async (groups, message) => {
  await usingTemporaryFiles(async ($) => {
    await $.add("spec.json", JSON.stringify(SPEC));
    const spec = groups.map((group) => ({
      source: $.path("spec.json"),
      group,
    }));
    await expect(
      generateStaClient({ spec, destination: $.path("api") }),
    ).rejects.toThrow(message);
    await expect($.read("api/store/http-client.ts")).rejects.toThrow();
  });
});
