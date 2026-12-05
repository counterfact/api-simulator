---
"@counterfact/api-simulator": major
"@counterfact/generator": minor
---

Install and import the simulator as `@counterfact/api-simulator`. Its installed
executable is `counterfact`. Run `npx @counterfact/api-simulator` to select the
scoped package directly.

Install `@counterfact/generator` for the `counterfact-schemas` command, or run
`npx @counterfact/generator openapi.yaml ./schemas` to generate schema modules
directly. The simulator continues to accept `--generate-schemas-only`.
