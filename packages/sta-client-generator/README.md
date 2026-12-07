# STA-compatible SDK generator

Generate self-contained, class-based TypeScript SDKs that follow the
conventions of swagger-typescript-api.

## Generate from the CLI

```sh
npx @counterfact/sta-client-generator openapi.yaml ./sdk
```

Before publication, install the checkout dependencies and build with
`yarn install --immutable` and `yarn build`. Run
`node packages/sta-client-generator/bin/sta-client-generator.js openapi.yaml ./sdk`
from the repository root.

The generator writes `http-client.ts`, independently importable module classes
under `clients/`, an aggregate `Api` class in `clients/index.ts`, and canonical
schema declarations under `types/`.

Use flags such as `--module-class-suffix Client` or put the inputs and options
in a YAML file selected with `--config sdk.yaml`.

```yaml
spec: ./openapi.yaml
destination: ./sdk
moduleNameFirstTag: true
moduleClassSuffix: Client
overlay: [./sdk.overlay.yaml]
preferInterfaces: true
```

Use `--help` for the complete list of options. The same config can generate
several unversioned specifications. Use a `spec` list with a `source` and a
distinct `group` for each spec. Each group is a subdirectory of `destination`.
Paths in the config are relative to the working directory. Positional
arguments and command-line options override their YAML equivalents.

## Generate programmatically

```ts
import { generateStaClient } from "@counterfact/sta-client-generator";

const files = await generateStaClient({
  spec: "./openapi.yaml",
  destination: "./sdk",
  moduleNameFirstTag: true,
  moduleClassSuffix: "Client",
  typeOptions: { preferInterfaces: true },
});
```

Set `apiClassName` to rename the aggregate class, `moduleNameIndex` to group
operations by a different path segment, or `unwrapResponseData` to return the
response body directly. Use `overlays` for ordered overlay sources. If `spec`
is an object or a list, an entry's `overlays` replaces the default list.
Use each entry's `group` to put several unversioned SDKs into separate
subdirectories. For a versioned directory layout, call the generator once
per version with a different `destination`. The returned paths use forward
slashes and are relative to `destination`.

The generated code uses web platform APIs. Import `HttpClient` from the emitted
`http-client.ts` to configure the base URL, credentials, and Fetch
implementation. Provide that instance or a custom `HttpProvider` to individual
classes, or pass it to the aggregate `Api` to share the transport.

For the former Counterfact HTTP client flags, named SDKs, and published runtime
adapter, see the [migration guide](https://counterfact.dev/docs/features/generated-client#migrate-from-the-published-client-generators).
