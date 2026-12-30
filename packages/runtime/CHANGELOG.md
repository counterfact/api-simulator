# @counterfact/runtime

## 1.1.0

### Minor Changes

- 8e37a34: Add a `pathParameterStyle` option (`--path-parameter-style underscore`) for repositories and tools that reject `{` and `}` in file names. With `underscore`, path parameters are spelled `_petId_` instead of `{petId}` in generated route, context and path type file names, and the server reads those names back as parameters. Route paths keep their braces everywhere else (`Routes["/pet"]["/{petId}"]`, `$.path`, `loadContext`, middleware keys). The default `braces` style is unchanged.

### Patch Changes

- Updated dependencies [8e37a34]
  - @counterfact/openapi@0.2.0

## 1.0.2

### Patch Changes

- aa0a2f0: Parse request bodies with a JSON-suffix content type, such as `application/merge-patch+json`, before validating them.

## 1.0.1

### Patch Changes

- Updated dependencies [6accacc]
  - @counterfact/types@0.5.0

## 1.0.0

### Major Changes

- 7cf6324: Coalesce case-variant generated paths using the spelling that sorts first, independent of declaration order, while preserving CamelCase and exact OpenAPI URLs. Only routes that share a file use case-keyed method exports and route metadata; other routes keep the ordinary layout, and generated types share the canonical module. Generation migrates supported authored handlers and middleware with a backup and rejects ambiguous migrations.

### Patch Changes

- 7563291: Encode strings and null values from negotiated JSON responses so clients can parse them as valid JSON.
- Updated dependencies [0bc24a0]
- Updated dependencies [6ea99b0]
  - @counterfact/types@0.4.0

## 0.5.0

### Minor Changes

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

### Patch Changes

- 0d35a14: Handle prototype-named cookie/query inputs as ordinary own data properties, preserve unchanged context initializers containing an own `__proto__` key, and ignore inherited names when completing scenario groups.

## 0.4.2

### Patch Changes

- b55f3e4: Preserve shared request-schema graphs as references and compile them without reference inlining, preventing exponential memory use while retaining nested and recursive validation.
- 3390560: Reject malformed scalar numeric query values before handler execution instead of silently discarding invalid suffixes. Preserve complete decimal and exponent conversion, nullable numeric schemas, and unmodified invalid text when request validation is disabled.

## 0.4.1

### Patch Changes

- 4069652: Use canonical ESM URLs on initial module load to preserve context class identity.
- 9f9fd7e: Compile dereferenced recursive request schemas using JSON Schema back references.

## 0.4.0

### Minor Changes

- 354e288: Support OpenAPI 3 multipart/form-data request bodies in generated handler types
  and the built-in Koa server. Expose uploaded bytes and metadata through
  MultipartFile, decode declared fields and repeated arrays, validate required
  fields and uploads, and reject malformed or oversized multipart requests.

### Patch Changes

- 7503f57: Normalize declared array query parameters consistently for single and repeated values, nullable arrays, primitive items, and explicit form/space/pipe serialization.

  Retain enclosing schema and tuple-prefix item constraints, preserve explicitly
  exploded items, and avoid converting non-decimal numeric text.

- 610b1fc: Reject malformed boolean query, header, and cookie values before handlers run.
- c9cae8c: Convert nullable primitive parameters using their non-null primitive type.
- 83e11d3: Allow omitted optional request bodies while validating explicit null and present bodies.
- c77a381: Stop request-body validation at the first failure instead of collecting errors for every invalid field or item, avoiding excessive error allocation from malformed input.
- 2bbdca5: Restrict versioned dispatchers to operations in the selected contract.
- Updated dependencies [354e288]
  - @counterfact/types@0.3.0

## 0.3.2

### Patch Changes

- 40656be: Require Node 22.22 or later for Chokidar 6 compatibility.
- 93944c6: Updated dependency `chokidar` in `@counterfact/generator` to `6.0.0`.
  Updated dependency `chokidar` in `@counterfact/runtime` to `6.0.0`.
