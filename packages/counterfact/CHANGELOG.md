# counterfact

## 4.3.0

### Minor Changes

- 8e37a34: Add a `pathParameterStyle` option (`--path-parameter-style underscore`) for repositories and tools that reject `{` and `}` in file names. With `underscore`, path parameters are spelled `_petId_` instead of `{petId}` in generated route, context and path type file names, and the server reads those names back as parameters. Route paths keep their braces everywhere else (`Routes["/pet"]["/{petId}"]`, `$.path`, `loadContext`, middleware keys). The default `braces` style is unchanged.

### Patch Changes

- Updated dependencies [8e37a34]
  - @counterfact/openapi@0.2.0
  - @counterfact/generator@2.3.0
  - @counterfact/runtime@1.1.0
  - @counterfact/repl@0.1.17

## 4.2.2

### Patch Changes

- Updated dependencies [aa0a2f0]
  - @counterfact/runtime@1.0.2
  - @counterfact/repl@0.1.16

## 4.2.1

### Patch Changes

- f81090a: Generate the Fetch client for OpenAPI documents that put `nullable` beside `$ref`, `allOf`, or other schemas without a `type`. Generation previously failed with `"nullable" cannot be used without "type"`. As in the generated types, response validators now apply `nullable` only beside a `type`.
- Updated dependencies [f81090a]
  - @counterfact/generator@2.2.1

## 4.2.0

### Minor Changes

- 37a45dd: `--generate-http-client-only` now writes straight into the destination: `http-client.ts`, one class per module in `clients/` (with the `Api` class in `clients/index.ts`), and the schema types in `types/`. `types/` is written exactly as `--generate-schemas-only` writes it, so each type keeps its name from the OpenAPI document, and a package that publishes those types gets the same files either way. The `http-client/` directory and `data-contracts.ts` are no longer written; delete `http-client/` left by 4.1.0. Because the types keep their schema names, `--type-prefix` and `--type-suffix` are rejected with a standalone client. `--generate-http-client` is unchanged.

### Patch Changes

- Updated dependencies [37a45dd]
  - @counterfact/generator@2.2.0

## 4.1.0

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
- Updated dependencies [6accacc]
- Updated dependencies [6accacc]
- Updated dependencies [bf83959]
  - @counterfact/generator@2.1.0
  - @counterfact/client@0.4.0
  - @counterfact/runtime@1.0.1
  - @counterfact/repl@0.1.15

## 4.0.0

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

- Updated dependencies [7cf6324]
- Updated dependencies [7563291]
- Updated dependencies [0bc24a0]
- Updated dependencies [6ea99b0]
- Updated dependencies [de2bd09]
- Updated dependencies [31b46b0]
  - @counterfact/generator@2.0.0
  - @counterfact/runtime@1.0.0
  - @counterfact/client@0.3.0
  - @counterfact/repl@0.1.14

## 3.3.0

### Minor Changes

- 43770e6: Add `--generate-schemas-only`, which writes only the schema types directly into the destination directory (`<destination>/[<group>/][<version>/]<Name>.ts`) without routes, scenarios, helper types, a cache, or a server. It requires an explicit destination and rejects conflicting flags, Swagger 2.0 documents, and schemas that depend on non-schema components. Config-file action options are ignored with a notice.

  `CodeGenerator` gains `generateSchemas()` and `Repository` gains `writeSchemas()` for the same behavior.

### Patch Changes

- fb8c805: Load routes, contexts, scenarios, and local ESM dependencies in coherent module generations. Fresh loaders and initialization retries recover from failed imports without reusing stale canonical modules, while reloads preserve live context state.

  Coordinate generation refreshes across versioned runners sharing a context registry, preserving handler and custom-error identity across every version. Keep extensionless dotted helper imports and symlinked helper directories working in the compiled fallback.

  Preserve plain-data and native-container context snapshots across reloads. Treat nested user class instances as identity-sensitive: reconstructed class-backed fields replace old instances rather than attempting to migrate their state. Unchanged context graphs retain their existing instances.

  Constructors imported outside a simulator can differ from constructors inside its generation. Run module-loading integration tests under native Node rather than Jest's module sandbox.

  Preserve Map/Set declaration snapshots during graph refresh and include explicit CommonJS routes and middleware in the compiled fallback cache.

  Clone existing regular expressions without recompiling their source properties, while preserving declaration cursors and live state across unchanged reloads.

  Retry transient Windows sharing violations when publishing compiled cache files, including concurrent startup of versions in one API group, without exposing partial or missing output.

  Reuse unchanged local ESM dependency graphs during watcher refreshes so unrelated route edits preserve root context arrow receivers and private-field state. Continue invalidating changed modules and their importers, and keep explicit loads/retries fresh.

  Dynamic-import detection uses syntax parsing instead of a backtracking regular expression, so comment-heavy source cannot stall graph loading.

  Keep successful context graphs alive while unrelated route syntax or evaluation failures are corrected. Track failed module evaluations separately, retry unconfirmed dependency graphs, and scope constructor failures to their own module. CommonJS watcher refresh supports one loader per source graph; independent simulators sharing CommonJS files use Node’s shared cache, not per-simulator cache isolation.

- Updated dependencies [fb8c805]
- Updated dependencies [43770e6]
- Updated dependencies [0d35a14]
  - @counterfact/runtime@0.5.0
  - @counterfact/generator@1.3.0
  - @counterfact/client@0.2.2
  - @counterfact/repl@0.1.13

## 3.2.3

### Patch Changes

- ba0649f: Preserve all versions in shared handler types when a watched OpenAPI specification changes. Regenerate the complete API group in declaration order so version guards retain the older branch and removed operations leave the version map.
- 14b24e1: Emit operation argument types as plain object types, omitting unavailable request inputs during generation instead of wrapping them in `OmitValueWhenNever`. Apply the same pruning to versioned operation arguments.
- Updated dependencies [2e52024]
- Updated dependencies [ba0649f]
- Updated dependencies [14b24e1]
  - @counterfact/generator@1.2.1

## 3.2.2

### Patch Changes

- b55f3e4: Preserve shared request-schema graphs as references and compile them without reference inlining, preventing exponential memory use while retaining nested and recursive validation.
- 3390560: Reject malformed scalar numeric query values before handler execution instead of silently discarding invalid suffixes. Preserve complete decimal and exponent conversion, nullable numeric schemas, and unmodified invalid text when request validation is disabled.
- Updated dependencies [b55f3e4]
- Updated dependencies [3390560]
  - @counterfact/runtime@0.4.2
  - @counterfact/repl@0.1.12

## 3.2.1

### Patch Changes

- Updated dependencies [4069652]
- Updated dependencies [9f9fd7e]
  - @counterfact/runtime@0.4.1
  - @counterfact/repl@0.1.11

## 3.2.0

### Minor Changes

- 61a6d3f: Remove the bundled coffee-shop walkthrough and its tutorial dependency. The first-run menu now defaults to choosing an OpenAPI document and still offers documentation. Update route-handler documentation to use the generated local `Route` alias.

### Patch Changes

- 498c47d: Resolve generated handler context types from the endpoint directory before checking ancestors, matching runtime context resolution for collection endpoints in ordinary and versioned APIs.
- 354e288: Support OpenAPI 3 multipart/form-data request bodies in generated handler types
  and the built-in Koa server. Expose uploaded bytes and metadata through
  MultipartFile, decode declared fields and repeated arrays, validate required
  fields and uploads, and reject malformed or oversized multipart requests.
- 9995fa2: Restore the string index signature in the generated default Context class so handlers can add shared state immediately. Remove the index signature to opt into strict typing; existing context files are preserved during regeneration.
- Updated dependencies [7503f57]
- Updated dependencies [610b1fc]
- Updated dependencies [c9cae8c]
- Updated dependencies [83e11d3]
- Updated dependencies [498c47d]
- Updated dependencies [354e288]
- Updated dependencies [c77a381]
- Updated dependencies [9995fa2]
- Updated dependencies [2bbdca5]
  - @counterfact/runtime@0.4.0
  - @counterfact/generator@1.2.0
  - @counterfact/repl@0.1.10

## 3.1.0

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
- acec81d: Updated dependency `@counterfact/repl` in `counterfact` to `0.1.7`.
  Updated dependency `@counterfact/runtime` in `counterfact` to `0.3.0`.
  Updated dependency `@counterfact/tutorials` in `counterfact` to `0.2.0`.
  Updated dependency `posthog-node` in `counterfact` to `5.57.1`.
- e12dd71: Updated dependency `posthog-node` in `counterfact` to `5.57.2`.
- Updated dependencies [a724401]
- Updated dependencies [40656be]
- Updated dependencies [1f340b6]
- Updated dependencies [93944c6]
  - @counterfact/generator@1.1.0
  - @counterfact/tutorials@0.2.2
  - @counterfact/runtime@0.3.2
  - @counterfact/openapi@0.1.7
  - @counterfact/repl@0.1.9

## 3.0.1

### Patch Changes

- 9871d4c: Print distinct Swagger UI links for versioned APIs and serve the selected version's OpenAPI document and request prefix instead of always showing the first version in the group.
- Updated dependencies [ad9068d]
- Updated dependencies [9871d4c]
  - @counterfact/runtime@0.3.1
  - @counterfact/repl@0.1.8
  - @counterfact/tutorials@0.2.1

## 3.0.0

### Major Changes

- 442afd2: Generate operation and parameter types with stable HTTP method names such as
  `HTTP_GET` and `HTTP_GET_Query`, independent of OpenAPI operationId. On CLI
  startup, automatically migrate legacy operationId-based route imports and their
  references while preserving route logic, explicit aliases, comments, and strings.
  References outside route files must be updated manually.

### Minor Changes

- f139586: Running Counterfact without arguments or a config file now opens a hands-on browser walkthrough with a coffee shop beside its instructions. Complete purchases, edit real product and order handlers, update shared context inventory, and restock through the REPL while seeing the app respond. The bundled example preserves existing projects, supports available ports and browser fallback, and keeps the ordinary API and REPL running after completion. Own-document setup supports local discovery, paths, and URLs; configured, explicit, and unattended invocations retain their behavior.

  The walkthrough includes the Counterfact wordmark and a blue/orange palette aligned with the website. The shop uses customer-facing stock messages, updates automatically and keeps the left panel focused on instructions, optional code hints, and saved-file checks. Stale data, stock rejections, and missing order confirmations have explicit explanations and keep the cart available for recovery.

  The instructions omit the project-folder footer and divider. Instructional file names and file paths link directly to the corresponding generated files using VSCode URLs.

  Detect saved lesson files, run their handlers against separate test inventory, and explain unexpected behavior without consuming shop stock or requiring editor confirmation clicks.

  Explain the starter API’s unchanged stock immediately after the first purchase.

  Group related edits and purchases into eight screens, advance instructions automatically within a lesson, clear completed feedback, simplify saved-check success messages, and detect REPL restocking without confirmation buttons.

  Remove the live API update feed and distinguish changing lesson feedback with a subtle Update label.

  Remove the manual product-refresh button; product updates continue automatically.

  Revisited exercises keep live state and offer a contextual REPL restock when their inventory is depleted.

  State the API-editing promise at the start, explain the one-time Decaf setting, and finish with an optional independent challenge.

  Use the existing Update message to compare real API stock before and after an accepted purchase, without a history or diagnostic panel.

  Accept positive stock variations and verify purchases by their actual quantity rather than requiring exactly five bags to become four.

  Expose editor handoff and path copying beside the current edit instruction, and remove obsolete refresh instructions from the generated handler.

  Give the inventory exercise a starter loop with a TODO in the order handler, so the edit is clear without opening the optional code hint.

  Mark completed tutorial steps with a visible check mark and Step complete message beside the Continue action.

  Offer original-cart recovery when a learner changes an order during the retry lesson, and make the restart handoff explicit about its working directory, port, and fresh session state.

  Explain the purpose of each walkthrough action, connecting response edits, repeatable failures, shared state, boundary cases, and REPL changes to frontend development.

- b0d11b6: Add `response.status(code)` as a typed alternative to `response[code]`. Allow headers and cookies before status selection, narrowing generated status choices by header names and values while preserving required-header and body validation.

  Deprecate bracket-based `response[statusCode]` selection in favor of `response.status(statusCode)`. Update documentation and generated route stubs to use the function-based selector; existing bracket-based handlers remain supported.

