---
name: counterfact-generator-internals
description: >
  Modify TypeScript generator internals, OpenAPI parsing/schema handling, and
  generated file writing behavior without regressing regeneration guarantees.
applyTo:
  - "packages/generator/src/**/*.ts"
  - "packages/fluent-client-generator/src/**/*.ts"
  - "packages/sta-client-generator/src/**/*.ts"
  - "packages/counterfact/src/generation/**/*.ts"
  - "packages/openapi/src/**/*.ts"
  - "packages/openapi/test/**/*.test.ts"
  - "packages/runtime/src/server/openapi-document.ts"
  - "packages/runtime/src/server/load-openapi-document.ts"
  - "packages/generator/test/**/*.test.ts"
  - "packages/fluent-client-generator/test/**/*.test.ts"
  - "packages/sta-client-generator/test/**/*.test.ts"
  - "packages/counterfact/test/generation/**/*.test.ts"
---

# Counterfact Generator Internals Skill

## When to use this skill

Use this skill when changing OpenAPI loading/bundling, schema-to-type generation, operation/type coders, repository/script writing, or generated versions typing.

## Files to inspect first

- `packages/generator/src/README.md`
- `packages/counterfact/src/generation/code-generator.ts`
- `packages/generator/src/specification.ts`
- `packages/generator/src/requirement.ts`
- `packages/counterfact/src/generation/repository.ts`
- `packages/generator/src/schema-type-coder.ts`
- `packages/openapi/src/load-openapi-document.ts` and `packages/openapi/src/openapi-source.ts` for loading, overlays, and source classification

## Existing conventions to follow

- Keep TypeScript module registration and case-aware naming in `ScriptRegistry`. Applications choose how to write those modules. The mock `Repository` owns route grouping and updates to authored files.
- Prune obsolete files only when the application can identify their ownership. For editable simulator routes, record the digest when creating a stub and preserve the file if its bytes change or the record is missing. Compare physical paths and keep cleanup out of linked directories.
- Generate the default Context class with `[key: string]: any` and an instruction to remove it for strict typing. Preserve existing authored context files, including classes where that signature was removed. Compiler-check both the flexible default and the strict opt-in.
- Preserve regeneration contract: existing route files are not overwritten; generated types are overwritten.
- Support OpenAPI features through typed coders and requirement traversal rather than ad-hoc string logic.
- Carry declaration options on the loaded specification so recursive coders use the same settings in each generation mode. Compare canonical schema paths and file bytes under equivalent settings.
- Settle canonical schema modules before rendering operation types that import them. Use the allocated export names and physical paths from that set. The class client inlines operation-only schema references. The fluent client uses the same registry for canonical declarations and any additional modules needed by operation-only references.
- Keep fluent client contracts and operation metadata in one typed route definition. Annotate it as `FetchRouteDefinition<Operations>` so mounted clients can infer the original operation contracts.
- Keep generated output deterministic and formatted via existing script/repository pipeline.
- Coalesce case-variant logical type paths into one physical Script and allocate distinct exports in that module. Import and prune using the canonical module path. Test case collisions on a case-sensitive filesystem as well as checking case-insensitive file identity. Middleware helper types for existing handwritten directory variants use a separate migration-safe mapping.
- Apply filename escaping to generated relative paths within the selected destination. Use the same physical paths for case adoption, writes, and returned paths.
- Omit unavailable operation argument properties while assembling their AST, including per-version arguments. Keep pruning at the argument boundary: nested schema properties and generic response-builder methods have separate contracts.
- Type coders return `TypeNode`s and runtime coders return `Expression`s from `write()`. Compose nodes with TypeScript factories and the AST helpers; do not print and reparse fragments or interpolate TypeScript source text.
- Let the simulator assemble version declarations and resolve context module paths from the authored route layout. Pass those declarations and final import specifiers to `Script` before printing.
- Use the same AST helpers for versions, scenarios, middleware, and starter files. For route regeneration, inspect user-authored ASTs and insert printed generated declarations at source offsets; do not reprint the existing route or match handlers with regular expressions.
- Compiler-check both outcomes of generated type predicates, including early returns, nested checks, and union-valued arguments. Versioned handler variants need compatible guard signatures so false branches can exclude matching variants; dynamic thresholds must not claim a single boundary that would make reachable branches disappear.
- Spec watcher updates for a shared API group must regenerate every contributing spec in declaration order with a fresh shared Repository. Serialize group updates; reusing the previous Repository retains removed operations, while regenerating only the changed spec drops sibling versions. Test a real spec save followed by compilation of both version branches.
- Distinguish source-specific coder IDs from logical export identity: the same route and HTTP method across versioned source files must share handler/type names, while every version still registers its argument type. Test distinct input files through one shared Repository.
- When supplying an in-memory TypeScript compiler host for route analysis or migration, normalize source filenames to forward slashes before creating the source file, registering program roots, and comparing `getSourceFile` requests. TypeScript normalizes Windows paths internally; native backslash comparisons can silently leave the program empty and symbol-based edits unapplied.
- When traversing referenced Path Items or OpenAPI 3.2 `additionalOperations`, resolve the definition for traversal but retain the logical route path and path-item parent on operation requirements. Public route maps and operation contracts must identify the endpoint, not the referenced component or `additionalOperations` container.
- Keep coders, route keys, context keys and middleware keys on brace-style logical paths. Apply `pathParameterStyle` only where a path becomes a file name (the shared `ScriptRegistry.get`/`outputPath`, simulator `recordRouteFile` and `nearestContextFile`) and convert file names read from disk back with `filePathToRoutePath` (scenario/helper type generation, `ModuleLoader`). Test the underscore style end to end: compile the output, prune, and route a request through a parameter directory with a context.
- Build route-tree exports and handler annotations from the same path-segment logic. Keep leading slashes and literal parameter names, preserve root/trailing empty segments, and test parent operations alongside child branches in both declaration orders.
- When generated handler annotations use indexed access types, preserve the complete annotation during regeneration and rename only its imported root when resolving a local binding collision. Compile both newly generated and incrementally updated routes.
- When generated handlers use a local type alias, resolve its underlying central import before inserting new handlers. Reuse matching aliases and imported names, allocate collision-free local names, and preserve existing declarations verbatim.
- During route regeneration, distinguish runtime exports and value-binding collisions from type names. Type aliases, interfaces, and type-only re-exports do not supply handlers; reserve all local names when allocating new type-import aliases. Resolve re-export symbols without executing user code.
- Publish watcher-generated helper modules with an atomic same-directory replacement, and skip unchanged content. Serialized writers alone do not prevent compiler readers from observing a truncated module; watcher tests must await the relevant context and middleware outputs before compiling consumers.
- Keep the public generated index stable across independent OpenAPI and context-watch generation. Put watcher-owned helper exports in a separate generated module, serialize helper writes per API group, and preserve existing group-level store typing when OpenAPI regeneration initializes helpers.
- Resolve both `types/paths/` and `types/<version>/paths/` context references against the authored `routes/` tree. Generated `types/_.context.ts` exports helper interfaces, not the context class.
- Keep context import aliases unique and valid even when path names sanitize to the same identifier or start with a digit. Build parameterized path types with template literal nodes.
- Keep TypeScript's compiler API dependency explicit and pinned in `@counterfact/generator`; a sibling package's dependency does not satisfy the packed generator.
- Package verbatim templates with the application that emits them. The class client generator resolves its shipped `templates/http-client.ts` relative to its own module. Run `yarn test:package-closures` to check its installed CLI generates a client that compiles under `strict`.
- Use the AST helpers for literal names, comments, and grouping. Preserve compact type-literal printing so Prettier does not introduce avoidable snapshot churn.
- Validate generated syntax and assignment behavior for escaping and union/intersection precedence; snapshots alone do not establish type correctness.
- When extending generated-output fixtures on an older PR branch, validate with current main integrated: CI tests the merge result, and newer handler type names or response APIs can invalidate newly added snapshots and compiler consumers.
- Preserve composition siblings and containing `required` constraints without mutating referenced models. Compiler-check referenced unions as well as inline properties, and keep required constraints limited to object branches.
- Emit a separate discriminator union arm for each mapping value, including multiple values that select the same model; grouping those values in one property union can prevent TypeScript from narrowing the remaining branches.
- Finish builds and packed-consumer checks before running unit tests that import workspace packages; those checks replace shared `dist` files while rebuilding.
- Build generator watch sets through `@counterfact/openapi` source classification: watch every unique local contributing input (base document plus overlays), exclude remote inputs and `_`, and regenerate from the complete ordered input set after any change. Do not infer URL-ness from a string prefix.

