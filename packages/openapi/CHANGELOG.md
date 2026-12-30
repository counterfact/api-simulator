# @counterfact/openapi

## 0.2.0

### Minor Changes

- 8e37a34: Add a `pathParameterStyle` option (`--path-parameter-style underscore`) for repositories and tools that reject `{` and `}` in file names. With `underscore`, path parameters are spelled `_petId_` instead of `{petId}` in generated route, context and path type file names, and the server reads those names back as parameters. Route paths keep their braces everywhere else (`Routes["/pet"]["/{petId}"]`, `$.path`, `loadContext`, middleware keys). The default `braces` style is unchanged.

## 0.1.7

### Patch Changes

- 1f340b6: Updated dependency `jsonpath-plus` in `@counterfact/openapi` to `11.2.2`.

## 0.1.6

### Patch Changes

- 865750a: Updated dependency `@apidevtools/json-schema-ref-parser` in `@counterfact/openapi` to `16.0.5`.
- 376ec98: Updated dependency `js-yaml` in `counterfact` to `5.5.0`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.5.0`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.5.0`.
- 91428ea: Updated dependency `jsonpath-plus` in `@counterfact/openapi` to `11.2.1`.

## 0.1.5

### Patch Changes

- 1714e9a: Classify OpenAPI sources consistently and hot-reload local base documents and overlays without mistaking local `http`-prefixed paths for remote URLs.
- a2ee147: Updated dependency `jsonpath-plus` in `@counterfact/openapi` to `11.1.1`.
- dfe2472: Updated dependency `jsonpath-plus` in `@counterfact/openapi` to `11.0.0`.
- 25215f4: Updated dependency `js-yaml` in `counterfact` to `5.4.1`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.1`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.1`.
- befb686: Updated dependency `js-yaml` in `counterfact` to `5.4.3`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.3`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.3`.
- 2e0cadd: Updated dependency `@apidevtools/json-schema-ref-parser` in `@counterfact/openapi` to `16.0.3`.
- 15b30fb: Updated dependency `js-yaml` in `counterfact` to `5.4.2`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.2`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.2`.
- cfcedc9: Updated dependency `@apidevtools/json-schema-ref-parser` in `@counterfact/openapi` to `16.0.1`.
- e5105a0: Updated dependency `@apidevtools/json-schema-ref-parser` in `@counterfact/openapi` to `16.0.2`.
- 2707325: Updated dependency `jsonpath-plus` in `@counterfact/openapi` to `11.1.0`.
- 66ab7eb: Updated dependency `jsonpath-plus` in `@counterfact/openapi` to `11.0.1`.
- d175f35: Updated dependency `jsonpath-plus` in `@counterfact/openapi` to `11.2.0`.

## 0.1.4

### Patch Changes

- 99dab55: Updated dependency `js-yaml` in `counterfact` to `5.4.0`.
  Updated dependency `js-yaml` in `@counterfact/openapi` to `5.4.0`.
  Updated dependency `js-yaml` in `@counterfact/runtime` to `5.4.0`.

## 0.1.3

### Patch Changes

- 28aafab: Treat local filenames beginning with URL scheme text as filesystem paths.

## 0.1.2

### Patch Changes

- 669d9dd: Updated dependency `js-yaml` in `@counterfact/openapi`, `@counterfact/runtime`, and `counterfact` to `5.3.0`.

## 0.1.1

### Patch Changes

- f5e437d: Updated dependency `@apidevtools/json-schema-ref-parser` to `16.0.0`.
