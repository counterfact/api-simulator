# Counterfact Fluent Client Generator

Generate a strongly typed fluent Fetch client from an OpenAPI document. The
generated code uses `@counterfact/client` for requests, authentication, and
response validation.

```sh
npm install --save-dev @counterfact/fluent-client-generator
npm install @counterfact/client
npx fluent-client-generator openapi.yaml ./client
```

Before publication, install the checkout dependencies and build with
`yarn install --immutable` and `yarn build`. Run
`node packages/fluent-client-generator/bin/fluent-client-generator.js openapi.yaml ./client`
from the repository root.

Declare `@counterfact/client` as a runtime dependency of the project that imports
the generated code. This also works with package managers that enforce direct
dependencies without hoisting.

The output includes every named schema. Use the same schema presentation options
as standalone schema generation to get identical canonical declarations.

```ts
import { createClient } from "./client/index.js";

const route = createClient({ baseUrl: "https://api.example.com" });
const response = await route("/pets").method("get").send();
```

Use `--watch` to regenerate when a local spec or overlay changes. Repeat
`--overlay` for ordered overlays. Pass `--config client.yaml` for a portfolio.

```yaml
destination: ./client
spec:
  - source: ./pets-v1.yaml
    group: pets
    version: v1
    prefix: /v1
  - source: ./pets-v2.yaml
    group: pets
    version: v2
    prefix: /v2
```

The root `index.ts` combines named APIs in configuration order. Each versioned
group also gets an entry point, with a version-specific client under its version
directory. Per-spec `overlays` replace the top-level `overlay` list for that spec.
Relative paths resolve from your working directory.

```ts
import {
  generateFluentClient,
  watchFluentClient,
} from "@counterfact/fluent-client-generator";

const options = { spec: "openapi.yaml", destination: "./client" };
await generateFluentClient(options);

const watcher = await watchFluentClient(options, (update) => {
  if ("error" in update) console.error(update.error);
});
// Call await watcher.close() when your application no longer needs updates.
```