## Common mistakes to avoid

- Overwriting user-edited route files in `Repository.writeFiles`.
- Implementing new OpenAPI behavior in only one coder path (missing runtime/type parity).
- Skipping fixture/snapshot updates for changed generated output.
- Breaking group/versioned output conventions (`types/versions.ts` per group).

## How to validate the change

- Run: `yarn lint`, `yarn build`, `yarn test`.
- After required workspace dependency builds finish, run focused generator tests before the full suite (affected library coder tests in `packages/generator/test/` and simulator integration and snapshot tests in `packages/counterfact/test/generation/`).
- Run `yarn test:package-closures` for byte-identical canonical schema files across installed applications, strict consumer compilation, and detached STA SDK execution.
- If behavior changes for generated artifacts, verify snapshots and relevant docs (`packages/counterfact/docs/features/generated-code.md`, `packages/counterfact/docs/faq.md`).

- External shared-type imports need collision-free aliases against reserved names, exports, and other imports. Binary multipart models must preserve the non-binary arms of type unions.
- Resolve operation context imports from the logical endpoint, not the generated filename. The root endpoint uses index.types.ts but must not inherit a real /index child context.

- Generate Fetch client types and runtime metadata from the same operation traversal. Generate fluent clients through their own application, keep client contracts out of the copied simulator types, and preserve client files when regenerating simulator artifacts. Compile a generated consumer that explicitly checks when required inputs enable `send()`.

- Compile Fetch response validators during generation. Translate Ajv's standalone helper references to static ESM imports and exercise the generated client with string-to-code compilation disabled.

- Preserve absent, empty, and anonymous OpenAPI security declarations when generating client metadata. Verify operation overrides, alternative requirements, and provider scopes through the generated client.

- Choose public validator export names that cannot collide with Ajv’s generated local bindings. Parse the validators generated from a full spec, since small fixtures may never reach a colliding name.

- Keep exact OpenAPI routes separate from their case-folded output identities and first-spelling filenames. Assemble all versions in a group before selecting function or case-keyed map exports. Prune against physical output paths, and reject ambiguous authored file migrations before writing or pruning handlers.

- Keep Swagger 2.0 differences at the client generator boundary. Read legacy parameter, form, response, and security definitions into the same operation metadata used by OpenAPI 3.x. Compiler-check and exercise the generated client from a bundled legacy spec, including legacy array separators and response schema references.
