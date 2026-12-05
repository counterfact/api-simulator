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

Install the Counterfact CLI and `@counterfact/swagger-typescript-api-adapter` from the same experimental build. Use [`--generate-plugins`](../api/cli.md#run-generation-plugins) with the adapter in your project’s config. This replaces the `--generate-http-client` and `--generate-http-client-only` actions in the experiment. Give the plugin its own destination if you also generate a simulator.

The adapter writes `http-client.ts`, `clients/index.ts`, one module file per class in `clients/`, and the canonical schema declarations in `types/`. Import an individual class from its module or import the aggregate `Api` class from `clients/index.js`. Configure one generated `HttpClient` and pass it to each class, or pass it to `Api` to share the transport across all classes. Use unversioned specs with this adapter. The schema declaration flags apply to both modes when you compare class client schemas with `--generate-schemas-only`.