### Patch Changes

- f57ac24: Include the complete user manual, API reference, and verified workflow recipes in the published package.
- 70cbe2e: Preserve live object and array context state when unchanged declarations reload. Scenario-seeded inventory, request updates, and REPL edits now survive context reloads; deliberately changed initializers still apply.
- 1db6b5b: Updated dependency `posthog-node` in `counterfact` to `5.57.0`.
- 7f715f3: Updated dependency `posthog-node` in `counterfact` to `5.56.4`.
- 872e12f: Preserve nullable values, primitive constants, inferred object properties, referenced dictionary values, composition properties and required fields, explicit discriminator mappings, and tuple prefixes in generated TypeScript contracts. Keep unrestricted values typed as unknown and retain Counterfact's streaming and server-oriented binary types.

  Regenerating contracts can expose existing handler type errors where required properties or literal constraints were previously lost.

- eceb762: Report coffee-shop walkthrough milestones through the existing CLI telemetry, honoring CI and telemetry opt-out settings. Correlate events within a temporary simulator session, deduplicate reloads and revisits, and distinguish reaching the final screen from completing every exercise. Exclude paths, source code, cart contents, and error messages.
- f035672: Extract guided learning experiences into `@counterfact/tutorials`, starting with the coffee-shop tour. Keep the existing offline first-run experience while moving tour content, presentation, progression, saved-handler checks, and project preparation out of the CLI package. Future tours share this package; the CLI retains startup and terminal interactions.

  Format the walkthrough's generated TypeScript files with Prettier, including the editable product, order, context, and scenario files.

- Updated dependencies [70cbe2e]
- Updated dependencies [872e12f]
- Updated dependencies [442afd2]
- Updated dependencies [eceb762]
- Updated dependencies [b0d11b6]
- Updated dependencies [f035672]
  - @counterfact/runtime@0.3.0
  - @counterfact/generator@1.0.0
  - @counterfact/tutorials@0.2.0
  - @counterfact/repl@0.1.7

## 2.17.0

### Minor Changes

- 96b565d: Add simulator.reset() to reconstruct stores, dependent contexts, source routes and startup state without restarting HTTP, and simulator.scenario(path, group?) to await named scenarios with the REPL arguments. Document request gating, reset failure recovery, reference lifetimes, and worker-scoped Playwright integration.
- 665d281: Simplify programmatic startup: `counterfact({ basePath: "api" })` now supplies defaults for all other runtime options, and `api.start()` reuses that configuration. Serve routes on port 8100 without a REPL by default. Enable generation, watching, and cache building by default; supplying a spec generates routes and types and watches for changes. Explicit opt-outs remain supported. Full configurations and explicit startup options remain supported. Update the embedding and integration-test guides to show the minimal setup.

  Create missing API directories during initialization. Expose `api.status()` to report the resolved configuration (excluding the Admin API token), absolute API directory, HTTP listener, and actual bound port; await listener readiness and reject startup on bind errors.

  Support partial startup overrides such as `api.start({ port: 8111 })` while preserving configured defaults and reporting the effective port.

### Patch Changes

- 376ec98: Updated dependency `js-yaml` in `counterfact` to `5.5.0`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.5.0`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.5.0`.
- c6e74bc: Updated dependency `posthog-node` in `counterfact` to `5.56.1`.
- 1666014: Updated dependency `posthog-node` in `counterfact` to `5.56.0`.
- 6b90551: Updated dependency `posthog-node` in `counterfact` to `5.55.3`.
- 1a3b612: Updated dependency `posthog-node` in `counterfact` to `5.56.2`.
- Updated dependencies [96b565d]
- Updated dependencies [ce0bb3a]
- Updated dependencies [865750a]
- Updated dependencies [376ec98]
- Updated dependencies [91428ea]
  - @counterfact/runtime@0.2.0
  - @counterfact/repl@0.1.6
  - @counterfact/client@0.2.1
  - @counterfact/generator@0.1.6
  - @counterfact/openapi@0.1.6

## 2.16.6

### Patch Changes

- 27533e7: Show an animated spinner for active startup steps in interactive terminals, clearing progress when each step completes or fails. Keep redirected startup output plain and restore the random startup tagline.
- f30856d: Updated dependency `posthog-node` in `counterfact` to `5.52.1`.
- bd1491f: Updated dependency `posthog-node` in `counterfact` to `5.52.4`.
- c3db7ef: Updated dependency `posthog-node` in `counterfact` to `5.55.1`.
- 9e039eb: Updated dependency `js-yaml` in `counterfact` to `5.4.1`.
  Updated dependency `posthog-node` in `counterfact` to `5.53.0`.
- b56b1c7: Updated dependency `posthog-node` in `counterfact` to `5.54.1`.
- cb11739: Updated dependency `posthog-node` in `counterfact` to `5.51.8`.
- 0d2b3be: Updated dependency `posthog-node` in `counterfact` to `5.51.4`.
- 25215f4: Updated dependency `js-yaml` in `counterfact` to `5.4.1`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.1`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.1`.
- befb686: Updated dependency `js-yaml` in `counterfact` to `5.4.3`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.3`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.3`.
- 15b30fb: Updated dependency `js-yaml` in `counterfact` to `5.4.2`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.2`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.2`.
- 75b575b: Updated dependency `posthog-node` in `counterfact` to `5.55.0`.
- 3fceab1: Updated dependency `open` in `counterfact` to `11.0.4`.
- b253e37: Updated dependency `posthog-node` in `counterfact` to `5.51.7`.
- ca2112f: Updated dependency `posthog-node` in `counterfact` to `5.51.3`.
- 267818b: Updated dependency `posthog-node` in `counterfact` to `5.52.5`.
- 81b825a: Updated dependency `posthog-node` in `counterfact` to `5.51.6`.
- 9207642: Updated dependency `posthog-node` in `counterfact` to `5.55.2`.
- Updated dependencies [04d67bb]
- Updated dependencies [13155b0]
- Updated dependencies [1714e9a]
- Updated dependencies [02d013a]
- Updated dependencies [a2ee147]
- Updated dependencies [1145bb3]
- Updated dependencies [dfe2472]
- Updated dependencies [25215f4]
- Updated dependencies [befb686]
- Updated dependencies [2e0cadd]
- Updated dependencies [15b30fb]
- Updated dependencies [cfcedc9]
- Updated dependencies [6d4af72]
- Updated dependencies [e5105a0]
- Updated dependencies [ba93689]
- Updated dependencies [2707325]
- Updated dependencies [66ab7eb]
- Updated dependencies [d175f35]
  - @counterfact/client@0.2.0
  - @counterfact/repl@0.1.5
  - @counterfact/openapi@0.1.5
  - @counterfact/generator@0.1.5
  - @counterfact/runtime@0.1.5

## 2.16.5

### Patch Changes

- df67abb: Updated dependency `posthog-node` in `counterfact` to `5.51.2`.
- 99dab55: Updated dependency `js-yaml` in `counterfact` to `5.4.0`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.0`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.0`.
- Updated dependencies [99dab55]
  - @counterfact/openapi@0.1.4
  - @counterfact/runtime@0.1.4
  - @counterfact/generator@0.1.4
  - @counterfact/repl@0.1.4

## 2.16.4

### Patch Changes

- 8800421: Show compact, color-coded CLI startup progress and readiness details.
- 8d00ff3: Attempt every API runner watcher cleanup even when one shutdown fails.
- 2672325: Updated dependency `posthog-node` in `counterfact` to `5.49.2`.
- d9d8495: Updated dependency `posthog-node` in `counterfact` to `5.50.0`.
- 1a6fe52: Updated dependency `posthog-node` in `counterfact` to `5.51.1`.
- 4c12126: Roll back partially started resources and complete every shutdown operation after failures.
- Updated dependencies [5e59b84]
- Updated dependencies [5e4b9eb]
- Updated dependencies [f90e88d]
- Updated dependencies [28aafab]
- Updated dependencies [fb73d12]
- Updated dependencies [8712a09]
- Updated dependencies [8b13036]
- Updated dependencies [28aafab]
- Updated dependencies [afc52c0]
- Updated dependencies [3bfb75d]
- Updated dependencies [28aafab]
- Updated dependencies [28aafab]
  - @counterfact/client@0.1.1
  - @counterfact/generator@0.1.3
  - @counterfact/runtime@0.1.3
  - @counterfact/openapi@0.1.3
  - @counterfact/repl@0.1.3

## 2.16.3

### Patch Changes

- 0b59c32: Updated dependency `posthog-node` in `counterfact` to `5.49.1`.
- db5b35b: Updated dependency `posthog-node` to `5.47.10`.
- 669d9dd: Updated dependency `js-yaml` in `@counterfact/openapi`, `@counterfact/runtime`, and `counterfact` to `5.3.0`.
- Updated dependencies [d4f667d]
- Updated dependencies [669d9dd]
  - @counterfact/repl@0.1.2
  - @counterfact/openapi@0.1.2
  - @counterfact/runtime@0.1.2
  - @counterfact/generator@0.1.2

## 2.16.2

### Patch Changes

- 78075e3: Emit and publish TypeScript declarations for Counterfact's programmatic API.
- 13eaf4d: supply a random seed to JSONSchemaFaker so it returns actually random values
- def0394: Publish additive focused package APIs for OpenAPI loading, generation, runtime
  embedding, reusable clients, REPL integration, and shared TypeScript contracts
  while preserving the existing `counterfact` facade.
- 4139180: Updated dependency `posthog-node` to `5.47.3`.
- eb356b4: Updated dependency `open` to `11.0.1`.
- 0911530: Updated dependency `json-schema-faker` to `0.6.3`.
- 29e1192: Updated dependency `js-yaml` to `5.2.3`.
- e15497e: Updated dependency `prettier` to `3.9.6`.
- Updated dependencies [5d1ea2e]
- Updated dependencies [f5e437d]
  - @counterfact/runtime@0.1.1
  - @counterfact/openapi@0.1.1
  - @counterfact/repl@0.1.1
  - @counterfact/generator@0.1.1

## 2.16.1

### Patch Changes

- 98b289e: Publish the documentation directory and add an LLM-oriented documentation index to the npm package.
- 216c0b6: Updated dependency `linkinator` to `8.0.3`.
- 1d467ee: Updated dependency `recast` to `0.23.16`.
- a294dc4: Updated dependency `linkinator` to `8.0.2`.
- 92487d6: Updated dependency `@apidevtools/json-schema-ref-parser` to `15.5.1`.
- 0fc03bb: Updated dependency `posthog-node` to `5.47.0`.
- ef069eb: Updated dependency `recast` to `0.23.19`.
- 8cdc74f: Updated dependency `posthog-node` to `5.46.1`.
- 8ad671f: Updated dependency `eslint-plugin-jest-dom` to `5.7.0`.

## 2.16.0

### Minor Changes

- 9f5d283: Generate context-aware `Middleware` types for every directory in the routes tree.

### Patch Changes

- a34ad16: Fix type checking for fluent response helpers in wide route handlers.

## 2.15.0

### Minor Changes

- 58a3ae8: Add an optional shared store at `<basePath>/_.store.ts`, with typed access from
  route contexts, identity-preserving hot reload, and exposure through the REPL
  and programmatic simulator API.

### Patch Changes

- a34ad16: Fix type checking for fluent response helpers in wide route handlers.
- ff2127a: Updated dependency `@swc/core` to `1.15.47`.
- 99ddf3a: Updated dependency `astro` to `7.1.6`.

## 2.14.2

### Patch Changes

- 826314b: Fixed a TypeScript build failure caused by conflicting Koa `rawBody` declarations.
- 857e3a7: Normalize trailing slashes in OpenAPI paths when generating route and type files, and reject paths that collide after normalization.
- d2c50e0: Keep grouped OpenAPI specs at their declared paths when `prefix` is omitted, while preserving explicit and shared prefixes.
- 3771a1e: Prune obsolete generated path, component, response, and version type files, including legacy hidden files and type-only generation.
- 634de59: Route requests across multiple API specifications that share the same URL prefix, including combined `Allow` headers for method mismatches.
- 80a3a2a: Run startup scenarios once for every API group in declaration order, with context shared across versions and isolated between groups.

## 2.14.1

### Patch Changes

