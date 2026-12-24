# HTTP Admin API

Enable with `--admin-api`. The base path is `/_counterfact/api`. For [API groups](../manual/concepts.md#api-groups-versions-and-url-prefixes), the Admin API is mounted beneath each group’s subdirectory; use the matching group endpoint.

## Authentication

Set `--admin-api-token` or `COUNTERFACT_ADMIN_API_TOKEN`, then send `Authorization: Bearer <token>`. Missing or incorrect credentials return 401. Without a configured token, access is restricted to loopback addresses; other clients receive 403.

## Endpoints

Paths below are relative to the base path.

| Method | Path               | Request and result                                                                                                  |
| ------ | ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| GET    | `/health`          | Returns `status`, `port`, `uptime`, `basePath`, and `prefix`.                                                       |
| GET    | `/contexts`        | Returns `data.paths` and `data.contexts`.                                                                           |
| GET    | `/contexts/<path>` | Returns `data.path` and `data.context` for a context subtree.                                                       |
| POST   | `/contexts/<path>` | Accepts a JSON object and updates the context through the registry. Returns the resulting context.                  |
| GET    | `/routes`          | Returns `data.routes` with a path and a map from HTTP methods to handler source strings.                             |
| GET    | `/config`          | Returns a configuration snapshot, including `adminApiTokenConfigured` without the token value.                      |
| GET    | `/config/proxy`    | Returns `data.proxyUrl` and `data.proxyPaths`.                                                                      |
| PATCH  | `/config/proxy`    | Accepts optional `proxyUrl` (string) and `proxyPaths` (array of `[path, boolean]` pairs). Updates supplied entries. |

For context paths, append the route subtree without a leading slash.
`/contexts/pets` addresses `/pets`. A GET can fall back to a parent context
while still returning the requested path. Use `GET /contexts` to find
registered paths, including the root when it has a context.

The built-in Koa server handles Admin API requests before parsing JSON bodies. JSON `POST /contexts/<path>` and `PATCH /config/proxy` requests therefore return 400 on that server. Use context methods or named scenarios in the [REPL](./repl.md) to change state. Set the upstream URL at startup and use the REPL’s `.proxy on` and `.proxy off` commands to change path routing during the session.

## Responses and errors

Except for health, successful results use `{ success: true, data: ... }`; writes may include `message`. Invalid context bodies and invalid proxy URL types return 400. Unknown endpoints return 404. Caught failures return 500 with `success: false` and `error`.

These endpoints expose live simulator state. The Admin API does not provide the library's `reset()` or `scenario()` methods over HTTP. Use [simulator lifecycle](./simulator.md) for those operations.
