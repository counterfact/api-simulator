# Public packages

Counterfact provides three applications that work with the same OpenAPI
contracts. Install the application for your task and use its CLI or programmatic
entry point.

| Application                            | Executable                | Programmatic entry point                                                                           |
| -------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------- |
| `@counterfact/api-simulator`           | `counterfact`             | `counterfact()` configures an API simulator, its watchers, and the optional REPL.                  |
| `@counterfact/fluent-client-generator` | `fluent-client-generator` | `generateFluentClient()` writes a fluent Fetch client. `watchFluentClient()` watches local inputs. |
| `@counterfact/sta-client-generator`    | `sta-client-generator`    | `generateStaClient()` writes a self-contained, class-based SDK.                                    |

```sh
npx @counterfact/api-simulator openapi.yaml ./mock
npx @counterfact/fluent-client-generator openapi.yaml ./client
npx @counterfact/sta-client-generator openapi.yaml ./sdk
```

For schema modules alone, run `npx @counterfact/generator openapi.yaml ./schemas`
or use the installed `counterfact-schemas` executable. An embedded caller can
import `generateSchemas()` from `@counterfact/generator`.

Before the scoped applications reach npm, build the checkout using
the [Getting Started instructions](../getting-started.md). From the repository
root, run `node packages/counterfact/bin/counterfact.js`,
`node packages/fluent-client-generator/bin/fluent-client-generator.js`,
`node packages/sta-client-generator/bin/sta-client-generator.js`, or
`node packages/generator/bin/counterfact-schemas.js` with the same arguments.

## Shared libraries

| Package / entry point                                                 | Scope                                                                                                  |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `@counterfact/openapi`                                                | OpenAPI loading, bundling, reference resolution, and overlays.                                         |
| `@counterfact/generator` and `@counterfact/generator/typescript`      | Canonical schema generation and shared TypeScript assembly.                                            |
| `@counterfact/client` and `@counterfact/client/fetch`                 | Raw HTTP client, OpenAPI route catalog, immutable request builder, and generated Fetch client runtime. |
| `@counterfact/runtime`                                                | Registries, dispatch contracts, validation, and module loading.                                        |
| `@counterfact/runtime/koa`                                            | Koa HTTP adapter.                                                                                      |
| `@counterfact/runtime/msw`                                            | MSW adapter interfaces.                                                                                |
| `@counterfact/repl`                                                   | Embeddable REPL infrastructure.                                                                        |
| `@counterfact/types` and `@counterfact/types/streaming-content-types` | Shared contracts and runtime constants identifying streaming media types.                              |

## Architecture overview

Each application owns its configuration, generated layout, and execution flow.
Applications call shared libraries through ordinary TypeScript imports; their
dependency graphs contain only libraries. Equivalent schema settings produce
matching canonical declarations even when operations use different transport
types, such as multipart files.

The simulator orchestrates generation and file watching, uses
`@counterfact/runtime` for HTTP handling, and uses `@counterfact/repl` for
terminal interaction. Simulator projects import contract-specific types and
helpers from their generated `types/index.js`. Local copies in
`counterfact-types/` supply the shared type contracts.

The fluent client generator writes operation contracts and response validators
for `@counterfact/client`. The STA-compatible generator writes its own transport
in `http-client.ts`. Install `@counterfact/client` in the project consuming a
generated fluent client. A generated STA SDK runs on web platform APIs and can
be used on its own.

## Package-level examples

See the [simulator quick start](../getting-started.md), the
[client generation and migration guide](../features/generated-client.md), and the
[package README files](https://github.com/counterfact/api-simulator/tree/main/packages)
for examples of the declared exports.

The MSW entry point provides adapter contracts for Node-oriented runtime use.
The standard simulator workflow runs an HTTP server.
