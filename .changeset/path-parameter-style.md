---
"@counterfact/openapi": minor
"@counterfact/generator": minor
"@counterfact/runtime": minor
"counterfact": minor
---

Add a `pathParameterStyle` option (`--path-parameter-style underscore`) for repositories and tools that reject `{` and `}` in file names. With `underscore`, path parameters are spelled `__petId` instead of `{petId}` in generated route, context and path type file names, and the server reads those names back as parameters. Route paths keep their braces everywhere else (`Routes["/pet"]["/{petId}"]`, `$.path`, `loadContext`, middleware keys). The default `braces` style is unchanged.
