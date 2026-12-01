---
"counterfact": minor
"@counterfact/generator": minor
---

Add `--generate-http-client-only` (`generateHttpClientOnly` in `counterfact.yaml`), which writes a standalone HTTP client to `http-client/` and its types to `types/`, and nothing else: no routes, scenarios, shared types, `counterfact-types/` or `.cache`. The client declares its own request and response types, and every schema gets its own file under `types/`, beside the client, re-exported by `http-client/data-contracts.ts`. The client naming options and schema type options apply. Programmatically, use `CodeGenerator#generateHttpClientOnly()` or the `standalone` client option.
