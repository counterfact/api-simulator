---
"counterfact": major
"@counterfact/client": major
"@counterfact/generator": major
"@counterfact/swagger-typescript-api-adapter": major
"@counterfact/types": major
---

Run configured generation plugins with `--generate-plugins`. The HTTP client adapter generates standalone classes and a transport module using the same canonical schema files as standalone schema generation. Move the old HTTP client flags and options to the plugin configuration.

Regenerate named Fetch SDKs and use `createClient()` with fluent routes. Use the generated class client and transport in place of `wrapSta(createSdk)`. See the generated-client migration guide for previous CLI, generator, runtime, and type interfaces.
