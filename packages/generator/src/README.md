# Shared TypeScript generation

The package root provides `generateSchemas({ spec, destination })` for canonical
schema output and exports the shared schema presentation options. See the
[package README](../README.md) for installation and a custom generator example.

## TypeScript entry point

Use these exports through `@counterfact/generator/typescript` when building a
generator that needs to write its own files or render its own operation types.

| Area | Exports | Purpose |
| ---- | ------- | ------- |
| OpenAPI traversal | `Specification`, `Requirement`, `RequirementData`, `pathOperations`, `operationParameters` | Load and navigate a bundled document with JSON Pointers. Operation traversal retains the logical endpoint for referenced path items and additional methods, and parameter lookup honors inheritance and overrides. |
| Canonical schemas | `prepareCanonicalSchemas`, `CanonicalSchemas`, `registerCanonicalSchemas` | Settle names, exports, and imports before rendering operation types. Prepare standalone modules and inline reference bindings, or register schemas into a registry shared with an application's own modules. |
| Coders | `SchemaTypeCoder`, `Coder`, `TypeCoder`, `componentReferences`, `namedSchemaCoders` | Render a requirement as a TypeScript AST node and register references with the target module. Custom generators can specialize schema rendering, for example to map multipart values to their transport types. Component references preserve the named export identity of aliases. |
| Module assembly | `Script`, `ScriptRegistry`, `createTypeScriptModule`, `TypeScriptModule` | Collect imports and declarations and allocate collision-safe names. Use `createTypeScriptModule` for a single module with external imports, or use the registry to resolve references across modules and coalesce case-variant paths. Await `registry.finished()` before rendering interdependent scripts. |
| Output paths | `writeGeneratedFiles`, `resolveDestinationPath`, `CaseLayout`, `adoptSpellings` | Validate destination-relative paths, settle case variants, and emit selected files. Use the path helpers separately when an application handles authored files or uses a different write lifecycle. |
| AST construction | `exportedConst`, `functionType`, `importDeclaration`, `literalType`, `neverType`, `objectExpression`, `parameter`, `stringType`, `typeAlias`, `typeLiteral`, `typeProperty`, `typeReference`, `unionType`, `unknownType`, `valueExpression` | Build nodes with the generator's conventions for literal values, imports, compact object declarations, and type composition. Use these alongside TypeScript's `factory`. |
| Comments, formatting and names | `withComment`, `withJsDoc`, `buildJsDoc`, `printNode`, `printStatements`, `formatStatements`, `sanitizeIdentifier`, `isReservedWord` | Preserve OpenAPI descriptions and validation annotations, render valid identifiers, and print or format generated TypeScript. |

The caller selects the output files and owns their regeneration policy.
`writeGeneratedFiles()` replaces the paths it receives and returns them
relative to the destination with forward slashes. Only pass paths the
generator owns. Load, plan, and render a complete set before using output
helpers that depend on the final module spelling. Each application chooses its
own layout and controls when to generate or watch.

The [simulator's generation code](../../counterfact/src/generation/README.md)
owns its route scaffolding, helper types, and authored-file preservation.
