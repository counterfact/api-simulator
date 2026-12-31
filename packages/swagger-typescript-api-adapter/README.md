# @counterfact/swagger-typescript-api-adapter

Adapt a generated Counterfact `createSdk` function to the standard
swagger-typescript-api Fetch interface.

```ts
import { createSdk } from "./generated/client/index.js";
import { HttpClient, wrapSta } from "@counterfact/swagger-typescript-api-adapter";

const Api = wrapSta(createSdk);

const api = new Api({ baseUrl: "https://example.test" });
const { data } = await api.users.getUser(42);

// For code generated with STA's --single-http-client option:
const http = new HttpClient({ baseUrl: "https://example.test" });
const sharedApi = new Api(http);
```

`HttpClient` captures the supplied config and any security data set before it
is passed to `new Api(http)`. Each adapted API using that instance shares its
transport and security data. You can also pass config directly to `new Api`.
Without a base URL override, the adapter uses the first server in the spec.
If the spec generates an `http` group, `api.http` exposes that group's
operations. Keep a reference to the `HttpClient` you pass to the constructor
if you need to access the transport directly.

### Custom HTTP providers

Pass an existing provider directly to `new Api(provider)`. A custom provider
only needs a generic `request<Data, Error>(params)` method returning
`Promise<HttpResponse<Data, Error>>`. It owns its transport configuration and
response/error handling. The adapter exports `HttpRequestProvider` for this
contract; `HttpProvider` retains the full STA transport management interface.

Providers can optionally expose `baseUrl`, `setSecurityData`, and
`abortRequest`. The corresponding API controls delegate to those capabilities
when available and throw a descriptive error when absent. The built-in
`HttpClient` continues to support all of them.

To forward application-specific options to your provider or the default
provider's `customFetch`, augment the public request interface:

```ts
import { HttpClient } from "@counterfact/swagger-typescript-api-adapter";

declare module "@counterfact/swagger-typescript-api-adapter" {
  interface FullRequestParams {
    preferAsync?: boolean;
  }
}

const http = new HttpClient({
  baseUrl: "https://example.test",
  customFetch: (input, init) => {
    // Application-specific transport logic can inspect init?.preferAsync.
    return fetch(input, init);
  },
});

const api = new Api(http);
await api.users.getUser(42, { preferAsync: true });
```

The last argument is the operation's request options (after any declared query
or body arguments). Augmented options are typed in per-request options,
provider defaults, security worker results and the `customFetch` init object.
Keep extension fields optional.

For clients previously generated with STA's `--unwrap-response-data` flag,
pass the option to the adapter declaration:

```ts
const Api = wrapSta(createSdk, { unwrapResponseData: true });
const api = new Api({ baseUrl });
const user = await api.users.getUser(42);
```

Both forms reject non-2xx responses with an STA-style Fetch response containing
`.error`. The adapter uses STA-style response parsing, including the existing
request `format` option. Use `createSdk` directly for Counterfact's validated,
status-narrowed results.

The migration test generates a client with swagger-typescript-api 13.13.0 and
runs the same consumer against the generated client and the adapter. The test
covers grouped methods, both constructor forms, auth, query and body arguments,
and wrapped and body-only responses. The package targets the standard Fetch
generator. STA's Axios output, custom templates, extracted request parameter
objects, and its modular file layout require separate migration work.
