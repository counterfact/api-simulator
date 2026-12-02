---
"counterfact": minor
"@counterfact/generator": minor
---

`--generate-http-client-only` now writes straight into the destination: `http-client.ts`, one class per module in `clients/` (with the `Api` class in `clients/index.ts`), and the schema types in `types/`. `types/` is written exactly as `--generate-schemas-only` writes it, so each type keeps its name from the OpenAPI document, and a package that publishes those types gets the same files either way. The `http-client/` directory and `data-contracts.ts` are no longer written; delete `http-client/` left by 4.1.0. Because the types keep their schema names, `--type-prefix` and `--type-suffix` are rejected with a standalone client. `--generate-http-client` is unchanged.
