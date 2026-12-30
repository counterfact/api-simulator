# @counterfact/generator

## 2.3.0

### Minor Changes

- 8e37a34: Add a `pathParameterStyle` option (`--path-parameter-style underscore`) for repositories and tools that reject `{` and `}` in file names. With `underscore`, path parameters are spelled `_petId_` instead of `{petId}` in generated route, context and path type file names, and the server reads those names back as parameters. Route paths keep their braces everywhere else (`Routes["/pet"]["/{petId}"]`, `$.path`, `loadContext`, middleware keys). The default `braces` style is unchanged.

### Patch Changes

- Updated dependencies [8e37a34]
  - @counterfact/openapi@0.2.0

## 2.2.1

### Patch Changes

- f81090a: Generate the Fetch client for OpenAPI documents that put `nullable` beside `$ref`, `allOf`, or other schemas without a `type`. Generation previously failed with `"nullable" cannot be used without "type"`. As in the generated types, response validators now apply `nullable` only beside a `type`.

## 2.2.0

### Minor Changes

- 37a45dd: `--generate-http-client-only` now writes straight into the destination: `http-client.ts`, one class per module in `clients/` (with the `Api` class in `clients/index.ts`), and the schema types in `types/`. `types/` is written exactly as `--generate-schemas-only` writes it, so each type keeps its name from the OpenAPI document, and a package that publishes those types gets the same files either way. The `http-client/` directory and `data-contracts.ts` are no longer written; delete `http-client/` left by 4.1.0. Because the types keep their schema names, `--type-prefix` and `--type-suffix` are rejected with a standalone client. `--generate-http-client` is unchanged.

## 2.1.0

### Minor Changes

- 6accacc: Add `--generate-http-client`, which writes a strongly typed HTTP client to `http-client/` next to the generated types, separate from the Fetch client in `client/`. It has one class per module (grouped by path segment, or by first tag with `--module-name-first-tag`), a `data-contracts.ts` with a type for every schema, and an `index.ts` that combines the modules into an `Api` class. Request arguments and response data come from the generated `Routes` types.

  All transport configuration lives in an HTTP provider. The default `HttpClient` uses `fetch` and supports `baseUrl`, `baseApiParams`, `securityWorker`, and `customFetch`. Any object implementing `HttpProvider` can replace it. New options: `--module-name-index`, `--module-name-first-tag`, `--module-class-suffix`, `--type-prefix`, `--type-suffix`, `--api-class-name`, and `--unwrap-response-data`, also available as `counterfact.yaml` keys.

  `@counterfact/generator` exports `generateHttpClient()` and accepts an `httpClient` option in `CodeGenerator`. `@counterfact/types` exports the `Operation*` helper types the client uses.

- 6accacc: Add options that change how schema types are declared in `types/` and the generated client's data contracts: `--enum-style <union|enum|const>` declares enums that name their members with `x-enumNames` or `x-enum-varnames` as TypeScript enums or const objects, `--ignore-nullable` omits `| null`, `--prefer-interfaces` declares named object schemas as interfaces, and `--validation-jsdoc` documents constraints such as `minLength` and `pattern` in JSDoc. They are also available as `counterfact.yaml` keys and as the `typeOptions` option of `CodeGenerator`. The defaults keep the current output.
- 6accacc: Add `--generate-http-client-only` (`generateHttpClientOnly` in `counterfact.yaml`), which writes a standalone HTTP client to `http-client/` and its types to `types/`, and nothing else: no routes, scenarios, shared types, `counterfact-types/` or `.cache`. The client declares its own request and response types, and every schema gets its own file under `types/`, beside the client, re-exported by `http-client/data-contracts.ts`. The client naming options and schema type options apply. Programmatically, use `CodeGenerator#generateHttpClientOnly()` or the `standalone` client option.
- bf83959: Add a separate adapter package for swagger-typescript-api Fetch consumers.
  Apply `wrapSta(createSdk)` to a generated Counterfact SDK factory to obtain an
  STA-style `Api` constructor. The adapter accepts either a config object or a
  shared `HttpClient` and supports `unwrapResponseData` as an adapter option.

### Patch Changes

- Updated dependencies [6accacc]
  - @counterfact/types@0.5.0

## 2.0.0

### Major Changes

- 7cf6324: Coalesce case-variant generated paths using the spelling that sorts first, independent of declaration order, while preserving CamelCase and exact OpenAPI URLs. Only routes that share a file use case-keyed method exports and route metadata; other routes keep the ordinary layout, and generated types share the canonical module. Generation migrates supported authored handlers and middleware with a backup and rejects ambiguous migrations.

