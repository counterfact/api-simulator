# Standalone HTTP client generation plugin

This package generates the class-based HTTP client layout from a loaded
Counterfact specification. The output contains `http-client.ts`, independently
importable classes in `clients/`, and canonical schema declarations in `types/`.
Each class accepts an HTTP provider. The aggregate `Api` class passes one
provider to all of its clients.

## Generate from the CLI

Install the Counterfact CLI and the adapter from the same experimental build.
Set the plugin in the project’s `counterfact.yaml`.

```yaml
spec: ./openapi.yaml
destination: ./generated
plugins:
  - module: "@counterfact/swagger-typescript-api-adapter"
    options:
      moduleNameFirstTag: true
      moduleClassSuffix: Client
```

```sh
counterfact --config counterfact.yaml --generate-plugins
```

This configuration replaces `--generate-http-client-only` for class client
generation. To generate both a simulator and a class client, run the simulator
generation action and then the plugin action with separate destinations. The
[migration guide](https://github.com/counterfact/api-simulator/blob/experiment/generator-plugins/packages/counterfact/docs/features/generated-client.md#migrate-from-the-published-client-generators)
covers the published runtime adapter, named SDK, and older output layouts.

## Generate programmatically

The generation API is experimental. Pass loaded specifications and an output
directory for each one.

```ts
import { Specification } from "@counterfact/generator/experimental";
import generate from "@counterfact/swagger-typescript-api-adapter";

const specification = await Specification.fromFile("./openapi.yaml");
await generate([{ specification, destination: "./generated", version: "" }], {
  moduleNameFirstTag: true,
  moduleClassSuffix: "Client",
});
```

Set `apiClassName` for a different aggregate class name,
`moduleNameIndex` to choose a path segment for grouping, or
`unwrapResponseData` to return the response body directly. Each specification
needs its own destination and uses an empty version string.

The generated source uses web platform APIs and can run independently of the
generator. Import `HttpClient` from the generated transport module to configure
the base URL, credentials, and Fetch implementation.