- Updated dependencies [1f340b6]
  - @counterfact/openapi@0.1.7

## 0.3.1

### Patch Changes

- ad9068d: Use Swagger UI 5.32.0 so documentation pages render OpenAPI 3.0.4 and 3.2.0 documents instead of reporting an invalid version field.
- 9871d4c: Print distinct Swagger UI links for versioned APIs and serve the selected version's OpenAPI document and request prefix instead of always showing the first version in the group.

## 0.3.0

### Minor Changes

- b0d11b6: Add `response.status(code)` as a typed alternative to `response[code]`. Allow headers and cookies before status selection, narrowing generated status choices by header names and values while preserving required-header and body validation.

  Deprecate bracket-based `response[statusCode]` selection in favor of `response.status(statusCode)`. Update documentation and generated route stubs to use the function-based selector; existing bracket-based handlers remain supported.

### Patch Changes

- 70cbe2e: Preserve live object and array context state when unchanged declarations reload. Scenario-seeded inventory, request updates, and REPL edits now survive context reloads; deliberately changed initializers still apply.
- Updated dependencies [b0d11b6]
  - @counterfact/types@0.2.0

## 0.2.0

### Minor Changes

- 96b565d: Add simulator.reset() to reconstruct stores, dependent contexts, source routes and startup state without restarting HTTP, and simulator.scenario(path, group?) to await named scenarios with the REPL arguments. Document request gating, reset failure recovery, reference lifetimes, and worker-scoped Playwright integration.

### Patch Changes

- 376ec98: Updated dependency `js-yaml` in `counterfact` to `5.5.0`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.5.0`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.5.0`.
- Updated dependencies [865750a]
- Updated dependencies [376ec98]
- Updated dependencies [91428ea]
  - @counterfact/openapi@0.1.6

## 0.1.5

### Patch Changes

- 1714e9a: Classify OpenAPI sources consistently and hot-reload local base documents and overlays without mistaking local `http`-prefixed paths for remote URLs.
- 02d013a: Validate responses that omit an explicit status against the OpenAPI `200` response definition.
- 25215f4: Updated dependency `js-yaml` in `counterfact` to `5.4.1`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.1`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.1`.
- befb686: Updated dependency `js-yaml` in `counterfact` to `5.4.3`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.3`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.3`.
- 15b30fb: Updated dependency `js-yaml` in `counterfact` to `5.4.2`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.2`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.2`.
- ba93689: Updated dependency `koa-proxies` in `@counterfact/runtime` to `0.12.6`.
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

- 99dab55: Updated dependency `js-yaml` in `counterfact` to `5.4.0`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.0`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.0`.
- Updated dependencies [99dab55]
  - @counterfact/openapi@0.1.4

## 0.1.3

### Patch Changes

- f90e88d: Normalize route-prefix trailing slashes in linear time.
- fb73d12: Match configured route prefixes at URL path-segment boundaries.
- 8712a09: Stop random response generation from logging internal options to stdout.
- 8b13036: Avoid generating duplicate required response headers with different casing.
- afc52c0: Apply OpenAPI header parameter types regardless of header-name casing.
- 3bfb75d: Validate response headers case-insensitively as required by HTTP.
- Updated dependencies [28aafab]
  - @counterfact/openapi@0.1.3

## 0.1.2

### Patch Changes

- 669d9dd: Updated dependency `js-yaml` in `@counterfact/openapi`, `@counterfact/runtime`, and `counterfact` to `5.3.0`.
- Updated dependencies [669d9dd]
  - @counterfact/openapi@0.1.2

## 0.1.1

### Patch Changes

- 5d1ea2e: Treat required request header names as case-insensitive during validation.
- Updated dependencies [f5e437d]
  - @counterfact/openapi@0.1.1