### Minor Changes

- 0bc24a0: Generate Fetch clients for Swagger 2.0 in normal and client-only generation.
  The fluent client and named SDK use Swagger response schemas for validation
  and support legacy array encodings, form fields, file bodies, and Basic
  authentication.
- 6ea99b0: OpenAPI 3.x type generation now includes a Fetch client under `client/`. Use
  `--generate-client` to generate only the client. Reuse route prefixes with
  `segment()` and send requests once all required inputs are present. Validated
  responses narrow by matched status. Responses outside the contract reject with
  an error. Response validators are compiled during generation.

  Generated clients apply OpenAPI security requirements and support per-request
  authentication, credentials, redirect handling, and cancellation.

  Completed fluent requests can call `stream()` to read declared byte responses
  as they arrive.

  Use `createSdk()` for named operations grouped by path segment or OpenAPI tag.
  The named SDK shares request handling and validated response types with the fluent client.

- de2bd09: Accept typed OpenAPI 3.x multipart objects in the fluent client and named SDK.
  File fields accept File, Blob, or Uint8Array.
- 31b46b0: Generate one Fetch client entry point per versioned API group. Fluent clients select the request and response types from the configured URL prefix in the route path, such as `route("/v2/greeting")`. Named SDKs select the contract with `version()`.

  Import the root fluent client to call every configured API from one route function. Import a specific group or version to include only its contracts in your application.

### Patch Changes

- Updated dependencies [0bc24a0]
- Updated dependencies [6ea99b0]
  - @counterfact/types@0.4.0

## 1.3.0

### Minor Changes

- 43770e6: Add `--generate-schemas-only`, which writes only the schema types directly into the destination directory (`<destination>/[<group>/][<version>/]<Name>.ts`) without routes, scenarios, helper types, a cache, or a server. It requires an explicit destination and rejects conflicting flags, Swagger 2.0 documents, and schemas that depend on non-schema components. Config-file action options are ignored with a notice.

  `CodeGenerator` gains `generateSchemas()` and `Repository` gains `writeSchemas()` for the same behavior.

## 1.2.1

### Patch Changes

- 2e52024: Include undefined in generated handler body types for optional OpenAPI 3 request bodies, including JSON, URL-encoded forms, and multipart forms. Preserve required and nullable body distinctions so strict TypeScript catches unguarded access to an absent body.
- ba0649f: Preserve all versions in shared handler types when a watched OpenAPI specification changes. Regenerate the complete API group in declaration order so version guards retain the older branch and removed operations leave the version map.
- 14b24e1: Emit operation argument types as plain object types, omitting unavailable request inputs during generation instead of wrapping them in `OmitValueWhenNever`. Apply the same pruning to versioned operation arguments.

## 1.2.0

### Minor Changes

- 354e288: Support OpenAPI 3 multipart/form-data request bodies in generated handler types
  and the built-in Koa server. Expose uploaded bytes and metadata through
  MultipartFile, decode declared fields and repeated arrays, validate required
  fields and uploads, and reject malformed or oversized multipart requests.

### Patch Changes

- 498c47d: Resolve generated handler context types from the endpoint directory before checking ancestors, matching runtime context resolution for collection endpoints in ordinary and versioned APIs.
- 9995fa2: Restore the string index signature in the generated default Context class so handlers can add shared state immediately. Remove the index signature to opt into strict typing; existing context files are preserved during regeneration.
- Updated dependencies [354e288]
  - @counterfact/types@0.3.0

## 1.1.0

### Minor Changes

- a724401: Generate a central `types/index.ts` exporting `Routes`, `Components`, and `Schemas` (an alias of `Components["schemas"]`). Include unused components, preserve lowercase OpenAPI categories, and use indexed `Routes` contracts in new route handlers while preserving existing route edits and deep imports.

  Deprecate deep imports of generated operation and component types. Use the central exports throughout the manual, API reference, homepage, walkthrough, and agent guidance.

  Expose `Context$`, `Scenario`, `Scenario$`, and directory-indexed `Middleware` through the central entry point. New context and scenario starters use central imports; context watching refreshes the helper module and middleware directory map. Dedicated helper imports remain compatible but deprecated.

  Fix versioned handler narrowing after `minVersion()` checks, including early returns, negated conditions, and explicit else branches. Literal checks narrow both request and response contracts; dynamic union thresholds use a boolean overload to avoid incorrectly excluding possible versions.

  Organize `Routes` as a tree of slash-prefixed path segments. Select `/hello/world` with `Routes["/hello"]["/world"]`; parent operations and child branches coexist, and generated handlers and documentation use the nested indexes.

  Write watched helper modules atomically and skip unchanged content so TypeScript readers do not observe empty modules during regeneration.

  Declare a local `Route` alias once per generated route file and annotate handlers with `Route["GET"]`, `Route["POST"]`, and other method keys. Regeneration reuses matching aliases and avoids existing local names while preserving user code.

