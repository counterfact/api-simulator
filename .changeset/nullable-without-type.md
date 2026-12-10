---
"@counterfact/generator": patch
"counterfact": patch
---

Generate the Fetch client for OpenAPI documents that put `nullable` beside `$ref`, `allOf`, or other schemas without a `type`. Generation previously failed with `"nullable" cannot be used without "type"`. As in the generated types, response validators now apply `nullable` only beside a `type`.
