# @counterfact/swagger-typescript-api-adapter

## 0.1.0

### Minor Changes

- bf83959: Add a separate adapter package for swagger-typescript-api Fetch consumers.
  Apply `wrapSta(createSdk)` to a generated Counterfact SDK factory to obtain an
  STA-style `Api` constructor. The adapter accepts either a config object or a
  shared `HttpClient` and supports `unwrapResponseData` as an adapter option.

### Patch Changes

- Updated dependencies [6accacc]
- Updated dependencies [bf83959]
  - @counterfact/types@0.5.0
  - @counterfact/client@0.4.0
