# Standalone HTTP client generation plugin

This package generates the class-based HTTP client layout from a loaded
Counterfact specification. The output contains `http-client.ts`, independently
importable classes in `clients/`, and canonical schema declarations in `types/`.
Each class accepts an HTTP provider. The aggregate `Api` class passes one
provider to all of its clients.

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
