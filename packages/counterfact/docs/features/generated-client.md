# Generate an API client

Generate a fluent Fetch client or a self-contained, class-based SDK from
OpenAPI (formerly Swagger). Both generators share the canonical schema types
with the simulator. Each executable has its own output directory and config.

## Generate a client

Generate the client with its own executable. Supply an OpenAPI document and an
output directory.

```sh
npx @counterfact/fluent-client-generator openapi.yaml ./client
```

Pass `--watch` to rebuild when a local spec or overlay changes. Use `--config
client.yaml` to configure multiple API groups or versions. Before the package is
published, run `yarn install --immutable` and `yarn build` at the repository
root. From there, use the built executable.

```sh
node packages/fluent-client-generator/bin/fluent-client-generator.js openapi.yaml ./client
```

The output contains `index.ts`, `response-validators.ts`, and declarations for
every named schema, including schemas no operation uses. With matching
[schema presentation options](./generated-code.md#customize-schema-declarations),
canonical schema files use the same names and contents as standalone schema
generation. Put custom client code outside the generated output.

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

For a [multi-API project](../manual/multiple-apis.md), copy the simulator's
`spec` list into `client.yaml` and set `destination: ./client`. Run
`npx @counterfact/fluent-client-generator --config client.yaml`.

The entry point at `client/index.ts` exposes the configured groups. Include the
configured prefix in the route path, such as `/catalog/pets/{petId}`. When
multiple sources describe the same path and method, the first source in the
configuration wins.

For a [versioned group](./multiple-versions.md), `client/<group>/index.ts`
selects routes by their version prefixes. Use the `versions` option for typed
overrides such as credentials or a base URL for a particular version. The leaf
at `client/<group>/<version>/index.ts` exposes that version's paths relative to
the base URL you supply.

## Generate a standalone class client

Use the separate `@counterfact/sta-client-generator` application to generate a self-contained, class-based SDK. Supply the OpenAPI document and an output directory, with any grouping and naming options.

```sh
npx @counterfact/sta-client-generator openapi.yaml ./generated --module-class-suffix Client
```

The generator writes `http-client.ts`, `clients/index.ts`, one module file per class in `clients/`, and canonical schema declarations in `types/`. In the example, a `/users` path produces `UsersClient`. For an OpenAPI 3.x document, use the same schema presentation settings as `counterfact-schemas` to get identical canonical schema files. For Swagger 2.0, schemas come from `definitions`.

Before publication, use the built executable from the repository root after
running `yarn install --immutable` and `yarn build`.

```sh
node packages/sta-client-generator/bin/sta-client-generator.js openapi.yaml ./generated --module-class-suffix Client
```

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

To upgrade a simulator-only project from 4.2.0, keep using
`npx counterfact@latest` and `import { counterfact } from "counterfact"`.
If your project pins the simulator in `package.json`, update that dependency
when you are ready to upgrade. If your workflow also generates clients, move
that step to the corresponding generator.

#### CLI and configuration

- For `--generate-client` or `generateClient: true`, run
  `npx @counterfact/fluent-client-generator openapi.yaml ./client`. For a
  portfolio, move `spec`, `destination`, overlays, and schema settings into
  `client.yaml` and pass `--config client.yaml`.
- The simulator generates and watches mock artifacts and leaves previously
  generated client files in place. Use the fluent generator's `--watch` for
  client files. For one spec, choose the old `client/` directory to keep
  imports stable. For a portfolio, change imports from `<group>/client/` to
  `client/<group>/`, including imports for individual versions.
- For `--generate-http-client-only` or `generateHttpClientOnly: true`, run
  `npx @counterfact/sta-client-generator openapi.yaml ./sdk`. For
  `--generate-http-client` or `generateHttpClient: true`, run simulator
  generation separately. The SDK retains the 4.2 standalone layout with
  `http-client.ts`, `clients/`, and `types/`.
- If your project used the earlier `--generate-client-only` flag or
  `generateClientOnly` setting for a class client, use the STA command above.
- If you used experimental `--generate-plugins`, `generatePlugins`, or
  `plugins` for the class SDK, put that spec, destination, and SDK settings in
  `sdk.yaml` and run `npx @counterfact/sta-client-generator --config sdk.yaml`.
  The simulator reports retired client options before starting.
- Set `moduleNameIndex`, `moduleNameFirstTag`, `moduleClassSuffix`,
  `apiClassName`, and `unwrapResponseData` in the SDK config or pass the SDK
  flags. Use an import alias such as `import type { User as UserDto }` in place
  of `typePrefix` or `typeSuffix`.

#### Programmatic APIs and generated imports

- Replace `generateHttpClient()`, `CodeGenerator.generateHttpClientOnly()`,
  `GenerateOptions.httpClient`, or nested simulator
  `generate.httpClient`, `generate.moduleNameFirstTag`, and
  `generate.moduleNameIndex` with `generateStaClient({ spec, destination })`
  from `@counterfact/sta-client-generator`. Set class options through its
  `StaClientOptions` in place of `ClientGenerationOptions` and `isClassName`.
- For mock generation and orchestration, use the simulator's public
  `counterfact()` API. For schema-only work, use
  `generateSchemas({ spec, destination })` from `@counterfact/generator`
  or the `counterfact-schemas` command. For fluent generation, use
  `generateFluentClient()` or `watchFluentClient()` in the fluent package.
  The generator package root provides schema generation and options;
  `@counterfact/generator/typescript` provides shared TypeScript utilities.
- Retire imports from `@counterfact/generator/experimental`. Custom tools
  can use the ordinary shared exports from `@counterfact/generator/typescript`
  directly and own their execution and configuration.
- Replace `wrapSta(createSdk)` and the adapter's package-level exports with
  the emitted `Api`, `HttpClient`, and `HttpProvider`. Import `ContentType`,
  `RequestParams`, and related transport types from the emitted
  `http-client.ts`.
- Replace `createSdk()` and `.version("v2")` with `createClient()` and
  a full prefixed path such as `route("/v2/greeting").method("get")`.
  A group or version entry point can narrow the available routes.
  Use the generated fluent route builder in place of the named SDK exports
  `defineFetchSdk`, `createFetchSdk`, `versionedFetchClient`, `NamedOperation`,
  `NamedOperations`, and `FetchSdkDefinition` from `@counterfact/client/fetch`.
- For old `adapterBody` and transport-helper calls such as
  `appendMultipartField`, `isJsonMediaType`, `matchMediaType`, and
  `mediaTypeOf`, use the fluent builder or generated transport. The fluent
  builder's `body()` accepts `FormData` or typed multipart fields.
- Use the generated class's parameters and responses or infer operation types
  from a fluent route in place of `OperationBody`, `OperationData`,
  `OperationError`, `OperationHeaders`, `OperationPath`, `OperationQuery`,
  and `OperationResponses` from `@counterfact/types`. Import schemas directly
  from their generated modules in place of the `data-contracts.ts` barrel.

When migrating an existing project, generate into a fresh directory if you
want a clean comparison. The generators leave schema files from previous runs
in place. After updating your imports, remove obsolete generated files such as
the 4.1 standalone `http-client/` directory.

To keep the former CLI flags, runtime adapter, or named SDK while migrating,
pin the published `counterfact@4.2.0` toolchain. It uses
`@counterfact/generator@2.2.0`, `@counterfact/client@0.4.0`, and
`@counterfact/types@0.5.0`. The published
`@counterfact/swagger-typescript-api-adapter@0.1.0` package provides `wrapSta`
and expects the legacy generated `createSdk` contract. Keep that pairing while
using the adapter. Use the checkout commands above or the branch's local
tarballs to try the new applications.