- e03f287: Updated dependency `astro` to `7.0.9`.
- 7bcc4a0: Updated dependency `js-yaml` to `5.2.2`.
- 15fa622: Updated dependency `posthog-node` to `5.38.6`.
- 6dedd11: Updated dependency `posthog-node` to `5.44.0`.
- fb388e1: Updated dependency `posthog-node` to `5.39.2`.
- 814f6e8: Updated dependency `tsx` to `4.22.5`.
- 47ad5c7: Updated dependency `posthog-node` to `5.39.4`.
- 2779b8d: Updated dependency `eslint-plugin-jest` to `29.16.0`.
- 22fb622: Updated dependency `tsx` to `4.22.4`.
- 2a0b88f: Updated dependency `posthog-node` to `5.38.8`.
- ee19c9b: Updated dependency `eslint-plugin-n` to `18.2.0`.
- 1e502a1: Updated dependency `eslint-plugin-jest` to `29.15.3`.
- 79fd69f: Updated dependency `@typescript-eslint/eslint-plugin` to `8.62.0`.
  Updated dependency `@typescript-eslint/parser` to `8.62.0`.
- 1862389: Updated dependency `tsx` to `4.23.0`.
- 8a9b2cd: Updated dependency `js-yaml` to `5.1.0`.
- 4c5d087: Updated dependency `astro` to `6.4.4`.
- f5c7188: Updated dependency `eslint-plugin-security` to `4.0.1`.
- d078fdc: Updated dependency `@typescript-eslint/eslint-plugin` to `8.64.0`.
  Updated dependency `@typescript-eslint/parser` to `8.64.0`.
- 8225f07: Updated dependency `posthog-node` to `5.45.2`.
- 67450f2: Updated dependency `linkinator` to `8.0.0`.
- 7fcb6fa: Updated dependency `eslint-plugin-n` to `18.1.0`.
- c4f52d4: Updated dependency `astro` to `6.4.8`.
- bea35fe: Updated dependency `posthog-node` to `5.35.11`.
- f37dc66: Updated dependency `prettier` to `3.8.5`.
- 0a71a19: Updated dependency `posthog-node` to `5.45.0`.
- 2670e6e: Updated dependency `@typescript-eslint/eslint-plugin` to `8.63.0`.
  Updated dependency `@typescript-eslint/parser` to `8.63.0`.
- 899433a: Updated dependency `@typescript-eslint/eslint-plugin` to `8.61.1`.
  Updated dependency `@typescript-eslint/parser` to `8.61.1`.
- 7d885d8: Updated dependency `posthog-node` to `5.35.8`.
- 6f9acf3: Updated dependency `commander` to `15.0.0`.
- 52a301d: Updated dependency `eslint-plugin-jest` to `29.15.5`.
- b29ebd0: Updated dependency `js-yaml` to `5.0.0`.
- ca803e5: Updated dependency `@changesets/cli` to `2.31.1`.
- 46c6b2c: Updated dependency `eslint-plugin-regexp` to `3.1.1`.
- 4a8b593: Updated dependency `eslint` to `10.6.0`.
- 707618f: Updated dependency `posthog-node` to `5.38.2`.
- 93172a1: Updated dependency `js-yaml` to `4.2.0`.
- 23e33dc: Updated dependency `posthog-node` to `5.38.5`.
- 208f387: Updated dependency `@typescript-eslint/eslint-plugin` to `8.65.0`.
  Updated dependency `@typescript-eslint/parser` to `8.65.0`.
- 2334479: Updated dependency `@typescript-eslint/eslint-plugin` to `8.60.1`.
  Updated dependency `@typescript-eslint/parser` to `8.60.1`.
- 1044b4a: Updated dependency `@apidevtools/json-schema-ref-parser` to `15.5.0`.
- 4e19ead: Updated dependency `astro` to `7.1.5`.
- 6a2b942: Updated dependency `astro` to `7.1.1`.
- 1f7967f: Updated dependency `eslint-import-resolver-typescript` to `4.4.5`.
- 16d6d23: Updated dependency `astro` to `7.0.2`.
- 3ad52dd: Updated dependency `fs-extra` to `11.4.0`.
- 00b2bb4: Updated dependency `node-mocks-http` to `1.18.0`.
- 046f863: Updated dependency `eslint-plugin-jest` to `29.15.4`.
- 8c15e9e: Updated dependency `posthog-node` to `5.42.0`.
- 5d22dd9: Updated dependency `js-yaml` to `5.2.1`.
- eb26448: Updated dependency `astro` to `7.0.4`.
- 5d16eb8: Updated dependency `astro` to `7.0.7`.
- 8bcbace: Updated dependency `eslint-plugin-jest-dom` to `5.6.0`.
- e5d5b39: Updated dependency `eslint-plugin-n` to `18.2.2`.
- 7a9625a: Updated dependency `eslint` to `10.7.0`.
- 6028cb8: Updated dependency `posthog-node` to `5.39.0`.
- 8f894cc: Updated dependency `posthog-node` to `5.38.1`.
- a9f8daa: Updated dependency `astro` to `7.1.3`.
- 6017119: Updated dependency `astro` to `7.1.0`.
- 371eb30: Updated dependency `posthog-node` to `5.35.6`.
- 123a4f9: Updated dependency `eslint` to `10.8.0`.
- 6a56357: Updated dependency `eslint` to `10.5.0`.
- d3b0652: Updated dependency `astro` to `7.0.5`.
- 9e741ba: Updated dependency `js-yaml` to `5.2.0`.
- 6346533: Updated dependency `posthog-node` to `5.46.0`.
- 1530dc3: Updated dependency `@apidevtools/json-schema-ref-parser` to `15.4.0`.
- c8c3df2: Updated dependency `posthog-node` to `5.38.3`.
- f1d3729: Updated dependency `precinct` to `13.0.1`.
- 1572719: Updated dependency `fs-extra` to `11.3.6`.
- c1b4150: Updated dependency `eslint-plugin-n` to `18.2.1`.
- a016729: Updated dependency `posthog-node` to `5.40.0`.
- 8c316db: Updated dependency `recast` to `0.23.12`.
- c92558e: Updated dependency `posthog-node` to `5.35.13`.
- ffc4658: Updated dependency `js-yaml` to `4.2.0`.
- b4e91ba: Updated dependency `astro` to `6.4.6`.
- 030633c: Updated dependency `@swc/core` to `1.15.46`.
- b3a00cc: Updated dependency `@swc/core` to `1.15.41`.
- de05b7e: Updated dependency `astro` to `7.1.4`.
- 81f0100: Updated dependency `astro` to `6.4.3`.
- 1dd30c5: Updated dependency `posthog-node` to `5.39.1`.
- a4c4b68: Updated dependency `astro` to `6.4.7`.
- 1deb660: Updated dependency `astro` to `7.0.6`.
- ad546f2: Updated dependency `node-mocks-http` to `1.18.1`.
- f1ed0db: Updated dependency `posthog-node` to `5.41.0`.
- afa97bb: Updated dependency `prettier` to `3.8.4`.
- e1e0b3f: Updated dependency `@typescript-eslint/eslint-plugin` to `8.61.0`.
  Updated dependency `@typescript-eslint/parser` to `8.61.0`.
- cc9fdaa: Updated dependency `linkinator` to `8.0.1`.
- 4a57f45: Updated dependency `posthog-node` to `5.35.12`.
- 7c92758: Updated dependency `astro` to `6.4.5`.
- be454bd: Updated dependency `posthog-node` to `5.35.9`.
- 4c8019c: Updated dependency `eslint` to `10.4.1`.
- f7d9502: Updated dependency `@swc/core` to `1.15.43`.
- 2c1f1ea: Updated dependency `astro` to `7.0.3`.
- 6b2f6e7: Updated dependency `@apidevtools/json-schema-ref-parser` to `15.3.6`.
- 84ed3b2: Updated dependency `posthog-node` to `5.36.2`.
- 0d91e93: Updated dependency `@typescript-eslint/eslint-plugin` to `8.62.1`.
  Updated dependency `@typescript-eslint/parser` to `8.62.1`.
- a33cd7e: Updated dependency `posthog-node` to `5.38.4`.
- b5ec1ac: Updated dependency `tsx` to `4.23.1`.
- f00e6c1: Updated dependency `astro` to `6.4.2`.
- c263004: Updated dependency `eslint-plugin-prettier` to `5.5.6`.

## 2.14.0

### Minor Changes

- ddfa05f: export the types from the package so that clients can import { couterfact } from "counterfact"

### Patch Changes

- 42d5660: Updated dependency `@swc/core` to `1.15.40`.
- 3ec43b8: Updated dependency `astro` to `6.3.8`.
- d9e1130: Updated dependency `posthog-node` to `5.35.3`.
- b896d80: Updated dependency `@typescript-eslint/eslint-plugin` to `8.60.0`.
  Updated dependency `@typescript-eslint/parser` to `8.60.0`.
- 15e6503: Updated dependency `posthog-node` to `5.35.0`.
- f740c2a: Updated dependency `koa` to `3.2.1`.
- a46fcdf: Updated dependency `astro` to `6.3.7`.
- d0b1616: Updated dependency `json-schema-faker` to `0.6.2`.
- bb1b4d5: Updated dependency `posthog-node` to `5.35.1`.
- 2c04e5d: Updated dependency `posthog-node` to `5.35.4`.
- 4eb0314: Updated dependency `posthog-node` to `5.35.2`.
- ffbde4b: Updated dependency `posthog-node` to `5.34.7`.
- 1261a8f: Updated dependency `posthog-node` to `5.34.8`.
- 5a5206e: Updated dependency `posthog-node` to `5.35.5`.

## 2.13.0

### Minor Changes

- 999e331: Add support for OpenAPI 3.2 `querystring` parameter location: generates a typed `$.querystring` property on the route handler argument and populates it at runtime with the full parsed query string
- f301764: Add support for OpenAPI Overlays (v1.0.0). Overlays allow you to apply targeted modifications to an OpenAPI document without editing the original file.
  - New `--overlay <path>` CLI flag (repeatable) applies overlay files in order before code generation and server startup.
  - `SpecConfig` now accepts an `overlays?: string[]` field for programmatic use and multi-spec config files.
  - Each overlay file is a YAML/JSON document with an `overlay` version field and an `actions` array. Each action targets nodes with a JSONPath expression and either merges an `update` object or removes matched nodes.
  - Overlays are applied to both the code-generator pipeline (`Specification.fromFile`) and the runtime server pipeline (`OpenApiDocument.load`).
  - The new `applyOverlays` / `applyOverlayActions` / `loadOverlay` utilities are exported from `src/util/apply-overlay.ts`.

  Example overlay file (`my-overlay.yaml`):

  ```yaml
  overlay: 1.0.0
  info:
    title: My Overlay
    version: 1.0.0
  actions:
    - target: $.info
      update:
        description: Patched by overlay
    - target: $.paths['/internal']
      remove: true
  ```

  Usage:

  ```bash
  counterfact openapi.yaml ./out --overlay my-overlay.yaml
  ```

- 999e331: Add support for OpenAPI 3.2 streaming responses and Server-Sent Events (SSE) via `itemSchema`.
  - `SchemaTypeCoder` now recognises `itemSchema` in a schema object and emits `AsyncIterable<T>`.
  - `ResponseTypeCoder` and `OperationTypeCoder` detect `itemSchema` on streaming content types (`text/event-stream`, `application/jsonl`, `application/x-ndjson`, `application/ndjson`, `application/json-seq`) and emit `AsyncIterable<T>` as the body type instead of a plain schema type.
  - `CounterfactResponseObject.body` now accepts `AsyncIterable<unknown>` in addition to `Uint8Array | string`.
  - The response builder (`$.response[200].stream(iterable, contentType?)`) exposes a `stream()` helper that returns a response with the async iterable as the body. The content type defaults to `text/event-stream`.
  - `routes-middleware` converts `AsyncIterable` response bodies into Node.js `Readable` streams, serialising each item in the appropriate wire format:
    - `text/event-stream` → `data: <json>\n\n`
    - `application/json-seq` → `\x1e<json>\n`
    - everything else (JSONL / ndjson) → `<json>\n`
  - SSE responses also receive `Cache-Control: no-cache` and `X-Accel-Buffering: no` headers automatically.
  - The JSON-serialisation middleware in `create-koa-app` now skips Node.js `Readable` stream bodies so they are piped directly to the client.

