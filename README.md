<h1><img src="./site/public/counterfact.svg" alt="Counterfact" width="320" height="54"></h1>

## Build the frontend. Don’t wait for the backend.

Counterfact helps frontend developers build and test against OpenAPI contracts.
Run a stateful simulator, generate a fluent Fetch client, or generate a
self-contained, class-based SDK.
People and agents can build and test against an API contract instead of a live
API, simulating new functionality, error responses, and edge cases. Selectively
proxy requests to real services when they are useful.

### The backend isn’t ready

Frontend work shouldn’t have to wait for the backend. When an API is unavailable or a feature hasn’t been built yet, developers still need a way to build and test the clients that depend on it.

<a href="./site/public/diagrams/counterfact-waiting.png">
  <img src="./site/public/diagrams/counterfact-waiting.png" alt="Web and mobile clients send API requests to an unavailable backend and wait for responses." width="1000" height="342">
</a>

### Counterfact implements the contract

Give Counterfact an OpenAPI contract, and it provides a working API for your web and mobile clients. Develop against that contract, simulate new functionality, and test errors and edge cases without waiting for the live backend.

<a href="./site/public/diagrams/counterfact-simulation.png">
  <img src="./site/public/diagrams/counterfact-simulation.png" alt="Web and mobile clients build and test against Counterfact’s simulated responses. An OpenAPI contract specifies the interface; the backend remains unavailable." width="1000" height="390">
</a>

### Mix simulated and real responses

<a href="./site/public/diagrams/counterfact-proxy.png">
  <img src="./site/public/diagrams/counterfact-proxy.png" alt="Web and mobile clients use the same Counterfact interface. Counterfact simulates responses and proxies selected requests to available real services. The OpenAPI contract specifies the interface." width="1000" height="389">
</a>

The OpenAPI document describes the interface. Counterfact handles requests and
returns simulated responses or forwards selected requests to a real service.

## Choose a tool

| Package                                                                                | What it does                                                                                                       |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [`@counterfact/api-simulator`](./packages/counterfact/README.md)                       | Generates editable mock routes and types, watches local specs, and runs an API server and REPL.                    |
| [`@counterfact/fluent-client-generator`](./packages/fluent-client-generator/README.md) | Generates a typed fluent Fetch client backed by `@counterfact/client`.                                             |
| [`@counterfact/sta-client-generator`](./packages/sta-client-generator/README.md)       | Generates a self-contained, class-based SDK compatible with Swagger TypeScript API conventions.                    |
| [`@counterfact/generator`](./packages/generator/README.md)                             | Provides the shared TypeScript generation library and the `counterfact-schemas` executable for schema-only output. |

Each tool accepts the same OpenAPI document and can write to a separate
directory. Equivalent schema settings produce identical canonical types, while
the generated code can use different transports.

## Try the applications from this checkout

Use Node.js 22.22 or newer and Yarn 4 through Corepack. From the repository root,
build the applications and choose the commands you want to run.

```sh
yarn install --immutable
yarn build
node packages/counterfact/bin/counterfact.js test-fixtures/openapi/petstore.yaml ./mock
node packages/fluent-client-generator/bin/fluent-client-generator.js test-fixtures/openapi/petstore.yaml ./client
node packages/sta-client-generator/bin/sta-client-generator.js test-fixtures/openapi/petstore.yaml ./sdk
node packages/generator/bin/counterfact-schemas.js test-fixtures/openapi/petstore.yaml ./schemas
```

The simulator runs in the foreground at `http://localhost:3100`. Try
`http://localhost:3100/pet/1` or open
[Swagger UI](http://localhost:3100/counterfact/swagger/). Use another terminal
for any generators you also want to run.

The scoped application packages on this branch are unpublished. To try the
published simulator separately, run
`npx counterfact@4.2.0 https://petstore3.swagger.io/api/v3/openapi.json api` in a
new directory. See the [migration guide](./packages/counterfact/docs/features/generated-client.md#migrate-from-the-published-client-generators)
when updating a project that uses that release.

## Keep going

- [Documentation](https://counterfact.dev/docs/getting-started) · [user manual](./packages/counterfact/docs/manual.md) · [CLI and API reference](./packages/counterfact/docs/api.md)
- [Custom responses](./packages/counterfact/docs/features/routes.md) · [errors and edge cases](packages/counterfact/docs/manual/edge-cases.md) · [selective proxying](./packages/counterfact/docs/features/proxy.md)
- [Contributing](./CONTRIBUTING.md) · [issues](https://github.com/counterfact/api-simulator/issues) · [security](./SECURITY.md)
- [Website](https://counterfact.dev) · [published simulator](https://www.npmjs.com/package/counterfact/v/4.2.0) · [changelog](./packages/counterfact/CHANGELOG.md) · [architecture decisions](./docs/adr/)

The applications share the [OpenAPI](./packages/openapi/README.md),
[generator](./packages/generator/README.md), [types](./packages/types/README.md),
[client](./packages/client/README.md), [runtime](./packages/runtime/README.md),
and [REPL](./packages/repl/README.md) libraries in one Yarn workspace monorepo.
The [package guide](./packages/counterfact/docs/api/packages.md) describes their
entry points and generated output.

[MIT license](./License.md) · Copyright Patrick McElhaney.
