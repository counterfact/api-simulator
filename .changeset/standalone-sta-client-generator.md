---
"@counterfact/api-simulator": major
"@counterfact/client": major
"@counterfact/generator": major
"@counterfact/sta-client-generator": minor
"@counterfact/types": major
---

Generate a self-contained, class-based TypeScript SDK with `npx @counterfact/sta-client-generator openapi.yaml ./sdk`. Move the former HTTP client flags and options to the SDK generator. The SDK shares the canonical schema files with standalone schema generation and retains the 4.2 standalone layout.

Regenerate named Fetch SDKs and use `createClient()` with fluent routes. Use the generated class client and transport in place of `wrapSta(createSdk)`. See the generated-client migration guide for previous CLI, generator, runtime, and type interfaces.
