import { Readable } from "node:stream";
import type { IncomingHttpHeaders } from "node:http";

import createDebug from "debug";
import type Koa from "koa";
import koaProxy from "koa-proxies";

import type {
  ProxyConfig,
  RuntimeEventReporter,
} from "../../runtime-config.js";
import type { Dispatcher } from "../dispatcher.js";
import { isProxyEnabledForPath } from "../is-proxy-enabled-for-path.js";
import type { RequestMethod } from "../registry.js";

const debug = createDebug("counterfact:server:create-koa-app");

const HTTP_STATUS_CODE_OK = 200;

const HEADERS_TO_DROP = new Set([
  // body may not be gzip anymore
  "content-encoding",
  // length can change when Koa serializes
  "content-length",

  // hop-by-hop
  "transfer-encoding",
  "connection",
  "keep-alive",
  "upgrade",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "trailers",
]);

/**
 * SSE/JSONL/JSON-seq formatter map. Each entry maps a content-type to the
 * function that serialises a single stream item into the wire format.
 */
const STREAMING_FORMATTERS = new Map<string, (item: unknown) => string>([
  ["text/event-stream", (item) => `data: ${JSON.stringify(item)}\n\n`],
  ["application/json-seq", (item) => `\x1e${JSON.stringify(item)}\n`],
]);

function defaultStreamFormatter(item: unknown): string {
  return `${JSON.stringify(item)}\n`;
}

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return (
    value !== null &&
    value !== undefined &&
    typeof value === "object" &&
    Symbol.asyncIterator in (value as object)
  );
}

/**
 * Converts an `AsyncIterable` to a Node.js `Readable` stream, serialising
 * each item according to the given content type.
 */
function asyncIterableToReadable(
  iterable: AsyncIterable<unknown>,
  contentType: string,
): Readable {
  const formatter =
    STREAMING_FORMATTERS.get(contentType) ?? defaultStreamFormatter;

  async function* generate() {
    for await (const item of iterable) {
      yield formatter(item);
    }
  }

  return Readable.from(generate());
}

function addCors(
  ctx: Koa.ExtendableContext,
  allowedMethods: string,
  headers?: IncomingHttpHeaders,
) {
  // Always append CORS headers, reflecting back the headers requested if any

  ctx.set("Access-Control-Allow-Origin", headers?.origin ?? "*");
  ctx.set("Access-Control-Allow-Methods", allowedMethods);
  ctx.set(
    "Access-Control-Allow-Headers",
    headers?.["access-control-request-headers"] ?? [],
  );
  ctx.set(
    "Access-Control-Expose-Headers",
    headers?.["access-control-request-headers"] ?? [],
  );
  ctx.set("Access-Control-Allow-Credentials", "true");
}

function getAuthObject(
  ctx: Koa.ExtendableContext & { user?: { [key: string]: string } },
):
  | {
      password?: string;
      username?: string;
    }
  | undefined {
  const authHeader = ctx.request.headers.authorization;

  if (authHeader === undefined) {
    return undefined;
  }

  const [, base64Credentials] = authHeader.split(" ");

  if (base64Credentials === undefined) {
    return undefined;
  }

  const user = Buffer.from(base64Credentials, "base64").toString("utf8");
  const [username, password] = user.split(":");

  return { password, username };
}

function pathWithinPrefix(
  requestPath: string,
  configuredPrefix: string,
): string | undefined {
  let prefixEnd = configuredPrefix.length;

  while (prefixEnd > 0 && configuredPrefix.charCodeAt(prefixEnd - 1) === 47) {
    prefixEnd -= 1;
  }

  const prefix = configuredPrefix.slice(0, prefixEnd);

  if (prefix === "") {
    return requestPath || "/";
  }

  if (requestPath === prefix) {
    return "/";
  }

  if (!requestPath.startsWith(`${prefix}/`)) {
    return undefined;
  }

  return requestPath.slice(prefix.length);
}

/**
 * Builds the Koa middleware function that bridges Koa's request context with
 * the Counterfact {@link Dispatcher}.
 *
 * Responsibilities:
 * - Respects `prefix` — requests outside the prefix are passed to `next`.
 * - Adds CORS headers to every response.
 * - Handles `OPTIONS` pre-flight requests (200 with CORS headers, no body).
 * - Proxies the request upstream when proxy is enabled for the path.
 * - Forwards the request to the dispatcher and maps the response back onto
 *   the Koa context.
 *
 * @param prefix - The URL path prefix that this middleware handles, e.g.
 *   `"/api/v1"`. Requests to paths that do not start with this prefix fall
 *   through to the next middleware.
 * @param dispatcher - The {@link Dispatcher} instance that handles requests.
 * @param config - Server configuration (proxy settings, etc.).
 * @param proxy - Proxy factory; injectable for testing.
 * @returns A Koa middleware function.
 */
