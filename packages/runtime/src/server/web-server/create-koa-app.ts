import { finished, Readable } from "node:stream";

import createDebug from "debug";
import Koa from "koa";
import bodyParser from "koa-bodyparser";
import { koaSwagger } from "koa2-swagger-ui";

import type {
  AdminApiAdapter,
  KoaRuntimeConfig,
  RuntimeEventReporter,
} from "../../runtime-config.js";
import type { ContextRegistry } from "../context-registry.js";
import type { Dispatcher } from "../dispatcher.js";
import type { Registry } from "../registry.js";
import { adminApiMiddleware } from "./admin-api-middleware.js";
import {
  routesMiddleware,
  routesMiddlewareForRunners,
} from "./routes-middleware.js";
import { openapiMiddleware } from "./openapi-middleware.js";

import { multipartBodyParser } from "./multipart-body-parser.js";

const debug = createDebug("counterfact:server:create-koa-app");

/** Runtime-owned view of a facade runner used by the Koa layer. */
export interface RuntimeRunner {
  contextRegistry: ContextRegistry;
  dispatcher: Dispatcher;
  openApiPath: string;
  overlays: readonly string[];
  prefix: string;
  registry: Registry;
  subdirectory: string;
  version?: string;
}

/**
 * Builds and configures the Koa application with all built-in middleware.
 *
 * The middleware stack (in order) is:
 * 1. Per runner: OpenAPI document serving at `/counterfact/openapi${runner.subdirectory}`
 * 2. Per runner: Swagger UI at `/counterfact/swagger${runner.subdirectory}`
 * 3. Per runner: Admin API (when `config.startAdminApi` is `true`) at `/_counterfact/api${runner.subdirectory}`
 * 4. Redirect `/counterfact` → `/counterfact/swagger`
 * 5. Body parser
 * 6. JSON serialisation of object bodies
 * 7. Per runner: Route-dispatching middleware at `runner.prefix`
 *
 * @param runners - The ApiRunner instances, one per API spec.
 * @param config - Server configuration.
 * @returns A configured Koa application (not yet listening).
 */
export function createKoaApp({
  runners,
  config,
  adminApi,
  reportEvent = () => {},
  lifecycle,
}: {
  runners: RuntimeRunner[];
  config: KoaRuntimeConfig;
  adminApi?: AdminApiAdapter;
  reportEvent?: RuntimeEventReporter;
  lifecycle?: {
    enter(): boolean;
    leave(): void;
  };
}) {
  const app = new Koa();
  let firstApiRequestReported = false;
  const reportFirstApiRequest: RuntimeEventReporter = (event, properties) => {
    if (event === "first_api_request_served" && firstApiRequestReported) {
      return;
    }

    if (
      event === "first_api_request_served" &&
      !["1xx", "2xx", "3xx", "4xx", "5xx"].includes(
        String(properties?.statusClass),
      )
    ) {
      return;
    }

    try {
      reportEvent(event, properties);
      if (event === "first_api_request_served") {
        firstApiRequestReported = true;
      }
    } catch {
      // Observability must never interrupt API request handling.
    }
  };

  if (lifecycle) {
    app.use(async (ctx, next) => {
      if (!lifecycle.enter()) {
        ctx.status = 503;
        ctx.body =
          "Counterfact is unavailable during reset or after a lifecycle failure";
        return;
      }
      let left = false;
      let responseDone = false;
      let handlerDone = false;
      let bodyDone = true;
      const leave = () => {
        if (left || !responseDone || !handlerDone || !bodyDone) return;
        left = true;
        lifecycle.leave();
      };
      const responseFinished = () => {
        responseDone = true;
        leave();
      };
      ctx.res.once("finish", responseFinished);
      ctx.res.once("close", responseFinished);
      try {
        await next();
      } finally {
        handlerDone = true;
        if (ctx.body instanceof Readable) {
          bodyDone = false;
          // Readable.from waits for iterator.return()/finally during destruction.
          // Response close alone does not mean the producer has finished cleanup.
          const cleanup = finished(ctx.body, () => {
            cleanup();
            bodyDone = true;
            leave();
          });
        }
        leave();
      }
    });
  }

  for (const runner of runners) {
    app.use(
      openapiMiddleware(`/counterfact/openapi${runner.subdirectory}`, {
        path: runner.openApiPath,
        baseUrl: `//localhost:${config.port}${runner.prefix}`,
        overlays: runner.overlays,
        version: runner.version,
      }),
    );

    const versionQuery = runner.version
      ? `?version=${encodeURIComponent(runner.version)}`
      : "";
    const swaggerMiddleware = koaSwagger({
      // The wrapper's default predates OpenAPI 3.0.4 and 3.2 support.
      swaggerCdnUrl: "https://cdn.jsdelivr.net/npm",
      swaggerVersion: "swagger-ui-dist@5.32.0",
      routePrefix: `/counterfact/swagger${runner.subdirectory}`,

      swaggerOptions: {
        url: `/counterfact/openapi${runner.subdirectory}${versionQuery}`,
      },
    });
    app.use(async (ctx, next) => {
      if (
        ctx.query.version !== undefined &&
        ctx.query.version !== runner.version
      ) {
        return await next();
      }
      return await swaggerMiddleware(ctx, next);
    });

    if (config.startAdminApi) {
      if (adminApi === undefined) {
        throw new Error(
          "An adminApi adapter is required when startAdminApi is enabled",
        );
      }
      app.use(
        adminApiMiddleware(
          `/_counterfact/api${runner.subdirectory}`,
          runner.registry,
          runner.contextRegistry,
          adminApi,
        ),
      );
    }
  }

  debug("basePath: %s", config.basePath);

  app.use(async (ctx, next) => {
    if (ctx.URL.pathname === "/counterfact") {
      ctx.redirect("/counterfact/swagger");

      return;
    }

    await next();
  });

  app.use(multipartBodyParser());
  const parseBody = bodyParser({
    strict: false,
    // Also parse structured-suffix types such as application/merge-patch+json.
    extendTypes: { json: ["+json"] },
  });
  app.use(async (ctx, next) => {
    await parseBody(ctx, async () => {
      const raw = ctx.request.rawBody;
      const noFraming =
        !ctx.get("transfer-encoding") &&
        Number(ctx.get("content-length") || 0) === 0;
      if (raw === "" || (raw === undefined && noFraming))
        ctx.request.body = undefined;
      await next();
    });
  });

  app.use(async (ctx, next) => {
    await next();

    if (
      ctx.body !== null &&
      ctx.body !== undefined &&
      typeof ctx.body === "object" &&
      !Buffer.isBuffer(ctx.body) &&
      !(ctx.body instanceof Readable)
    ) {
      ctx.body = JSON.stringify(ctx.body, null, 2);
      ctx.type = "application/json";
    }
  });

  const [onlyRunner] = runners;
  if (runners.length === 1 && onlyRunner !== undefined) {
    app.use(
      routesMiddleware(
        onlyRunner.prefix,
        onlyRunner.dispatcher,
        {
          proxyPaths: config.proxyPaths,
          proxyUrl: config.proxyUrl,
        },
        undefined,
        undefined,
        reportFirstApiRequest,
      ),
    );
  } else {
    app.use(
      routesMiddlewareForRunners(
        runners,
        {
          proxyPaths: config.proxyPaths,
          proxyUrl: config.proxyUrl,
        },
        undefined,
        reportFirstApiRequest,
      ),
    );
  }

  return app;
}