### Patch Changes

- 40656be: Require Node 22.22 or later for Chokidar 6 compatibility.
- 93944c6: Updated dependency `chokidar` in `@counterfact/generator` to `6.0.0`.
  Updated dependency `chokidar` in `@counterfact/runtime` to `6.0.0`.
- Updated dependencies [1f340b6]
  - @counterfact/openapi@0.1.7

## 1.0.0

### Major Changes

- 442afd2: Generate operation and parameter types with stable HTTP method names such as
  `HTTP_GET` and `HTTP_GET_Query`, independent of OpenAPI operationId. On CLI
  startup, automatically migrate legacy operationId-based route imports and their
  references while preserving route logic, explicit aliases, comments, and strings.
  References outside route files must be updated manually.

### Minor Changes

- b0d11b6: Add `response.status(code)` as a typed alternative to `response[code]`. Allow headers and cookies before status selection, narrowing generated status choices by header names and values while preserving required-header and body validation.

  Deprecate bracket-based `response[statusCode]` selection in favor of `response.status(statusCode)`. Update documentation and generated route stubs to use the function-based selector; existing bracket-based handlers remain supported.

### Patch Changes

- 872e12f: Preserve nullable values, primitive constants, inferred object properties, referenced dictionary values, composition properties and required fields, explicit discriminator mappings, and tuple prefixes in generated TypeScript contracts. Keep unrestricted values typed as unknown and retain Counterfact's streaming and server-oriented binary types.

  Regenerating contracts can expose existing handler type errors where required properties or literal constraints were previously lost.

- Updated dependencies [b0d11b6]
  - @counterfact/types@0.2.0

## 0.1.6

### Patch Changes

- ce0bb3a: Generate TypeScript contracts, route scaffolds, versions, scenarios, middleware, and starter files from AST nodes. Preserve escaped literal names and enum values, and correctly group nested unions within intersections. Resolve context imports before printing and preserve existing route text when inserting new handlers, including function exports, aliases, and multiline imports.

  Unsupported schema type strings produce `unknown` instead of being interpreted as TypeScript identifiers or syntax.

  Keep shared handler exports stable across separate versioned specifications, and add missing runtime handlers alongside existing type-only declarations and re-exports.

- Updated dependencies [865750a]
- Updated dependencies [376ec98]
- Updated dependencies [91428ea]
  - @counterfact/openapi@0.1.6

## 0.1.5

### Patch Changes

- 1714e9a: Classify OpenAPI sources consistently and hot-reload local base documents and overlays without mistaking local `http`-prefixed paths for remote URLs.
- 1145bb3: Updated dependency `prettier` in `@counterfact/generator` to `3.9.9`.
- 6d4af72: Updated dependency `prettier` in `@counterfact/generator` to `3.9.10`.
- Updated dependencies [1714e9a]
- Updated dependencies [a2ee147]
- Updated dependencies [dfe2472]
- Updated dependencies [25215f4]
- Updated dependencies [befb686]
- Updated dependencies [2e0cadd]
- Updated dependencies [15b30fb]
- Updated dependencies [cfcedc9]
- Updated dependencies [e5105a0]
- Updated dependencies [2707325]
- Updated dependencies [66ab7eb]
- Updated dependencies [d175f35]
  - @counterfact/openapi@0.1.5

## 0.1.4

### Patch Changes

- Updated dependencies [99dab55]
  - @counterfact/openapi@0.1.4

## 0.1.3

### Patch Changes

- 5e4b9eb: Keep every generated repository file contained within its destination directory.
- 28aafab: Reject OpenAPI route paths that cannot be represented safely in generated output.
- Updated dependencies [28aafab]
  - @counterfact/openapi@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies [669d9dd]
  - @counterfact/openapi@0.1.2

## 0.1.1

### Patch Changes

- Updated dependencies [f5e437d]
  - @counterfact/openapi@0.1.1