export function routesMiddleware(
  prefix: string,
  dispatcher: Dispatcher,
  config: ProxyConfig,
  proxy = koaProxy,
  allowedMethodsOverride?: string,
  reportEvent: RuntimeEventReporter = () => {},
): Koa.Middleware {
  return async function middleware(ctx, next) {
    const { proxyUrl } = config;

    debug("middleware running for path: %s", ctx.request.path);
    debug("prefix: %s", prefix);

    const path = pathWithinPrefix(ctx.request.path, prefix);

    if (path === undefined) {
      return await next();
    }

    const auth = getAuthObject(ctx);

    const { body, headers, query, rawBody } = ctx.request;

    const method = ctx.request.method as RequestMethod;

    if (isProxyEnabledForPath(path, config) && proxyUrl) {
      return proxy("/", { changeOrigin: true, target: proxyUrl })(ctx, next);
    }

    addCors(
      ctx,
      allowedMethodsOverride ?? dispatcher.allowedMethodsForPath(path),
      headers,
    );

    if (method === "OPTIONS") {
      ctx.status = HTTP_STATUS_CODE_OK;

      return undefined;
    }

    const response = await dispatcher.request({
      auth,

      body: method === "HEAD" || method === "GET" ? undefined : body,

      /* @ts-expect-error the value of a header can be an array and we don't have a solution for that yet */
      headers,
      method,
      path,

      /* @ts-expect-error the value of a querystring item can be an array and we don't have a solution for that yet */
      query,
      rawBody: method === "HEAD" || method === "GET" ? undefined : rawBody,
      req: { path: "", ...ctx.req },
    });

    if (isAsyncIterable(response.body)) {
      const contentType = response.contentType ?? "application/jsonl";

      ctx.type = contentType;
      ctx.body = asyncIterableToReadable(response.body, contentType);

      if (contentType === "text/event-stream") {
        ctx.set("Cache-Control", "no-cache");
        ctx.set("X-Accel-Buffering", "no");
      }
    } else {
      ctx.body = response.encodeJsonBody
        ? JSON.stringify(response.body)
        : response.body;
    }

    if (
      response.contentType !== undefined &&
      response.contentType !== "unknown/unknown"
    ) {
      ctx.type = response.contentType;
    }

    if (response.headers) {
      for (const [key, value] of Object.entries(response.headers)) {
        if (!HEADERS_TO_DROP.has(key.toLowerCase())) {
          if (Array.isArray(value)) {
            ctx.set(key, value);
          } else {
            ctx.set(key, value.toString());
          }
        }
      }
    }

    if (response.appendedHeaders) {
      for (const [key, value] of response.appendedHeaders) {
        ctx.res.appendHeader(key, value);
      }
    }

    if (
      response.status === 405 &&
      allowedMethodsOverride !== undefined &&
      (dispatcher.version === "" ||
        !dispatcher.openApiDocument ||
        !Object.keys(response.headers ?? {}).some(
          (name) => name.toLowerCase() === "allow",
        ))
    ) {
      ctx.set("Allow", allowedMethodsOverride);
    }

    ctx.status = response.status ?? HTTP_STATUS_CODE_OK;
    const statusClass = `${Math.floor(ctx.status / 100)}xx`;
    if (["1xx", "2xx", "3xx", "4xx", "5xx"].includes(statusClass)) {
      reportEvent("first_api_request_served", { statusClass });
    }

    return undefined;
  };
}

export interface RouteRunner {
  dispatcher: Dispatcher;
  prefix: string;
}

/**
 * Selects the first runner that can handle a request, allowing runners with
 * overlapping prefixes to share one public URL space.
 */
export function routesMiddlewareForRunners(
  runners: RouteRunner[],
  config: ProxyConfig,
  proxy = koaProxy,
  reportEvent: RuntimeEventReporter = () => {},
): Koa.Middleware {
  return async function multiRunnerRoutesMiddleware(ctx, next) {
    const candidates = runners.flatMap((runner) => {
      const path = pathWithinPrefix(ctx.request.path, runner.prefix);

      return path === undefined ? [] : [{ path, runner }];
    });

    if (candidates.length === 0) {
      return await next();
    }

    const method = ctx.request.method as RequestMethod;

    for (const candidate of candidates) {
      if (
        (config.proxyUrl && isProxyEnabledForPath(candidate.path, config)) ||
        candidate.runner.dispatcher.canHandleRequest(candidate.path, method)
      ) {
        return routesMiddleware(
          candidate.runner.prefix,
          candidate.runner.dispatcher,
          config,
          proxy,
          undefined,
          reportEvent,
        )(ctx, next);
      }
    }

    const allowedMethods = new Set<string>();
    let pathOwner: (typeof candidates)[number] | undefined;

    for (const candidate of candidates) {
      const methods = candidate.runner.dispatcher.allowedMethodsForPath(
        candidate.path,
      );

      if (methods === "") continue;

      pathOwner ??= candidate;
      for (const allowedMethod of methods.split(", ")) {
        allowedMethods.add(allowedMethod);
      }
    }

    if (method === "OPTIONS") {
      const selected = pathOwner ?? candidates[0];

      if (selected === undefined) {
        return await next();
      }

      return routesMiddleware(
        selected.runner.prefix,
        selected.runner.dispatcher,
        config,
        proxy,
        [...allowedMethods].join(", "),
        reportEvent,
      )(ctx, next);
    }

    if (pathOwner === undefined) {
      return await next();
    }

    return routesMiddleware(
      pathOwner.runner.prefix,
      pathOwner.runner.dispatcher,
      config,
      proxy,
      [...allowedMethods].join(", "),
      reportEvent,
    )(ctx, next);
  };
}
