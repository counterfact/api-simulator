# Generated Fetch client

Counterfact generates a fluent Fetch client from OpenAPI (formerly Swagger). Use the typed route builder in Node.js or in a browser to send requests to a real API or its mock.

## Generate a client

Generate the client with its own executable. Supply an OpenAPI document and an
output directory.

```sh
npx @counterfact/fluent-client-generator openapi.yaml ./client
```

Pass `--watch` to rebuild when a local spec or overlay changes. Use `--config
client.yaml` to configure multiple API groups or versions. Before the package is
published, build the monorepo and run `node
packages/fluent-client-generator/bin/fluent-client-generator.js openapi.yaml
./client` from the checkout.

If you use the published simulator's generation workflow, supply the spec and
an output directory with its one-shot client flag.

```sh
npx counterfact@latest openapi.yaml ./client --generate-client
```

In this mode, the output contains `index.ts`, `response-validators.ts`, and the schema files referenced by the client. Set `generateClient: true` in `counterfact.yaml` for the same one-shot mode. Use the [schema presentation options](./generated-code.md#customize-schema-declarations) to control enum, interface, and nullable declarations.

When you generate types for a mock with `--generate` or `--generate-types`, the Fetch client goes into `client/` alongside the simulator's `types/` directory. With `--watch` or `--watch-types`, saving the spec updates the client and types together. Put custom client code in modules outside the generated output.

Install the Fetch runtime package in the project that consumes the generated code.

```sh
npm install @counterfact/client
```

## Call an operation

```ts
import { createClient } from "./client/index.js";

const route = createClient({ baseUrl: "https://api.example.com" });
const result = await route("/pets/{petId}")
  .method("get")
  .path({ petId: 42 })
  .send();
```

Use the exact path and parameter names from the spec. The builder checks required inputs before enabling `send()`. It serializes inputs according to the operation and exposes typed response statuses and bodies. Where the spec provides a supported response schema, generated validators check the result. Authentication providers belong in the `auth` option. Operations with streaming responses or multipart request bodies expose the corresponding builder methods.

## Use API groups and versions

With a [multi-API configuration](../manual/multiple-apis.md), the entry point at `client/index.ts` exposes the configured groups. Use the configured prefix in the route path, such as `/catalog/pets/{petId}`. When multiple sources describe the same path and method, the first source in the configuration wins.

For a [versioned group](./multiple-versions.md), `<group>/client/index.ts` selects routes by their version prefixes. Use the `versions` option on that entry point to provide typed overrides such as credentials or a base URL for a particular version. The leaf entry point at `<group>/client/<version>/index.ts` exposes that version's paths relative to the base URL you supply.

With `--generate-client`, the same entry points are written directly to the chosen output, so the scoped and versioned paths are `<group>/index.ts` and `<group>/<version>/index.ts`.

## Generate a standalone class client

Use the separate `@counterfact/sta-client-generator` application to generate a self-contained, class-based SDK. Supply the OpenAPI document and an output directory, with any grouping and naming options.

```sh
npx @counterfact/sta-client-generator openapi.yaml ./generated --module-class-suffix Client
```

The generator writes `http-client.ts`, `clients/index.ts`, one module file per class in `clients/`, and canonical schema declarations in `types/`. In the example, a `/users` path produces `UsersClient`. For an OpenAPI 3.x document, use the same schema presentation settings as `--generate-schemas-only` to get identical schema files. For Swagger 2.0, schemas come from `definitions`.

Use `--config sdk.yaml` to store the inputs and options. A config may specify several unversioned specs with distinct groups and writes the same layout under each group's subdirectory.

Use the emitted transport with an individual module or the aggregate class.

```ts
import { HttpClient } from "./generated/http-client.js";
import { Api } from "./generated/clients/index.js";
import { UsersClient } from "./generated/clients/UsersClient.js";

const transport = new HttpClient({ baseUrl: "https://api.example.com" });
const api = new Api(transport);
const users = new UsersClient(transport);
```

### Migrate from the published client generators

| Published interface                                                                                                                                           | Experiment migration                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--generate-http-client-only` or `generateHttpClientOnly: true`                                                                                               | Run `npx @counterfact/sta-client-generator openapi.yaml ./sdk`. It retains the 4.2 standalone layout.                                                                                                                                                                                   |
| `--generate-http-client` or `generateHttpClient: true`                                                                                                        | Generate the simulator with `--generate`. Run the STA-compatible generator separately, with its own destination, and import from its `types/` and `clients/` directories.                                                                                                               |
| Experimental `--generate-plugins`, `generatePlugins`, and `plugins`                                                                                           | Move the spec, destination, and SDK options into `sdk.yaml` and run `npx @counterfact/sta-client-generator --config sdk.yaml`.                                                                                                                                                          |
| `generateHttpClient()`, `CodeGenerator.generateHttpClientOnly()`, and `GenerateOptions.httpClient`                                                            | Import `generateStaClient` from `@counterfact/sta-client-generator` and pass `{ spec, destination }` with any SDK and schema options.                                                                                                                                                   |
| Generator exports `ClientGenerationOptions` and `isClassName`                                                                                                 | Set class naming and response options on the STA-compatible generator, which validates them. Its programmatic API accepts `StaClientOptions`.                                                                                                                                           |
| `wrapSta(createSdk)` and the adapter's package-level transport exports                                                                                        | Construct the generated `Api` with a generated `HttpClient` or a provider implementing the generated `HttpProvider` interface. Import `ContentType`, `RequestParams`, and supporting transport types from the emitted `http-client.ts`.                                                 |
| Generated `createSdk()` and `.version("v2")`                                                                                                                  | Use `createClient()` and select the contract with the full prefixed path and method, such as `route("/v2/greeting").method("get")`. Import a group or version entry point to narrow the routes available to the client.                                                                 |
| `defineFetchSdk`, `createFetchSdk`, `versionedFetchClient`, `NamedOperation`, `NamedOperations`, and `FetchSdkDefinition` from `@counterfact/client/fetch`    | Regenerate callers around fluent routes and their request builders. For transport code that used `appendMultipartField`, `isJsonMediaType`, `matchMediaType`, or `mediaTypeOf`, let the request builder or generated transport handle multipart serialization and response media types. |
| `OperationBody`, `OperationData`, `OperationError`, `OperationHeaders`, `OperationPath`, `OperationQuery`, and `OperationResponses` from `@counterfact/types` | Use the generated class's parameter and response types or infer them from a fluent route. Import named schema declarations directly from the generated files.                                                                                                                           |

Move the old flags or top-level YAML keys for `moduleNameIndex`,
`moduleNameFirstTag`, `moduleClassSuffix`, `apiClassName`, and
`unwrapResponseData` to the standalone generator's CLI or put them at the top
level of `sdk.yaml` alongside the schema presentation options. For projects that used `typePrefix` or
`typeSuffix`, apply any local alias at the import site, such as
`import type { User as UserDto } from "./generated/types/User.js"`.

Replace imports through a generated `data-contracts.ts` barrel with direct
schema imports. After updating your imports, remove obsolete generated files
from a previous layout, including the `http-client/` directory produced by
4.1 standalone generation. Use a fresh destination when comparing layouts or
when you want to remove schema files left behind after a spec change.

To keep the published CLI flags, runtime adapter, or named SDK while migrating,
pin the published Counterfact toolchain. Counterfact `4.2.0` uses
`@counterfact/generator@2.2.0`, `@counterfact/client@0.4.0`, and
`@counterfact/types@0.5.0`. Install `@counterfact/swagger-typescript-api-adapter@0.1.0`
from the registry for the published `wrapSta` adapter. Use tarballs built from
the experiment worktree to try the standalone generator before publication.