### Patch Changes

- cc22776: Fix telemetry discussion docs links to use the counterfact/api-simulator discussion URL and canonical site path.
- 7cf869e: Ensure $.auth.apiKey is always present for apiKey security schemes and defaults to an empty string when missing.
- 475d337: Support OpenAPI apiKey security by generating api key request params and exposing $.auth.apiKey.
- 999e331: Updated dependency `@jest/globals` to `30.4.0`.
  Updated dependency `jest` to `30.4.0`.
- 7f32551: Updated dependency `precinct` to `13.0.0`.
- 999e331: Updated dependency `precinct` to `12.3.2`.
- 999e331: Updated dependency `eslint-plugin-n` to `18.0.1`.
- 1ebf53d: Updated dependency `astro` to `6.3.5`.
- 78d3fcd: Updated dependency `tsx` to `4.22.0`.
- dc627e8: Updated dependency `tsx` to `4.22.3`.
- 999e331: Updated dependency `posthog-node` to `5.33.4`.
- 999e331: Updated dependency `astro` to `^6.3.0`.
- 5f07e3a: Updated dependency `astro` to `6.3.2`.
- 3bfa8bd: Updated dependency `astro` to `6.3.6`.
- 999e331: Updated dependency `posthog-node` to `5.33.3`.
- d2b3136: Updated dependency `tsx` to `4.22.2`.
- 030ab35: Updated dependency `@typescript-eslint/eslint-plugin` to `8.59.4`.
  Updated dependency `@typescript-eslint/parser` to `8.59.4`.
- ebb4567: Updated dependency `posthog-node` to `5.34.2`.
- b723586: Updated dependency `@types/koa` to `3.0.3`.
- 999e331: Updated dependency `@jest/globals` to `30.4.1`.
  Updated dependency `jest` to `30.4.1`.
- f3b6bbc: Updated dependency `astro` to `6.3.3`.
- d247ff9: Updated dependency `eslint` to `10.4.0`.
- 779c1f3: Updated dependency `tsx` to `4.22.1`.
- 454debc: Updated dependency `posthog-node` to `5.34.6`.
- 999e331: Updated dependency `fs-extra` to `11.3.5`.
- 999e331: Updated dependency `@typescript-eslint/eslint-plugin` to `8.59.2`.
  Updated dependency `@typescript-eslint/parser` to `8.59.2`.

## 2.12.0

### Minor Changes

- 3502d41: Add native support for the `QUERY` HTTP method (OpenAPI 3.2). The `QUERY` method is safe and idempotent but allows a request body, making it useful for complex search and filter operations.
  - `HttpMethods` in `src/server/registry.ts` now includes `"QUERY"`.
  - The `Module` interface exposes a `QUERY` handler that receives a request body.
  - `HTTP_METHODS` in `src/migrate/update-route-types.ts` now includes `"QUERY"` so the migration helper recognises `HTTP_QUERY` type imports.
  - The MSW integration's `allowedMethods` list now includes `"query"`.
  - The Koa middleware already passes the request body for any method that is not `GET` or `HEAD`, so `QUERY` requests forward their body to the handler automatically.

- 5aa3326: Add support for OpenAPI 3.2 `querystring` parameter location: generates a typed `$.querystring` property on the route handler argument and populates it at runtime with the full parsed query string
- 8e15211: Add support for OpenAPI 3.2 streaming responses and Server-Sent Events (SSE) via `itemSchema`.
  - `SchemaTypeCoder` now recognises `itemSchema` in a schema object and emits `AsyncIterable<T>`.
  - `ResponseTypeCoder` and `OperationTypeCoder` detect `itemSchema` on streaming content types (`text/event-stream`, `application/jsonl`, `application/x-ndjson`, `application/ndjson`, `application/json-seq`) and emit `AsyncIterable<T>` as the body type instead of a plain schema type.
  - `CounterfactResponseObject.body` now accepts `AsyncIterable<unknown>` in addition to `Uint8Array | string`.
  - The response builder (`$.response[200].stream(iterable, contentType?)`) exposes a `stream()` helper that returns a response with the async iterable as the body. The content type defaults to `text/event-stream`.
  - `routes-middleware` converts `AsyncIterable` response bodies into Node.js `Readable` streams, serialising each item in the appropriate wire format:
    - `text/event-stream` → `data: <json>\n\n`
    - `application/json-seq` → `\x1e<json>\n`
    - everything else (JSONL / ndjson) → `<json>\n`
  - SSE responses also receive `Cache-Control: no-cache` and `X-Accel-Buffering: no` headers automatically.
  - The JSON-serialisation middleware in `create-koa-app` now skips Node.js `Readable` stream bodies so they are piped directly to the client.

- 1329973: Support OpenAPI 3.2 `xml.nodeType` field in JSON-to-XML serialisation.
  - `nodeType: "attribute"` serialises the value as an XML attribute.
  - `nodeType: "text"` serialises the value as an XML text node (no child element wrapper).
  - `nodeType: "cdata"` serialises the value as a CDATA section.
  - `nodeType: "none"` omits the property from the XML output entirely.
  - `nodeType: "element"` wraps the value in a child element (default behaviour); for arrays it is a synonym for the deprecated `xml.wrapped: true`.
  - The deprecated `xml.attribute: true` continues to behave identically to `nodeType: "attribute"`.
  - The deprecated `xml.wrapped: true` continues to behave identically to `nodeType: "element"` for arrays.

### Patch Changes

- 1302457: Add regression tests confirming that `$ref` references to `#/components/mediaTypes/...` entries (OpenAPI 3.2) are resolved correctly during bundling and code generation.
  - `specification.test.ts` now includes two tests: one that navigates to a `components/mediaTypes` entry via `getRequirement`, and one that verifies transparent `$ref` following through such an entry.
  - `generate.test.ts` now includes two end-to-end tests: one that verifies code generation completes without error for a spec using a `$ref` to a media type component, and one that verifies the generated TypeScript types include the correct schema from the referenced media type.

- 7bbcf63: OpenAPI 3.2: include `discriminator.defaultMapping` schema in generated union types for `anyOf`/`oneOf` schemas
- 63dd7b2: Add privacy-preserving telemetry for startup options, file-change categories, and REPL command usage.
- fda8f18: Add "Multiple API Versions" pattern to docs/patterns/. The new page explains how to configure multiple versioned specs and use `$.minVersion()` to share route handlers across versions without duplication.

  Also rewrites the patterns index introduction: the single long paragraph is now split into labelled sections (Getting started, Organizing state, Runtime control, Versioned and multi-spec APIs, Long-term reliability, Integration strategies) followed by a complete pattern table.

- 1a868ba: Document support for Swagger 2.0 and OpenAPI 3.0, 3.1, and 3.2 in the README and getting started docs.
- 16f890f: Prefer `dataValue` over `value` in OpenAPI 3.2 Example Objects

  When building example responses, Counterfact now checks for the `dataValue`
  field (introduced in OpenAPI 3.2) and uses it in preference to the existing
  `value` field. If `dataValue` is absent, the existing `value` field is used as
  before, maintaining full backward compatibility with OpenAPI 3.0 and 3.1 specs.

- b024920: Add regression tests verifying that OpenAPI 3.2 `$self` document-identity field is preserved through bundling and that relative `$ref` values in specs with `$self` resolve correctly. Covers `Specification.fromFile()`, the OpenAPI middleware, and end-to-end code generation.
- 0cb8959: Support OpenAPI 3.2 additionalOperations generation and runtime routing for custom HTTP methods.
- 424fbf0: Remove patch-package dependency and postinstall script. The patches for http-proxy and tsutils are no longer needed since those packages are no longer direct dependencies. Removing the postinstall script also eliminates a potential security concern with pnpm's strictDepBuilds setting.
- a6dc7e8: Updated dependency `precinct` to `12.3.1`.
- b435371: Updated dependency `@jest/globals` to `30.4.0`.
  Updated dependency `jest` to `30.4.0`.
- fd5914c: Updated dependency `@swc/core` to `1.15.33`.
- da1de4b: Updated dependency `posthog-node` to `5.33.7`.
- a71e047: Updated dependency `@apidevtools/json-schema-ref-parser` to `15.3.1`.
- 4224be0: Updated dependency `@swc/core` to `1.15.32`.
- eed59b8: Updated dependency `astro` to `^6.0.0`.
- 01ff516: Updated dependency `precinct` to `12.3.2`.
- f282f46: Updated dependency `@typescript-eslint/eslint-plugin` to `8.59.3`.
  Updated dependency `@typescript-eslint/parser` to `8.59.3`.
- e88e792: Updated dependency `@jest/globals` to `30.3.0`.
  Updated dependency `@types/debug` to `4.1.12`.
  Updated dependency `@typescript-eslint/eslint-plugin` to `8.58.0`.
  Updated dependency `@typescript-eslint/parser` to `8.58.0`.
  Updated dependency `eslint-plugin-n` to `17.24.0`.
  Updated dependency `eslint-plugin-promise` to `7.2.1`.
  Updated dependency `eslint-plugin-regexp` to `3.0.0`.
  Updated dependency `eslint-plugin-security` to `4.0.0`.
  Updated dependency `posthog-node` to `5.28.11`.
  Updated dependency `tsx` to `4.21.0`.
- 3a312a1: Updated dependency `eslint-plugin-n` to `18.0.1`.
- ca7c067: Updated dependency `@typescript-eslint/eslint-plugin` to `8.59.1`.
  Updated dependency `@typescript-eslint/parser` to `8.59.1`.
- c08ddca: Updated dependency `posthog-node` to `5.34.0`.
- 68b730f: Updated dependency `json-schema-faker` to `0.6.1`.
- 15b4c1b: Updated dependency `typescript` to `6.0.3`.
- ae5328c: Updated dependency `posthog-node` to `5.33.4`.
- 96e36c5: Updated dependency `astro` to `6.3.1`.
  Updated dependency `linkinator` to `7.6.1`.
- 7379948: Updated dependency `astro` to `^6.3.0`.
- dd4e758: Updated dependency `prettier` to `3.8.3`.
- 10148fd: Updated dependency `posthog-node` to `5.33.3`.
- d8258a9: Updated dependency `eslint-plugin-jest` to `29.15.2`.
- 7a38b14: Updated dependency `@types/debug` to `4.1.13`.
- 7b937f7: Updated dependency `@jest/globals` to `30.4.1`.
  Updated dependency `jest` to `30.4.1`.
- 47d07e4: Updated dependency `@changesets/cli` to `2.31.0`.
- 1516af8: Updated dependency `jest` to `30.4.2`.
- ba32e07: Updated dependency `posthog-node` to `5.34.1`.
- 6d582b4: Updated dependency `eslint` to `10.3.0`.
- 89d4554: Updated dependency `fs-extra` to `11.3.5`.
- 1a51c4f: Updated dependency `@typescript-eslint/eslint-plugin` to `8.59.2`.
  Updated dependency `@typescript-eslint/parser` to `8.59.2`.
- e1bad83: Updated dependency `eslint-plugin-regexp` to `3.1.0`.
- b459631: Set `name: "Counterfact"` on the injected server entry in the served OpenAPI document. OpenAPI 3.2-aware tools (e.g. Swagger UI) use the `name` field as the primary label for a server entry in the server selector.
- 35abb32: Upgrade `@apidevtools/json-schema-ref-parser` from 15.1.3 to 15.3.5. The new version includes a built-in fix for Windows paths using forward slashes (`C:/...`), making the `patch-package` patch unnecessary.

## 2.11.0

### Minor Changes

- 6c383c9: Admin API is now disabled by default. Use the `--admin-api` flag to opt in.
- a58241f: generator: emit `types/versions.ts` with `Versions`, `VersionsGTE`, and `Versioned` types

  When at least one `SpecConfig` entry has a non-empty `version` field, the code generator now writes `types/versions.ts` to the `basePath` root. The file exports:
  - `Versions` — a union of all distinct version strings in config-declaration order
  - `VersionsGTE` — a map from each version to the set of versions that are >= it
  - `Versioned<T, V>` — a utility type that narrows the `$` argument of a route handler to a specific API version

  `Versioned` is also exported from `counterfact-types/index.ts` in its generic form (with explicit `TVersions` and `TVersionsGTE` type parameters) for use outside of the generated file.

  No file is written when no spec defines a `version`.

