---
"@counterfact/fluent-client-generator": minor
---

Generate canonical declarations for every named schema, with the same file names and contents as standalone schema generation. The fluent generator owns its Fetch renderer and response validation emitter. Regenerate callers around the fluent builder's `body()` contract to migrate from the generated `adapterBody` field.
