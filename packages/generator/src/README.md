# Shared TypeScript generation

`generateSchemas()` writes canonical schema modules to a caller-selected
directory. Options for enums, interfaces, nullable types, and validation JSDoc
are passed to the loaded specification so that named and nested declarations use
the same settings.

The library's `typescript` entry point provides building blocks for assembling
generated contracts.

- `Specification` and `Requirement` provide JSON Pointer lookup over an OpenAPI
  document bundled by `@counterfact/openapi`.
- `pathOperations()` retains the logical endpoint and inherited parameters when
  traversing referenced path items and additional operations.
- `SchemaTypeCoder` renders OpenAPI schemas. `prepareCanonicalSchemas()` settles
  names and paths before consumers render operation-specific types.
- `ScriptRegistry` tracks TypeScript modules and allocates export names in
  case-coalesced files. `Script` assembles imports, exports, and statements.
- `writeGeneratedFiles()` writes selected owned files to the caller's output
  directory.

The [simulator's generation code](../../counterfact/src/generation/README.md)
owns its route scaffolding, helper types, and authored-file preservation.