- 4bb9493: Add runtime implementation of `$.minVersion()` for versioned route handlers.

  When multiple versioned specs share the same API group, each request's `$`
  argument now includes:
  - `version` — a string identifying which version is handling the request
    (e.g. `"v1"`, `"v2"`).
  - `minVersion(min)` — a method that returns `true` when the current version
    is greater than or equal to `min` in the declared version order, and
    `false` otherwise.

  The version order is determined by the position of each spec in the `specs`
  array passed to `counterfact()` (first entry = oldest version).

  For unversioned runners (`version` is not set), neither `version` nor
  `minVersion` is present on `$`.

- af44d5b: `OperationTypeCoder` now emits version-mapped handler types for multi-version APIs.

  When two or more versioned specs share the same operation path, the shared
  `types/paths/<path>.types.ts` file exports a merged `HTTP_<METHOD>` type
  whose `$` argument is `Versioned<{ v1: …; v2: … }>` (a union of each
  version's strongly-typed argument object). Each version's `$`-argument type
  is emitted to `types/<version>/paths/<path>.types.ts` and imported by the
  shared file.

  Single-spec (unversioned) output is unchanged for full backwards compatibility.

  A new `Versioned<T>` utility type is exported from `counterfact-types/index.js`.

- 142bcdd: When a `SpecConfig` entry declares both `group` and `version`, the server now automatically mounts that spec's routes under `/<group>/<version>` without requiring an explicit `prefix`.

  The derivation rules are:

  | `prefix` provided? | `group` set? | `version` set? | Derived prefix          |
  | ------------------ | ------------ | -------------- | ----------------------- |
  | Yes                | any          | any            | use the explicit prefix |
  | No                 | Yes          | Yes            | `/<group>/<version>`    |
  | No                 | Yes          | No             | `/<group>`              |
  | No                 | No           | No             | `""` (root)             |

  Two specs with the same `group` but different `version` values can coexist on a single server instance — validation now checks uniqueness on the `(group, version)` pair instead of `group` alone.

  **Migration note:** `SpecConfig.prefix` is now an optional field (`prefix?: string`). Specs that omit `prefix` will have it derived automatically; pass an explicit `prefix: ""` to force the root prefix.

### Patch Changes

- 825b65d: Cast parameters at runtime: parameters defined with OAS3-style schema types (e.g. `schema: { type: "integer" }`) are now correctly cast to their declared JavaScript types in route handlers. For example, when `GET /pet/1` is called, `$.path.petId` will be a number rather than a string when the OpenAPI spec declares it as `integer`.
- 161deca: Fix documentation inconsistencies: complete CLI reference table, correct programmatic API example in FAQ, fix invalid JS syntax and broken link in without-openapi guide, and fix formatting in programmatic-api guide.
- 6d19132: Fix TypeScript error caused by combining a mapped type and explicit properties in the same generated response object type.

  When an OpenAPI spec defines a `default` response alongside explicit status codes (e.g. `200`, `400`), the generated `ResponseBuilderFactory` type argument now uses an intersection (`{ 200: ..., 400: ... } & { [statusCode in Exclude<HttpStatusCode, 200 | 400>]: ... }`) instead of mixing both in a single object literal, which TypeScript does not allow.

- ee38734: Fix: parameters defined at the path item level in an OpenAPI spec are now included in generated TypeScript types.

  Previously, parameters declared under a path item (e.g. `/stuff/{stuffId}: parameters: [...]`) were ignored during type generation, causing the route handler's `path` (and other) argument types to be `never`. Now those path-item-level parameters are merged with any operation-level parameters (operation-level takes precedence when both declare the same name and location), producing the correct strongly-typed handler signatures.

- 3e0fbc1: Telemetry is now always enabled (removed the pre-May-2026 date gate)
- bce607e: Update usage link in REPL and CLI banner to point to the new GitHub docs URL.
- dd4abb8: Generated `$`-arg types now include a `version` property. For versioned specs the property is a string literal (e.g. `version: "v3"`); for unversioned specs it is `never` (omitted at runtime by `OmitValueWhenNever`).

## 2.10.0

### Minor Changes

- 43b0e34: The type system no longer allows responses constructed without $.response

### Patch Changes

- 68b2c8f: Fix: query parameters of type object with exploded form style (the OpenAPI default) are now properly supported. The request validator no longer falsely reports required object parameters as missing when their properties are sent as individual query params (e.g. `?page=0&size=100`). The handler receives the object assembled under the parameter name (`$.query.pageable`) rather than only the flat individual keys.

## 2.9.0

### Minor Changes

- ffc7d53: Add `ApiRunner` class in `src/api-runner.ts` that encapsulates the creation and lifecycle management of all Counterfact sub-systems (Registry, ContextRegistry, ScenarioRegistry, ScenarioFileGenerator, CodeGenerator, Dispatcher, Transpiler, ModuleLoader, and OpenApiDocument) for a single API specification.

  Each sub-system is exposed as a public property. The class provides four composite methods — `generate()`, `load()`, `watch()`, and `stopWatching()` — that coordinate across multiple sub-systems based on the supplied configuration. Use the static async `ApiRunner.create(config)` factory method to construct an instance.

  `counterfact()` in `app.ts` now uses `ApiRunner` internally.

- a6bb5bc: Add support for multiple API specifications via `ApiRunner`.
  - `ApiRunner.create(config, group?)` now accepts an optional `group` string (default `""`) that places generated code in a subdirectory of `config.basePath`.
  - `ApiRunner` exposes `group` as a public readonly property and `subdirectory` as a computed getter (returns `""` when group is empty, or `"/${group}"`).
  - `CodeGenerator` receives `config.basePath + runner.subdirectory` so each spec's generated files land in the right subdirectory.
  - `createKoaApp` now accepts `runners: ApiRunner[]` (an array) instead of a single `runner`. It loops over all runners to mount per-spec OpenAPI document, Swagger UI, Admin API, and route-dispatching middleware.
  - `counterfact()` accepts an optional `specs: SpecConfig[]` second argument (each entry has `source`, `prefix`, and `group`). When omitted, a single spec is derived from `config.openApiPath` and `config.prefix` for full backward compatibility. The REPL is configured using the first spec's runner.
  - The `spec` key in `counterfact.yaml` can now be a single `{source, prefix, group}` object or an array of such objects to configure multiple APIs from the config file.

- 26e00eb: Add `openApiPath` and `prefix` as public readonly properties on `ApiRunner`.

  Refactor `createKoaApp` to accept `runner: ApiRunner` (providing the dispatcher, registry, context registry, OpenAPI path, and route prefix) instead of a `config: Config` monolith plus separate sub-system refs. All other config fields used by `createKoaApp` are now explicit named arguments, laying the groundwork for passing multiple runners to `createKoaApp` in the future.

### Patch Changes

- aa23b79: Support `.scenario <group> <path>` in multi-API REPL sessions while preserving single-runner syntax.
- d0dff90: Warn and skip loading context modules when they fail to import, including syntax errors in \_.context files.
- 75938e3: Prefer OpenAPI route paths for REPL tab completion and refactor completer lookups into focused helpers.
- 7a8c0b6: Move MSW (Mock Service Worker) code out of `app.ts` into a dedicated `src/msw.ts` module. The `MockRequest` type, `handleMswRequest`, and `createMswHandlers` are still re-exported from `app.ts` for backward compatibility. Tests for these functions have been moved to `test/msw.test.ts`.
- 4894f18: Organized Koa middleware into a dedicated `src/server/web-server/` directory. Each middleware constructor now takes its path prefix as the first argument, making `createKoaApp` easier to read at a glance. `openapiMiddleware` simplified to handle a single path only.
- 3aa8416: Expose grouped REPL context and routes for multi-API runners, and require non-empty unique group names when configuring multiple APIs.
- b270516: Move CLI logic from bin/counterfact.js into src/cli/ as TypeScript modules
- a3d16ab: Update REPL `.scenario` tab completion to suggest groups first in multi-API mode and group-scoped scenarios after selection.

## 2.8.1

### Patch Changes

- 0b32088: Use `Pick<Config, ...>` in function signatures to declare only the config keys each function actually uses. This improves readability and makes each function's dependencies explicit.

## 2.8.0

### Minor Changes

- c6e0625: Add startup scenario: export a function named `startup` from `scenarios/index.ts` and it will run automatically when the server initializes, right before the REPL starts. Use it to seed dummy data so the server is immediately useful without any manual REPL commands. If `startup` is not exported, the server starts normally with no error.
- a0cbfcc: `createKoaApp()` now accepts named parameters via destructuring (`{ config, dispatcher, registry, contextRegistry }`) and creates `routesMiddleware` and `adminApiMiddleware` internally. `counterfact()` no longer returns `routesMiddleware`.
- ae11a87: Refactor `OpenApiDocument` from a plain interface into a class.

  `OpenApiDocument` now extends `EventTarget` and manages its own lifecycle:
  - `new OpenApiDocument(source)` — create an instance pointing at a local path or URL
  - `await document.load()` — read and parse the file, populating `paths`, `basePath`, and `produces`
  - `await document.watch()` — start watching the source file; dispatches a `"reload"` event whenever the file changes on disk
  - `await document.stopWatching()` — stop the file watcher

  The separate `OpenApiWatcher` class has been removed; its behaviour is now built into `OpenApiDocument`.

- 687f8fc: Remove the built-in GUI client (dashboard and RapiDoc pages) from src/client and the Handlebars dependency. The Swagger UI at /counterfact/swagger remains available. Navigating to /counterfact now redirects to /counterfact/swagger.
- 55ee5e2: Export `ContextArgs` type from generated `types/_.context.ts` so that `_.context.ts` files can strongly type the `loadContext` and `readJson` parameters received in the Context constructor. The default `_.context.ts` template now imports and uses `ContextArgs`.

### Patch Changes

- 145c7f4: Add `toForwardSlashPath` utility function and `ForwardSlashPath` branded type. All path normalization that previously used inline `.replaceAll("\\", "/")` now goes through this single, centralized function, making Windows path handling easier to find and reason about.
- e0414c7: Add JSDoc comments throughout the codebase, covering all major classes, functions, and interfaces in `src/server/`, `src/typescript-generator/`, `src/repl/`, and `src/util/`.
- ea5b3e9: Make the hexagon in the REPL prompt the same shade of blue as the logo (#0071b5).
- c047a4d: Refactor: extract a `ScenarioFileGenerator` class that encapsulates `writeScenarioContextType` and `writeDefaultScenariosIndex`, complete with its own file-system watcher for the `routes/` directory. `app.ts` now calls `ScenarioFileGenerator` directly instead of hooking into `contextRegistry` events.
- 919fd3c: Fix Jest worker process failing to exit gracefully by closing REPL servers after each test in the repl test suite.
- 688fb84: Fix TypeError when an OpenAPI Path Item Object contains non-HTTP-verb fields such as `summary`, `description`, `servers`, or `parameters`. These fields are now correctly ignored during code generation instead of being treated as operations.
- ca38a27: Moved `openapi-example.yaml` from the repository root into `test/fixtures/openapi-example.yaml` and expanded it with many OpenAPI edge cases: CRUD operations on `/users` and `/users/{userId}`, polymorphic events via `oneOf`/`allOf`/`discriminator`, nullable fields, enum types, integer formats, file upload via `multipart/form-data`, cookie parameters, deprecated endpoints, multiple response content types, a no-body `204` health-check endpoint, and free-form `additionalProperties` objects.
- 8834b1d: Refactor `createKoaApp()` to accept `adminApiMiddleware` as a parameter instead of constructing it internally. Rename the `koaMiddleware` parameter and export to `routesMiddleware`.
- 51e3cb1: Refactor docs information architecture: `docs/usage.md` is now a central hub page linking to individual feature pages under `docs/features/`, and pattern pages are consolidated under `docs/patterns/index.md`.
- f97e8a7: Refactor `openapiMiddleware` to accept an array of `{ path, baseUrl, id }` document descriptors. When the array contains a single entry the document is still served at `/counterfact/openapi` (backward-compatible). When multiple entries are provided each document is served at `/counterfact/openapi/{id}`.
- b26617e: Replaced the five-minute walkthrough README with a concise, confident two-paragraph introduction. Added ten README variants under `docs/readme-variants/` for the team to review and choose from.
- e4e8757: Rename the `.apply` REPL command to `.scenario`. Update all references in code, tests, and documentation.

## 2.7.0

### Minor Changes

- 0043b20: Add support for a `counterfact.yaml` config file. All CLI options can now be specified in a `counterfact.yaml` file in the current working directory. Command-line options always take precedence over config file settings. Use `--config <path>` to load a config file from a non-default location.
- 2cbd0d5: Add .empty() method to response builder for responses with no body
- 965dc4e: Add `.apply` REPL dot-command (Approach 1: Minimalist Function Injection).

  The `.apply` command lets you run scenario scripts from the REPL prompt without leaving the terminal. A scenario is a plain TypeScript (or JavaScript) file that exports named functions. Each function receives an `ApplyContext` object with `{ context, loadContext, routes, route }` and can freely read or mutate state.

  **Path resolution:**

  | Command              | File                   | Function |
  | -------------------- | ---------------------- | -------- |
  | `.apply foo`         | `scenarios/index.ts`   | `foo`    |
  | `.apply foo/bar`     | `scenarios/foo.ts`     | `bar`    |
  | `.apply foo/bar/baz` | `scenarios/foo/bar.ts` | `baz`    |

  The `ApplyContext` type is written to `types/apply-context.ts` during code generation.

- a356bdf: Validate response headers at runtime and report type errors as `response-type-error` HTTP headers (one per error, multiple headers with the same name). Use --no-validate-response to disable.

### Patch Changes

- 54b866c: add docs/usage-patterns.md documenting seven usage patterns: explore a new API, simulate failures and edge cases, mock APIs with dummy data, fast sandbox for agentic coding, hybrid proxy, API reference implementation, and executable spec
- 6e0655b: fix type error when returning a response with no body (e.g. `$.response[200]` or `$.response[404]` in routes where the spec defines no response body)
- 754dbbd: add two new usage pattern docs: Automated Integration Tests (programmatic API in test suites) and Custom Middleware (\_.middleware.ts for cross-cutting concerns); propose three future patterns as GitHub issues: Record and Replay, Webhook Simulation, and Persistent State
- f9a9790: Refactor `src/counterfact-types/` so that each type lives in its own file with a JSDoc comment explaining its purpose. The `index.ts` now re-exports all types from the individual files. This is an internal refactor with no change to the public API.
- 6d50ae6: Updated dependency `ajv` to `8.18.0`.
- fa25ec3: Updated dependency `@swc/core` to `1.15.24`.
- cbab929: Updated dependency `eslint` to `10.2.0`.
- 9c5fc1d: Replace deprecated `unescape()` with `decodeURIComponent()` wrapped in a try/catch in `requirement.ts`. This avoids use of the deprecated global function while preserving the behavior of returning invalid percent-encoded sequences unchanged.
- 323cf1c: Revised documentation for coherence: added table of contents to usage, reference, and FAQ pages; added "See also" sections to pages that were missing them; moved the usage guide link from the README footer into the "Go deeper" table.

## 2.6.0

### Minor Changes

- 3b0334a: Add JSDoc comment generation for types from OpenAPI metadata

  Generated TypeScript types now include inline JSDoc comments derived from the OpenAPI spec:
  - Schema-level JSDoc from `description`/`summary`
  - Property-level JSDoc including `description`, `@example`, `@default`, `@format`, and `@deprecated`
  - Operation-level JSDoc from operation `summary`/`description`

  This improves IDE hover documentation and AI-assisted development workflows.

- a3b24f0: Add request validation against the OpenAPI spec. Incoming requests are now validated by default — missing required query parameters, missing required headers, and request bodies that do not match the declared schema all result in a 400 response with a descriptive error message. Validation can be disabled with the `--no-validate-request` CLI flag.
- 3c5c284: Add lightweight telemetry using PostHog to track usage of Counterfact. Fires a single `counterfact_started` event on startup. Telemetry is disabled by default before May 1, 2026, disabled in CI, and can be controlled with the `COUNTERFACT_TELEMETRY_DISABLED` environment variable. A one-time warning is shown before the rollout date.
- 6c9e30f: Add REPL-native request builder (`route()`) with fluent API, OpenAPI introspection, and autocomplete support.

  The new `route()` function is available in the REPL and allows users to discover, construct, and execute API requests interactively:

  ```js
  const pet = route("/pet/{petId}").method("get").path({ petId: 1 });

  await pet.send();
  ```

  Key capabilities:
  - Fluent, immutable builder API (`.method()`, `.path()`, `.query()`, `.headers()`, `.body()`)
  - OpenAPI-backed introspection via `.help()`, `.ready()`, and `.missing()`
  - Actionable feedback when required parameters are absent
  - Custom REPL display showing parameter status
  - Autocomplete for `route("` in addition to existing `client.*` patterns

### Patch Changes

- 7a89d27: Refactor internal plain objects to Maps where appropriate:
  - `Directory.directories` and `Directory.files` in `module-tree.ts` are now `Map<string, Directory>` and `Map<string, File>`
  - `ParameterTypes` inner types in `dispatcher.ts` are now `Map<string, string>`
  - `castParameters` in `registry.ts` now accepts `Map<string, string>` for parameter types
- 5b7d8b3: Improve error messages for malformed or missing OpenAPI specs. Instead of showing a JavaScript stack trace, Counterfact now displays a clear, actionable message that includes the spec path and the underlying reason for the failure.
- ff2ba80: Auto-detect TypeScript native runtime support (tsx, ts-node, node --experimental-strip-types) instead of requiring a --use-tsx flag

## 2.5.1

### Patch Changes

- a10ac3d: Convert remaining JavaScript source files and tests to TypeScript with proper types

## 2.5.0

### Minor Changes

- f440a20: Display the current version on startup and warn when a newer version is available on npm. The version check runs non-blocking in the background after the server starts, and can be suppressed with `--no-update-check` or by setting the `CI` environment variable.

### Patch Changes

- cdb4c42: Fix import path in generated route handler files when the OpenAPI path contains a colon (e.g. `/stuff:action`). Previously, the import statement used a literal `:` but the type file was written to disk with the Unicode ratio symbol `∶` (U+2236), causing TypeScript to fail to resolve the type and fall back to `any`.
- eb65932: Fix `Access-Control-Allow-Methods` CORS header to reflect only the HTTP methods actually implemented by the route handler, instead of hardcoding `GET,HEAD,PUT,POST,DELETE,PATCH` for every route.
- d522f6f: Fix crash when a route file is deleted while the server is running. Previously, the file-watch handler would attempt to re-import the deleted file after removing it from the registry, causing a `TypeError`. Now the handler returns immediately after processing the `unlink` event.
- d306720: Fix crash when a route file has a syntax error. Previously, Counterfact would crash with an unhandled promise rejection when a CommonJS route file had a syntax error. Now the server stays running and requests to that route return a 500 response with a message indicating which file has the error.
- 6ca6998: Fix request body parsing: `RawHttpClient` now automatically sets `Content-Type: application/json` when the body is an object, so `$.body` is populated correctly in route handlers.
- df8abcf: Fix TypeError when a response content entry has no schema defined. Previously, the TypeScript type generator would crash with `TypeError: Cannot read properties of undefined (reading 'data')` and emit an empty error comment type. Now it gracefully falls back to `unknown` for the body type.
- 37dec24: Updated dependency `koa` to `3.2.0`.
- a1973c7: Updated dependency `lodash` to `4.18.1`.

## 2.4.0

### Minor Changes

- cb931d6: When multiple wildcard route handlers exist at the same path level (e.g. `/{x}` and `/{y}` as siblings), Counterfact now:
  1. Logs an error to stderr at load time listing the conflicting wildcard names.
  2. Returns an HTTP 500 response when a request could be routed to two or more handlers due to the ambiguity.

- 0a3039b: Add support for binary data in responses. Route handlers can now return binary content using the new `binary()` method on the response builder, which accepts a `Buffer` or a base64-encoded string. OpenAPI schemas with `format: "binary"` (v3) or `type: "file"` (v2) now generate `Buffer | string` TypeScript types.
- d53f4c3: Break REPL out of `counterfact()` and expose it as a callable `startRepl()` on the returned object. This enables programmatic usage (e.g. from Playwright tests) without automatically starting an interactive terminal session.

  ```ts
  import { counterfact } from "counterfact";

  const { contextRegistry, start, startRepl } = await counterfact(config);
  await start(config);

  // Manipulate server state directly from test code:
  const rootContext = contextRegistry.find("/");
  rootContext.passwordResponse = "expired";
  ```

  The CLI (`bin/counterfact.js`) now explicitly calls `startRepl()` when `--repl` is passed, preserving existing behaviour.

- 861c4db: Add route autocomplete to REPL for `client.<method>("...")` patterns.

  When typing `client.get("/p` in the REPL and pressing Tab, the REPL now suggests available routes (e.g. `/pets`, `/pets/{petId}`) derived from the route registry.

  This works for all HTTP methods: `get`, `post`, `put`, `patch`, and `delete`.

- 1e4d5cf: Add chainable `$.response.cookie()` helper for setting response cookies.

  Route handlers can now set one or more cookies without manually building `Set-Cookie` header strings:

  ```ts
  return $.response[200]
    .cookie("sessionId", "abc123", {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 3600,
    })
    .cookie("theme", "dark")
    .json({ ok: true });
  ```

  Supported options: `path`, `domain`, `maxAge`, `expires`, `httpOnly`, `secure`, `sameSite`.

### Patch Changes

- 578faab: Fix REPL tab completion for built-in Node.js completions (e.g. `context.<Tab>`).

  The custom route completer previously replaced Node's built-in REPL completer entirely, breaking property completion for objects like `context` and `client`. The completer now delegates to the built-in completer when the input doesn't match the `client.<method>("...")` pattern.

- 76d3103: Updated dependency `json-schema-faker` to `0.6.0`.
- 4229034: Updated dependency `eslint` to `10.0.3`.
- 635071c: Updated dependency `eslint-plugin-jest` to `29.15.1`.
- ff36c53: Updated dependency `handlebars` to `4.7.9`.
- 9e2b147: Updated dependency `typescript` to `6.0.2`.
- 7f9ce73: Updated dependency `@swc/core` to `1.15.21`.
- a7a56a2: Updated dependency `eslint` to `10.1.0`.

## 2.3.0

### Minor Changes

- 2fc3033: Added `--prune` option to remove route files that no longer exist in the OpenAPI spec.

  When an OpenAPI spec renames a path parameter (e.g. `/pet/{id}/update/{Name}` → `/pet/{id}/update/{nickname}`), running without `--prune` leaves the old file in place alongside the newly generated one, causing wildcard ambiguity in route matching. The new flag cleans up defunct route files before generation runs.

  ```sh
  npx counterfact openapi.yaml ./out --generate --prune
  ```

  Context files (`_.context.ts`) and empty directories are handled correctly — context files are never pruned, and any directories left empty after pruning are removed automatically.

### Patch Changes

- eb72148: Add --spec flag as alternative to positional OpenAPI argument
- 79b4936: fixed a regression causing all 200 responses to be just "ok"
- 9a8dc4a: Add utility function for loading JSON files
- 86c4460: Updated dependency `@types/koa` to `3.0.2`.
- 1d08f75: Fill in required response headers in `random()`. When an OpenAPI response definition marks a header as `required: true`, the `random()` function now automatically generates a value for that header using the header's schema. Headers that are already set are not overwritten.

## 2.2.1

### Patch Changes

- 304cbfe: Add `example(name)` method to response builder for selecting named OpenAPI examples

  Developers can now select a specific named example from the OpenAPI specification using the strongly-typed `example()` method on a response builder:

  ```ts
  return $.response[200].example("namedExample1");
  ```

  The method is fully type-safe: TypeScript will autocomplete the example names defined in the OpenAPI document and report a type error if an unknown name is used.

  Example names are collected from the `examples` field of each media type in the response content (OpenAPI 3.x). The method can be chained with other response builder methods:

  ```ts
  return $.response[200]
    .example("namedExample1")
    .header("some-header", "some-value");
  ```

## 2.2.0

### Minor Changes

- 008f133: Admin API and Agent Skill
- 23b219b: format JSON in HTTP responses for readability

### Patch Changes

- c92f975: Fixed Midleware matching all routes is not executed #1515
- 86f1de2: Return HTTP 405 (Method Not Allowed) with an `Allow` header when the requested path is registered but the HTTP method has no handler. Previously these requests returned 404, making it impossible to distinguish "path not found" from "method not allowed".

## 2.1.0

### Minor Changes

- ca69418: adds a notice linking to important discussion: https://github.com/pmcelhaney/counterfact/discussions/1527

## 2.0.1

### Patch Changes

- 3a7046b: Sanitize `operationId` values before using them as TypeScript identifiers in generated code.

  Previously, any `operationId` from an OpenAPI spec was used verbatim, which could produce invalid TypeScript when the value contained hyphens, dots, spaces, or other characters not permitted in identifiers. The value is now converted to camelCase (e.g. `get-user-profile` → `getUserProfile`) and any remaining invalid characters are stripped.

## 2.0.0

### Major Changes

- 56ddbfe: BREAKING: Updates route types to use operationId for more explicit route types and operation types.
  Why: Presently the routes generated from the OpenApi specification all use the same exported type of HTTP*{method} such as HTTP_GET and HTTP_POST. When you open those types, the path parameters, query parameters and headers are just inline types in the parent exported class. Some of our users desired the inline types to be explicit so that they can use the generated query types in other places. Our first change was just to add explicit types to the query parameters, but in working through the change it made more sense to go ahead and also add types for the path parameters and headers. Then since those new types will attempt to use the operationId from the spec if it is available, it made sense to make the entire route type more unique to that operationId instead of all the routes using HTTP_GET, HTTP_POST, HTTP_DELETE, etc.
  What you need to do: On launch Counterfact will run a migration script to migrate all your existing routes to the new types. You will need to pay attention to the output after your first run to be sure the upgrade was correct. In the unlikely event that an end user has other places in their code where they directly reference the HTTP* types those will need to be manually updated.

### Patch Changes

- e82c2ce: Fix incorrect required property type generation in schema-type-coder

## 1.6.0

### Minor Changes

- 70b2855: Added explicit parameter type exports for query parameters, path parameters, and headers. Operation types now export separate named types (e.g., `findPetsByStatus_Query`, `getPetById_Path`, `authenticate_Headers`) when parameters exist and use the operationId from your OpenAPI specification. These types can be imported and reused elsewhere in your code. The main operation types (HTTP_GET, HTTP_POST, etc.) remain unchanged for backward compatibility.

  Example:

  ```typescript
  import type {
    HTTP_GET,
    findPetsByStatus_Query,
  } from "./types/paths/pet.types.ts";

  // Use the query type elsewhere
  function validateQuery(query: findPetsByStatus_Query) {
    // ...
  }
  ```

## 1.5.0

### Minor Changes

- 5b52a18: make operation methods like GET() and POST() async
- da0c55e: Add a $.delay() utility for simulating slow responses (#720)
- 8349ae6: add a client object to the REPL for quickly sending HTTP requests

## 1.4.9

### Patch Changes

- df64c5a: feat: Speed up by using regex replace instead of recast (thanks [jrunning](https://github.com/jrunning)!)
- c4e0c23: revert change in #1372 which broke type shortcuts like .json(), .html(), etc.

## 1.4.8

### Patch Changes

- e06b36a: Security update for js-yaml

## 1.4.7

### Patch Changes

- 56e0c54: better description in package.json

## 1.4.6

### Patch Changes

- 6d25133: fix an issue with proxy where headers are mangled

## 1.4.5

### Patch Changes

- 8f0d2d2: fix for Windows when a path contains a colon (:), resolves #1381

## 1.4.4

### Patch Changes

- f760bec: fix an issue where proxying to an HTTPS target does not work

## 1.4.3

### Patch Changes

- e8e6e6d: fix error with $.proxy() when making a GET request

## 1.4.2

### Patch Changes

- df23b2e: MaybeShortcut for content type is too strict #1370 -- thanks @ihor-rud!

## 1.4.1

### Patch Changes

- 12f22fd: Add buildCache CLI option

## 1.4.0

### Minor Changes

- d2f02bb: Add Mock Service Worker handler capability

### Patch Changes

- 9cde046: fix to buildMatch in module-tree

## 1.3.0

### Minor Changes

- b69d508: added extensibility via middleware

## 1.2.0

### Minor Changes

- 800d03c: Add alwaysFakeOptionals option

## 1.1.7

### Patch Changes

- 813ecec: follow $refs in parameters (fixes #1105)
- 3b4c9ea: work-around for URL-encoding in path names (#1083)

## 1.1.6

### Patch Changes

- af31a7c: fix types: $.header should be $.headers (#1160)

## 1.1.5

### Patch Changes

- 0a9df8f: also cast numbers (non-integers) and booleans to the right types at runtime
- 2d229c6: correct runtime type of parameters for Swagger v2 (fixes #1116)

## 1.1.4

### Patch Changes

- 06bf54d: fixed an issue where $refs were not followed (#1089)

## 1.1.3

### Patch Changes

- 707a0ec: Updates JSONSchemaFaker to have the fillProperties option false so it will not make up fake object properties

## 1.1.2

### Patch Changes

- b5578b5: fix vscode:// links on Windows (#1058)

## 1.1.1

### Patch Changes

- 1af9ec9: Fixes logic in module-tree when a path has multiple wildcard children at the same position

## 1.1.0

### Minor Changes

- c586ab8: minor change to REPL: if no action-related argument is passed (--generate, --watch, --serve, --repl), do all of the actions
- e4e1009: If a path is defined at the root (/) it's mapped to index.ts

## 1.0.2

### Patch Changes

- 2748fa2: fix: request body type is not found in OpenAPI 2 when consumes is in the root

## 1.0.1

### Patch Changes

- fcc9682: support arrays in JSON schema type property ([#1005](https://github.com/pmcelhaney/counterfact/issues/1005))

## 1.0.0

### Major Changes

- e2f8ac8: Version 1.0!

### Patch Changes

- e2f8ac8: replaced koa-proxy with koa-proxies to get rid of a deprecation warning (as it turns out, koa-proxies had a different deprecation, but I was able to fix it with patch-package; unfortunately none of the alternatives seem to be currently maintained)

## 0.46.0

### Minor Changes

- 48a0c78: ability at runtime for a context object to access other context objects
- c45fcba: New logo! It's not perfect, but the best I can do by myself. If you have graphic design skills, I could use some help cleaning it up.

## 0.45.2

### Patch Changes

- 33ccdbf: Update context-registry find logic for bug with mixed path casing

## 0.45.1

### Patch Changes

- 4339e42: Fix paths to routes migration

## 0.45.0

### Minor Changes

- 0bcf083: fix argument type for .json() (third time's a charm?)

## 0.44.0

### Minor Changes

- 11518ab: **New file structure** - In preparation for the 1.0 release, `paths` has moved to `routes`; `path-types` and `components` are now under `types`. Counterfact will automatically migrate your code for you. We don't like making disruptive changes like this; this will be the last one for the foreseeable future.

## 0.43.2

### Patch Changes

- b09fb59: fixed the type system to address that fact that json() handles multiple content types

## 0.43.1

### Patch Changes

- 9e285a5: reverted type change for .json() -- it had unintended consequences

## 0.43.0

### Minor Changes

- 425e893: turn the proxy on or off for individual paths
- 4fed190: expand the .json() shortcut to include variations of JSON and XML content types

## 0.42.1

### Patch Changes

- 88adb61: fixes an issue where imports without a file extension were not transpiled properly

## 0.42.0

### Minor Changes

- e355b66: Add command line options for granular control of the different parts of CF

## 0.41.1

### Patch Changes

- ab15645: fix #898 hot reloading broken due to cache issues

## 0.41.0

### Minor Changes

- 46bd016: option to run Counterfact without OpenAPI (#834)

### Patch Changes

- 1f44f3d: fixed #721: .proxy on / .proxy off commands in REPL have no effect

## 0.40.2

### Patch Changes

- b731a44: fix invalid TypeScript generated for recursive types

## 0.40.1

### Patch Changes

- a5a728a: delete the .cache directory at startup so old leftover files don't make trouble

## 0.40.0

### Minor Changes

- 678c51b: when a file is changed, all files on which it depends are hot-reloaded (fixes [#835](https://github.com/pmcelhaney/counterfact/issues/835))
- bb0a11c: performance fix that should significantly reduce startup time

### Patch Changes

- 5503a8e: a lot of refactoring of the code that loads modules
- ef57997: fixed: make --prefix work with Swagger

## 0.39.1

### Patch Changes

- cb1e12b: move patch-package to dependencies so it won't mess up install

## 0.39.0

### Minor Changes

- 1f7bfb9: support for basic auth ($.auth.username and $.auth.password)

### Patch Changes

- d0f6f5a: Updates dispatcher class to ignore case when matching paths
- c4e5ca0: make $ref work everywhere, not just inside schemas (#838)
- d00f6d7: Update usage docs for installing Counterfact as a dependency

## 0.38.3

### Patch Changes

- 49733d6: configure JSONSchemaFaker to not fail on invalid types

## 0.38.2

### Patch Changes

- 729a8e1: added an announcement about impeding 1.0 release

## 0.38.1

### Patch Changes

- b3ab833: fix a type checking issue where the response type has no headers or content
- 30440ae: fixed an edge case with types when the response type has some optional headers

## 0.38.0

### Minor Changes

- 9e7923c: strengthen the return type of an operation (the return value of GET(), POST(), etc.)
- f4f377e: useless properties (like $.query when there are no query parameters) are now excluded from types
- b888e11: added a $.x object which is the same as $ but less type safe

## 0.37.2

### Patch Changes

- 7f70c2c: added a comment to the top of files under types/paths which links to an [FAQ on generated code](https://github.com/pmcelhaney/counterfact/blob/main/docs/faq-generated-code.md) -- thanks @ingovals for the [nudge](https://github.com/pmcelhaney/counterfact/issues/787)
- 7b4bdc2: fixed [#788](https://github.com/pmcelhaney/counterfact/issues/788): On Windows, the import field from types/paths to context gets wrong slashes while others are fine
- 9601b20: Allows Counterfact to handle requests that contain the OpenApi basePath

## 0.37.1

### Patch Changes

- 7e66fba: fix issue where hot reload did not work unless the code is in a package with type: module"
- 5742050: exit gracefully if running Node < 17

## 0.37.0

### Minor Changes

- f1c360e: Node >= 17 is now required
- c62b113: If a property is changed in \_.context.ts it will override runtime changes (See [#747](https://github.com/pmcelhaney/counterfact/issues/747)).

### Patch Changes

- ef4b6b3: fix an issue in which a file which is essential for type safety was not created (types.d.ts)
- 317fbaa: Fixed and simplified the way `\_.context.ts` files work.
  - it's no longer necessary to have a `_.context.ts` file in every directory, only the ones where you want to establish a new context
  - removed the need for `export type ContextType`

## 0.36.0

### Minor Changes

- 6460017: minor breaking change: `$.context.ts` is now `_.context.ts` and exports a class named Context

  See https://github.com/pmcelhaney/counterfact/blob/main/docs/context-change.md

### Patch Changes

- 8f028d5: CodeGenerator#watch() now waits until Chokidar completes its initial scan before resolving

## 0.35.0

### Minor Changes

- 479da6b: transpile TypeScript code to ES2022
- 8ab35b9: emit either CommonJS or ESM files depending on whether there's a package.json with type: module

  This change makes it possible to create modules that are imported into files in the paths directory.

## 0.34.2

### Patch Changes

- 0610da9: Fix issue 703: Endpoint with trailing slash

## 0.34.1

### Patch Changes

- c000cfc: Fixed: a handler function (GET(), PUT(), etc) should always return a response, even if that response is just a status code. If the handler doesn't return, the server will response with a 500 error.
- 4cdcb2d: fix: the optional flag for a parameter was inside quotes, making it part of the name rather than TypeScript syntax

## 0.34.0

### Minor Changes

- 47374ee: Partial support for XML (if anyone still uses XML). See https://swagger.io/docs/specification/data-models/representing-xml/
- 2366b50: Removed link to the dashboard / admin console because it's not really useful yet.
- 5c6cce9: Until now the dashboard hasn't gotten much attention. Added a logo and took some baby steps toward the planned design. https://excalidraw.com/#json=THGkyuKCGr_69fFqUrghd,ecIPAvDtoAOajwZ9G4m3sg

### Patch Changes

- 5c6cce9: fix links to open in VSCode

## 0.33.0

### Minor Changes

- 93d7607: added a ⬣> to the prompt to make it look more distinguished
- 960105a: just for fun, the tagline when the CLI starts is different every time you run it

### Patch Changes

- cf203d7: ignore the HTTP accept header if the response has no body

## 0.32.0

### Minor Changes

- 25933c2: fix an issue where the types.d.ts file was not copied over

## 0.31.0

### Minor Changes

- 24d96c3: created a new intro banner for the CLI

### Patch Changes

- 88cebcd: fixed an issue where if there was a directory and file with the same name, one would shadow the other

## 0.30.0

### Minor Changes

- 0dc11ea: added a --prefix option to specify prefix from which routes are served (e.g. /api/v1)

### Patch Changes

- 4de94f0: Update dependency @types/jest to v29.5.7
- 5f8e97b: chore(deps): update dependency @types/jest to v29.5.8

## 0.29.0

### Minor Changes

- 0069e9b: The list of routes on on the dashboard (http://localhost:3100/counterfact) is now determined on the fly
- 0069e9b: Regenerate code if the OpenAPI file changes while Counterfact is running
- f89691a: configure json-schema-faker to create between 0 and 20 items when it generates an array

## 0.28.0

### Minor Changes

- 33d05f9: configure json-schema-aker to create between 0 and 20 items when it generates an array

## 0.27.1

### Patch Changes

- 7eba726: got a little carried away with typeof; it's needed for the instance, not the class

## 0.27.0

### Minor Changes

- 836b61d: Fixed an issue where the context object wasn't working as expected.

  BREAKING CHANGE:
  - the main $.context.ts file needs an extra line: `export type ContextType = Context;`
  - $.context.ts files below the root need to change to `export type { ContextType } from "../$.context";`
  - if you modified any of the $.context.ts files below the root, treat the first bullet applies

  When you run Counterfact, it will try to make these changes for you, so ideally you won't have to worry about it.

## 0.26.3

### Patch Changes

- 5f02963: Fixes issue #593 where custom response headers were not being set

## 0.26.2

### Patch Changes

- 9d7bc5c: Fixes issue #585 where dispatcher.ts needs to use the matchedPath when calling the contextRegistry.find method

## 0.26.1

### Patch Changes

- dd0aecb: remove postinstall script that was preventing counterfact from installing

## 0.26.0

### Minor Changes

- 61ba2c9: the server code has been converted to TypeScript -- let me know if something stopped working
- 28d21f8: put generated JS code under a .cache directory and add that directory to .gitignore
- 61ba2c9: fix for OpenAPI 3 examples, which weren't read correctly (hardly anyone uses them)

## 0.25.5

### Patch Changes

- 8d86f34: make paths in URLs case-insensitive (http://localhost:3100/FOO is the same as http://localhost:3100/foo)
- f60874f: fix a few edge cases found when running against Github's extensive OpenAPI description: https://github.com/github/rest-api-description

## 0.25.4

### Patch Changes

- 7f2e19e: fixed an issue in which routes on the start page weren't rendered correctly in Windows

## 0.25.3

### Patch Changes

- 02676a8: Fix typescript-generator importStatements logic for relative paths

## 0.25.2

### Patch Changes

- 5523d0f: fixed another bug caused by backslashes in Windows

## 0.25.1

### Patch Changes

- 226ce37: fixed a couple more issues in Windows

## 0.25.0

### Minor Changes

- 5a9f40a: added a bunch more debug logging
- fix Windows issue where "http://" gets changed to "http:/" and as a result the app hangs

## 0.24.0

### Minor Changes

- e1bbb42: added a bit of debug logging (use environment variable DEBUG=counterfact to see it)
- 1ea478a: remove the dependency on ts-node -- path files are now compiled with Typescript and output to a paths-js directory

## 0.23.0

### Minor Changes

- 8ef5f41: Windows support! (maybe -- I don't have a Windows machine so I can't test directly)

## 0.22.0

### Minor Changes

- 4dcfa06: add CORS headers to support local development (Thanks, [dethell-jh](https://github.com/dethell-jh)!)

### Patch Changes

- dec64f4: Add CORS headers

## 0.21.3

### Patch Changes

- 1d13668: fix an issue where the random() function doesn't recognize it should use OpenAPI2

## 0.21.2

### Patch Changes

- 9ca754f: fix another bug where OpenAPI2 puts the produces proprty in the root

## 0.21.1

### Patch Changes

- 65f081b: fix error when the produces content type is defined at the root

## 0.21.0

### Minor Changes

- 9e0e4d3: it's Friday ¯\_(ツ)\_/¯

## 0.20.6

### Patch Changes

- d975833: fix an issue where ts-node was not being used, which basically broke everything

## 0.20.5

### Patch Changes

- 7d05529: fix $.proxy() -- it's better but still experimental

## 0.20.4

### Patch Changes

- 74c98aa: Fix: Found an error when headers name contains `-` (thanks [@hireza](https://github.com/hireza)!)

## 0.20.3

### Patch Changes

- d2a3023: fix issues which made --proxy-url completely broken

## 0.20.2

### Patch Changes

- 120eb52: fixes an issue where files may not be treated as ESM

## 0.20.1

### Patch Changes

- bb8f5f4: fix an issue causing all endpoints to return 404

## 0.20.0

### Minor Changes

- 3c78a07: support for enum values in schemas

### Patch Changes

- b2bf1db: fix duplicate imports of Context object
- 0f4ead6: don't import HTTPStatusCode if not needed
- 8e4410c: redirect /counterfact to counterfact/

## 0.19.1

### Patch Changes

- ab730a8: fix an issue where top-level produces in OpenAPI 2 was not working

## 0.19.0

### Minor Changes

- 196f7f4: new `--proxyURL <url>` CLI option and `.proxy [on|off]` command in the REPL

## 0.18.0

### Minor Changes

- 1244b6e: support for allOf, anyOf, oneOf, and not

### Patch Changes

- 1d360bd: OpenAPI 2 -- fall back to top-level produces and consumes

## 0.17.0

### Minor Changes

- 052db18: requires ts-node to be installed globally (for now)

## 0.16.0

### Minor Changes

- b99a1ed: fault tolerance: the server will not crash due to a syntax error
- b99a1ed: run TypeScript directly via ts-node loader instead of putting JS files on disk

## 0.15.1

### Patch Changes

- b7509d9: fix an issue where importing from $.context.ts did not work

## 0.15.0

### Minor Changes

- 78c0c31: return $.proxy(url) to proxy to another server
- 6bf3d42: $context.ts -> $.context.ts
- 7c2893a: change rapidoc configuration to show paths in the nav bar
- 033c067: new landing page with links to Rapidoc and Swagger UI
- 6bf3d42: improve and document the REPL

### Patch Changes

- a2d6bf0: always start the server regardless of which command line options are present
- 4a96dfa: fix crash when a path is not found

## 0.14.0

### Minor Changes

- b177d1d: rebuilt (but very rough) landing page using rapidoc

## 0.13.3

### Patch Changes

- 9e457bd: Add OpenApi2 host property support

## 0.13.2

### Patch Changes

- 8f472c9: change the way JSONSchemaFaker is imported to avoid CJS -> ESM issues

## 0.13.1

### Patch Changes

- 30baae9: a couple of fixes to improve OpenAPI 2 support
- b212793: use OpenAPI to convert strings in path/query/header to numbers at runtime

## 0.13.0

### Minor Changes

- e141c46: Experimental support for OpenAPI 2

## 0.12.0

### Minor Changes

- 1a622d2: a REPL allows you to interact with the server's context programatically

## 0.11.0

### Minor Changes

- 5a7e12b: --open opens the browser to a landing page with pointers to the code, Swagger, and the docs

## 0.10.3

### Patch Changes

- f1360ba: made the generated code a bit cleaner

## 0.10.2

### Patch Changes

- d8cbc41: fix swagger-ui when the openapi doc has a host property
- d8cbc41: ensure a $context.ts file is created in every directory
- 15270ed: remove dead code in operation-coder.js
- c7a928f: encode non-alphanumeric name as valid variable names

## 0.10.1

### Patch Changes

- 02efcd5: fix so that Counterfact no longer depends on itself

## 0.10.0

### Minor Changes

- 7e6028c: reworked CLI: generate code then optionally start the server, Swagger UI, open a browser

### Patch Changes

- Updated dependencies [7e6028c]
  - counterfact@0.10.0

## 0.9.0

### Minor Changes

- 88ed486: new $context.ts files which are used to define the server context / state

### Patch Changes

- Updated dependencies [88ed486]
  - counterfact@0.9.0

## 0.8.0

### Minor Changes

- 920504a: when encoding JSON schema in TypeScript, mark object properties as optional unless they are required
- 92dc769: the open API document can now be loaded from a URL rather than a local path
- ed44ba4: fix so that response[statusCode].random() can use the OpenAPI spec
- 5a767e7: the generated code for a path now uses response[statusCode].random() instead of a bunch of ugly boilerplate

### Patch Changes

- a1de4c0: add headers to the generated response type
- 86c1412: fix an issue where random() wasn't reading the examples right
- Updated dependencies [a1de4c0]
- Updated dependencies [920504a]
- Updated dependencies [86c1412]
- Updated dependencies [92dc769]
- Updated dependencies [ed44ba4]
- Updated dependencies [5a767e7]
  - counterfact@0.8.0

## 0.7.0

### Minor Changes

- 4f3c7c9: define a ResponseBuilder type -- to be refined later with one or more generic arguments
- 5f3ee3f: response builder fluent API which is going to make intellisense with TypeScript awesome
- 6221e7d: `counterfact start` command to start a server
- a3dfb48: `npm counterfact init <openapi-file> <destination>` command to build a new package with a Counterfact server
- 9f91d57: adds a 'go' command that generates code and starts the server in one step
- 25dcd45: ability to respond with multiple content types, return the best match for the request's accept header
- c84a4f4: Counterfact is now able to read an OpenAPI document and use it to generate a random response.
- c0cb938: a function can now return "hello world" as shorthand for `{status: 200, contentType: "text/plain", body: "hello world"}`

### Patch Changes

- 69b4598: replaced EventEmitter with EventTarget
- a07c2b2: fix a crash when regenerating code
- 85c3349: fixed an issue where hot reload did not work in some cases
- 1551cbb: handle additionalProperties when converting a JSON Schema to TypeScript

## 0.6.0

### Minor Changes

- 9161d80: Setup basic devcontainer.

### Patch Changes

- 6d01563: fixed the generate script in the main package (yarn generate wasn't doing anything)
- 6f406c4: fixed an issue where the generated JSON schema was changing integer types to number
- 6f406c4: fixed an issue where a response with no content was blowing up

## 0.5.0

### Minor Changes

- 5e72a6c: CLI to generate TypeScript files
- de5e92b: use example values (if present) when generating random data

## 0.4.0

### Minor Changes

- ab38cb2: add a tools.randomFromSchema(schema: JSONSchema) function

## 0.3.0

### Minor Changes

- 406b907: Add a tools object that will be provided to the request

## 0.2.0

### Minor Changes

- 741e4fe: change path parameters from [this] to {this} for consistency with OpenAPI
- f237c38: proof of concept specifying routes with TypeScript and ts-node

### Patch Changes

- 420cd52: return a 404 with a helpful error message when a handler for a route does not exist
- c11a475: allow the intial context (nee "store") to be passed as the second argument to `counterfact()`

## 0.1.2

### Patch Changes

- 3829a83: fix changeset access configuration (https://github.com/changesets/changesets/issues/503)

## 0.1.1

### Patch Changes

- 4c2bad8: build: add npm token to the release workflow

## 0.1.0

### Minor Changes

- 719d932: support for HTTP response code
- a5cd8d4: Filled out missing properties in package.json.
  - Deleted the original index.js file that does nothing.
  - This is the first release that's actually usable.

### Patch Changes

- 6101623: Update the demo app to work with recent API changes
- 95f3ca2: no changes -- just trying to get a Github action to run
