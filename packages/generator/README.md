# `@counterfact/generator`

Generate canonical TypeScript schema modules from an OpenAPI document.

```ts
import { generateSchemas } from "@counterfact/generator";

await generateSchemas({
  source: "openapi.yaml",
  destination: "./schemas",
});
```

Set `overlays` to apply specification overlays and `typeOptions` to control
enum style, interfaces, nullable types, and validation JSDoc. Set `version` to
place the generated modules under a version subdirectory. The returned paths
are relative to the destination.

Use the [standalone schema example](./examples/generate-schemas.mjs) to see an
installed consumer. The `@counterfact/generator/typescript` entry point provides
shared TypeScript assembly and OpenAPI generation utilities.
