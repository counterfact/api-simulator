# @counterfact/client

## 0.4.0

### Minor Changes

- bf83959: Add a separate adapter package for swagger-typescript-api Fetch consumers.
  Apply `wrapSta(createSdk)` to a generated Counterfact SDK factory to obtain an
  STA-style `Api` constructor. The adapter accepts either a config object or a
  shared `HttpClient` and supports `unwrapResponseData` as an adapter option.

### Patch Changes

- Updated dependencies [6accacc]
  - @counterfact/types@0.5.0

## 0.3.0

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

## 0.2.2

### Patch Changes

- 0d35a14: Handle prototype-named cookie/query inputs as ordinary own data properties, preserve unchanged context initializers containing an own `__proto__` key, and ignore inherited names when completing scenario groups.

## 0.2.1

### Patch Changes

- 96b565d: Add simulator.reset() to reconstruct stores, dependent contexts, source routes and startup state without restarting HTTP, and simulator.scenario(path, group?) to await named scenarios with the REPL arguments. Document request gating, reset failure recovery, reference lifetimes, and worker-scoped Playwright integration.

## 0.2.0

### Minor Changes

- 13155b0: Display complete multipart request bodies in the REPL client output, and write
  route help directly to the console.

### Patch Changes

- 04d67bb: Validate and send required OpenAPI cookie, body, and form inputs through the immutable route builder, including REPL completions for the new methods.

## 0.1.1

### Patch Changes

- 5e59b84: Match required request header names case-insensitively.
- 28aafab: Percent-encode path parameter values before sending requests.
- 28aafab: Include inherited path-item parameters in route request guidance and validation.
