# Generated Fetch client

Counterfact generates a fluent Fetch client from OpenAPI (formerly Swagger). Use the typed route builder in Node.js or in a browser to send requests to a real API or its mock.

## Generate a client

Generate only the client by supplying the spec and an output directory.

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

Use the Counterfact CLI and `@counterfact/swagger-typescript-api-adapter` from the same experimental build. To try the plugin directly in the experiment worktree, run `yarn install --immutable` and `yarn build`, then use `yarn counterfact` for the commands in this section. Use [`--generate-plugins`](../api/cli.md#run-generation-plugins) with the adapter in your project’s config. Give the plugin its own destination if you also generate a simulator.

The adapter writes `http-client.ts`, `clients/index.ts`, one module file per class in `clients/`, and the canonical schema declarations in `types/`. Import an individual class from its module or import the aggregate `Api` class from `clients/index.js`. Configure one generated `HttpClient` and pass it to each class, or pass it to `Api` to share the transport across all classes. Use unversioned specs with this adapter. For OpenAPI 3.x, give the adapter and `--generate-schemas-only` the same schema presentation settings to get identical schema files. For Swagger 2.0, the adapter generates the types from `definitions`.

For a spec with a `/users` path, this config groups operations by the first path segment and generates a `UsersClient` class.

```yaml
spec: ./openapi.yaml
destination: ./generated
plugins:
  - module: "@counterfact/swagger-typescript-api-adapter"
    options:
      moduleClassSuffix: Client
```

```sh
counterfact --config counterfact.yaml --generate-plugins
```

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
| `--generate-http-client-only` or `generateHttpClientOnly: true`                                                                                               | Use the plugin config above with `--generate-plugins` or `generatePlugins: true`. The plugin retains the 4.2 standalone layout.                                                                                                                                                         |
| `--generate-http-client` or `generateHttpClient: true`                                                                                                        | Generate the simulator with `--generate`, then run the plugin with a separate destination for the class client. Import schemas from its `types/` directory and classes from `clients/`.                                                                                                 |
| `generateHttpClient()`, `CodeGenerator.generateHttpClientOnly()`, and `GenerateOptions.httpClient`                                                            | Load the spec with `Specification.fromFile()` from `@counterfact/generator/experimental` and call the adapter's default export with an array of `{ specification, destination, version: "" }` inputs and an options object.                                                             |
| Generator exports `ClientGenerationOptions` and `isClassName`                                                                                                 | Keep class naming and response settings in the adapter options, where the plugin validates class names.                                                                                                                                                                                 |
| `wrapSta(createSdk)` and the adapter's package-level transport exports                                                                                        | Construct the generated `Api` with a generated `HttpClient` or a provider implementing the generated `HttpProvider` interface. Import `ContentType`, `RequestParams`, and supporting transport types from the emitted `http-client.ts`.                                                 |
| Generated `createSdk()` and `.version("v2")`                                                                                                                  | Use `createClient()` and select the contract with the full prefixed path and method, such as `route("/v2/greeting").method("get")`. Import a group or version entry point to narrow the routes available to the client.                                                                 |
| `defineFetchSdk`, `createFetchSdk`, `versionedFetchClient`, `NamedOperation`, `NamedOperations`, and `FetchSdkDefinition` from `@counterfact/client/fetch`    | Regenerate callers around fluent routes and their request builders. For transport code that used `appendMultipartField`, `isJsonMediaType`, `matchMediaType`, or `mediaTypeOf`, let the request builder or generated transport handle multipart serialization and response media types. |
| `OperationBody`, `OperationData`, `OperationError`, `OperationHeaders`, `OperationPath`, `OperationQuery`, and `OperationResponses` from `@counterfact/types` | Use the generated class's parameter and response types or infer them from a fluent route. Import named schema declarations directly from the generated files.                                                                                                                           |

Move the old flags or top-level YAML keys for `moduleNameIndex`,
`moduleNameFirstTag`, `moduleClassSuffix`, `apiClassName`, and
`unwrapResponseData` under the adapter's `options` block. Keep the schema
presentation options at the top level. For projects that used `typePrefix` or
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
the experiment worktree for the plugin mode.
