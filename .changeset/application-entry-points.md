---
"@counterfact/generator": minor
---

Install `@counterfact/generator` for the `counterfact-schemas` command, or run
`npx @counterfact/generator openapi.yaml ./schemas` to generate schema modules
directly. Call `generateSchemas({ spec, destination })` for programmatic schema
generation, or use `@counterfact/generator/typescript` to assemble a custom
TypeScript generator. The simulator continues to accept `--generate-schemas-only`.
