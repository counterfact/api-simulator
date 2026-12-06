# `@counterfact/generator`

Generate canonical TypeScript schema modules from an OpenAPI document.

```sh
npx @counterfact/generator openapi.yaml ./schemas
```

Installing the package provides the `counterfact-schemas` command. From a
checkout, run `yarn install --immutable` and `yarn build`, then
`node packages/generator/bin/counterfact-schemas.js openapi.yaml ./schemas`.

Pass `--overlay <source>` once for each overlay. Use `--enum-style`,
`--prefer-interfaces`, `--ignore-nullable`, and `--validation-jsdoc` to control
schema declarations. Use `counterfact-schemas --help` for command usage.

To generate schema modules from a script, use `generateSchemas()`.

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
