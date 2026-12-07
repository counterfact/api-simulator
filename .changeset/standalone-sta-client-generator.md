---
counterfact: major
"@counterfact/sta-client-generator": minor
---

Generate a self-contained, class-based TypeScript SDK with `npx @counterfact/sta-client-generator openapi.yaml ./sdk`. Move the former HTTP client flags and options to the SDK generator. The SDK shares the canonical schema files with standalone schema generation and retains the 4.2 standalone layout.

Use the generated class client and transport when migrating from `wrapSta(createSdk)`. See the generated-client migration guide for previously supported CLI and configuration options.
