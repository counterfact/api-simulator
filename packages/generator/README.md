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

After removing or renaming schemas or versions, generate into a fresh
directory and compare with the previous output. The schema generator keeps
files outside the current output list when their ownership is unknown.

To generate schema modules from a script, use `generateSchemas()`.

```ts
import { generateSchemas } from "@counterfact/generator";

await generateSchemas({
  spec: "openapi.yaml",
  destination: "./schemas",
});
```

Set `overlays` to apply specification overlays and `typeOptions` to control
enum style, interfaces, nullable types, and validation JSDoc. Each call takes
one OpenAPI document path or URL as `spec`. Set `version` to write under a
version subdirectory, or put the group name in `destination` to choose a group
directory. The returned paths match the files on disk, use forward slashes,
and are relative to `destination`. A version such as `v:1` is written under
`v∶1` for filesystem compatibility.

The package root exports `generateSchemas`, `GenerateSchemasOptions`, and the
shared presentation types `SchemaTypeOptions` and `EnumStyle`. Use
`ENUM_STYLES` to enumerate allowed styles when accepting options from a CLI or
configuration file.

## Build a custom TypeScript generator

Use `@counterfact/generator/typescript` to combine canonical schema modules
with your own output. Load the document with `Specification.fromFile()` and
set its `typeOptions` before calling `prepareCanonicalSchemas()`. That helper
returns the schema filenames, lazy contents, and a renderer that resolves
schema references through the allocated import names. Use
`createTypeScriptModule()` to assemble a module from TypeScript AST statements
with collision-safe imports. Pass the finished files to
`writeGeneratedFiles()` with paths relative to your destination.

The [installed example](./examples/generate-schemas.mjs) uses both entry points
to generate canonical schemas and add a custom module. See the [TypeScript
building blocks](https://github.com/counterfact/api-simulator/blob/main/packages/generator/src/README.md)
for the lower-level entry point.

Use `--path-parameter-style underscore` (`pathParameterStyle: "underscore"` in library options) to select brace-free schema module filenames. The default is `braces`; OpenAPI route paths and TypeScript operation contracts retain their original spelling.
