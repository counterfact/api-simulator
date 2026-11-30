---
"@counterfact/client": minor
"@counterfact/generator": minor
"counterfact": minor
---

Generate one Fetch client entry point per versioned API group. Fluent clients select the request and response types from the configured URL prefix in the route path, such as `route("/v2/greeting")`. Named SDKs select the contract with `version()`.

Import the root fluent client to call every configured API from one route function. Import a specific group or version to include only its contracts in your application.
