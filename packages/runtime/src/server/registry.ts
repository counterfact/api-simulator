import { numericParameterValue } from "./numeric-parameter.js";
import createDebugger from "debug";

import { ModuleTree } from "./module-tree.js";
import type { Tools } from "./tools.js";
import type { MediaType, ResponseBuilderFactory } from "@counterfact/types";

const debug = createDebugger("counterfact:server:registry");

type HttpMethods =
  | "DELETE"
  | "GET"
  | "HEAD"
  | "OPTIONS"
  | "PATCH"
  | "POST"
  | "PUT"
  | "QUERY"
  | "TRACE";

type RequestMethod = HttpMethods | (string & {});

const DEFAULT_HTTP_METHODS: HttpMethods[] = [
  "DELETE",
  "GET",
  "HEAD",
  "OPTIONS",
  "PATCH",
  "POST",
  "PUT",
  "QUERY",
  "TRACE",
];

interface RequestData {
  auth?: {
    apiKey?: string;
    password?: string;
    username?: string;
  };
  context: unknown;
  cookie: { [name: string]: string | undefined };
  headers: { [key: string]: number | string | boolean };
  matchedPath?: string;
  path?: { [key: string]: number | string | boolean };
  proxy: (url: string) => Promise<{
    body: string;
    contentType: string;
    headers: { [key: string]: string };
    status: number;
  }>;
  query: { [key: string]: number | string | boolean };
  response: ResponseBuilderFactory;
  tools: Tools;
  body?: unknown;
  delay: (milliseconds: number, maxMilliseconds: number) => Promise<void>;
}

interface RequestDataWithBody extends RequestData {
  body?: unknown;
}

type UserDefinedResponse =
  | Promise<CounterfactResponseObject | undefined | string>
  | CounterfactResponseObject
  | undefined
  | string;

interface Module {
  [method: string]:
    ((requestData: RequestDataWithBody) => UserDefinedResponse) | undefined;
  DELETE?: (requestData: RequestData) => UserDefinedResponse;
  GET?: (requestData: RequestData) => UserDefinedResponse;
  HEAD?: (requestData: RequestData) => UserDefinedResponse;
  OPTIONS?: (requestData: RequestData) => UserDefinedResponse;
  PATCH?: (requestData: RequestDataWithBody) => UserDefinedResponse;
  POST?: (requestData: RequestDataWithBody) => UserDefinedResponse;
  PUT?: (requestData: RequestDataWithBody) => UserDefinedResponse;
  QUERY?: (requestData: RequestDataWithBody) => UserDefinedResponse;
  TRACE?: (requestData: RequestData) => UserDefinedResponse;
}

type CounterfactResponseObject = {
  appendedHeaders?: [string, string][];
  body?: AsyncIterable<unknown> | Uint8Array | string;
  content?: {
    body: unknown;
    type: MediaType;
    streamFormat?: "sse";
  }[];
  contentType?: string;
  streamFormat?: "sse";
  // Negotiated JSON strings and nulls need explicit encoding at the HTTP boundary.
  encodeJsonBody?: true;
  headers?: { [key: string]: number | string | string[] };
  status?: number;
};

type RespondTo = ($: RequestData) => Promise<CounterfactResponseObject>;

type MiddlewareFunction = (
  $: RequestData,
  respondTo: RespondTo,
) => Promise<CounterfactResponseObject>;

/**
 * Casts a string URL/header/query parameter value to the type declared in the
 * OpenAPI spec.
 *
 * @param value - The raw parameter value (may already be the correct type when
 *   the HTTP framework has pre-parsed it).
 * @param type - The OpenAPI primitive type string (`"integer"`, `"number"`,
 *   `"boolean"`, or anything else to leave as a string).
 * @returns The value coerced to the appropriate JavaScript type.
 */
function castParameter(value: string | number | boolean, type: string) {
  if (typeof value !== "string") {
    return value;
  }

  if (type === "integer" || type === "number") {
    return numericParameterValue(value, type);
  }

  if (type === "boolean") {
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
  }

  return value;
}

/**
 * Applies {@link castParameter} to every value in a parameters map.
 *
 * @param parameters - Key/value map of raw parameter values.
 * @param parameterTypes - Map from parameter name to its OpenAPI type string.
 * @returns A new object with the same keys and cast values.
 */
function castParameters(
  parameters: { [key: string]: string | number | boolean } = {},
  parameterTypes: Map<string, string> = new Map(),
  caseInsensitive = false,
): Record<string, boolean | number | string> {
  const types = caseInsensitive
    ? new Map(
        Array.from(parameterTypes, ([key, value]) => [
          key.toLowerCase(),
          value,
        ]),
      )
    : parameterTypes;

  return Object.fromEntries(
    Object.entries(parameters).map(([key, value]) => {
      const lookupKey = caseInsensitive ? key.toLowerCase() : key;
      return [key, castParameter(value, types.get(lookupKey) ?? "string")];
    }),
  );
}

/**
 * Central route registry that maps URL patterns to route-handler modules.
 *
 * Routes are stored in a {@link ModuleTree} that supports wildcard path
 * segments (e.g. `{petId}`). The registry also maintains an ordered chain of
 * middleware functions that wrap every route handler execution.
 */
export class Registry {
  private moduleTree = new ModuleTree();

  private exactModuleTree = new ModuleTree(true);

  private middlewares: Map<string, MiddlewareFunction> = new Map();
  private readonly methodNames: Set<string> = new Set(DEFAULT_HTTP_METHODS);

  public constructor() {
    this.middlewares.set("", ($, respondTo) => respondTo($));
  }

  /** Discards runtime routes and middleware before restoring source definitions. */
  public clear(): void {
    this.moduleTree = new ModuleTree();
    this.exactModuleTree = new ModuleTree(true);
    this.middlewares.clear();
    this.methodNames.clear();
    for (const method of DEFAULT_HTTP_METHODS) this.methodNames.add(method);
    this.middlewares.set("", ($, respondTo) => respondTo($));
  }

  /** Returns all registered routes as a flat array of `{ path, methods }` objects. */
  public get routes(): Array<{
    methods: { [key: string]: string };
    path: string;
  }> {
    return [...this.moduleTree.routes, ...this.exactModuleTree.routes].sort(
      (first, second) =>
        first.path
          .replaceAll(/\{|\}/gu, "")
          .localeCompare(second.path.replaceAll(/\{|\}/gu, "")),
    );
  }

  /**
   * Registers (or replaces) the module for a URL pattern.
   *
   * @param url - The URL pattern (e.g. `/pets/{petId}`).
   * @param module - The route-handler module exposing HTTP-method functions.
   */
  public add(url: string, module: Module, exact = false) {
    (exact ? this.exactModuleTree : this.moduleTree).add(url, module);
    for (const methodName of Object.keys(module)) {
      this.methodNames.add(methodName.toUpperCase());
    }
  }

  /**
   * Registers a middleware function that wraps every handler under `url`.
   *
   * Middleware receives `($, respondTo)` where `respondTo` is the next handler
   * in the chain. Setting `url` to `"/"` makes the middleware global.
   *
   * @param url - The path prefix at which this middleware applies.
   * @param callback - The middleware function.
   */
  public addMiddleware(url: string, callback: MiddlewareFunction): void {
    this.middlewares.set(url === "/" ? "" : url, callback);
  }

  public removeMiddleware(url: string): void {
    this.middlewares.delete(url === "/" ? "" : url);
  }

  public requiresExactPath(pattern: string): boolean {
    return this.exactModuleTree.matchPattern(pattern, pattern) !== undefined;
  }

  /**
   * Removes the module registered at `url`.
   *
   * @param url - The URL pattern to deregister.
   */
  public remove(url: string, exact = false) {
    (exact ? this.exactModuleTree : this.moduleTree).remove(url);
  }

  /**
   * Returns `true` when a handler for `method` is registered at `url`.
   *
   * @param method - HTTP method (e.g. `"GET"`).
   * @param url - The request URL.
   */
  private methodFromModule(module: Module | undefined, method: string) {
    if (module === undefined) {
      return undefined;
    }

    return (
      // eslint-disable-next-line security/detect-object-injection -- Route handler dispatch intentionally reads dynamic method exports from locally authored modules.
      module[method] ??
      module[method.toUpperCase()] ??
      module[method.toLowerCase()]
    );
  }

  public exists(method: RequestMethod, url: string) {
    return (
      this.methodFromModule(this.handler(url, method).module, method) !==
      undefined
    );
  }

  public existsForPattern(
    method: RequestMethod,
    url: string,
    pattern: string,
  ): boolean {
    return (
      this.methodFromModule(
        this.handler(url, method, pattern).module,
        method,
      ) !== undefined
    );
  }

  private methodsForPath(url: string): string[] {
    return [...this.methodNames].filter(
      (method) =>
        this.methodFromModule(this.matchRoute(url, method)?.module, method) !==
        undefined,
    );
  }

  private matchRoute(url: string, method: string) {
    const exact = this.exactModuleTree.match(url, method);
    const legacy = this.moduleTree.match(url, method);
    if (!legacy || !exact) return exact ?? legacy;
    const exactParts = exact.matchedPath.split("/");
    const legacyParts = legacy.matchedPath.split("/");
    // Across the two trees, keep literal route segments ahead of wildcards.
    for (const [index, segment] of exactParts.entries()) {
      // eslint-disable-next-line security/detect-object-injection -- The positional index comes from exactParts.entries.
      const legacySegment = legacyParts[index];
      const exactWildcard = segment.startsWith("{");
      const legacyWildcard = legacySegment?.startsWith("{");
      if (exactWildcard !== legacyWildcard)
        return exactWildcard ? legacy : exact;
    }
    return exact;
  }

  /**
   * Finds the best-matching module and extracts path-variable bindings for a
   * given URL and HTTP method.
   *
   * @param url - The incoming request URL.
   * @param method - The HTTP method.
   * @returns An object with `module`, `path` (variable bindings),
   *   `matchedPath`, and `ambiguous` flag.
   */
  public handler(url: string, method: string, pattern?: string) {
    const match =
      pattern === undefined
        ? this.matchRoute(url, method)
        : this.requiresExactPath(pattern)
          ? this.exactModuleTree.matchPattern(url, pattern)
          : this.moduleTree.matchPattern(url, pattern);

    return {
      ambiguous: match?.ambiguous ?? false,
      matchedPath: match?.matchedPath ?? "",
      module: match?.module,
      path: match?.pathVariables ?? {},
    };
  }

  /**
   * Returns `true` when the URL matches a registered module for at least one
   * HTTP method other than `excludeMethod`.
   *
   * Used to decide whether to respond with 405 Method Not Allowed.
   *
   * @param url - The request URL.
   * @param excludeMethod - The method to exclude from the check.
   */
  public pathExistsWithAnyMethod(
    url: string,
    excludeMethod: RequestMethod,
  ): boolean {
    return this.methodsForPath(url).some(
      (method) => method.toUpperCase() !== excludeMethod.toUpperCase(),
    );
  }

  /**
   * Returns a comma-separated list of HTTP methods that have a registered
   * handler at `url`.  Used to populate the `Allow` response header for 405
   * responses.
   *
   * @param url - The request URL.
   */
  public allowedMethods(url: string): string {
    return this.methodsForPath(url).join(", ");
  }

  /**
   * Returns an async function that executes the registered handler for
   * `httpRequestMethod` at `url`, wrapped by all applicable middleware.
   *
   * Path, query, and header parameter values are cast to their declared types
   * before being forwarded to the handler.  The returned function always
   * resolves to a {@link CounterfactResponseObject}.
   *
   * @param httpRequestMethod - The HTTP method to look up.
   * @param url - The incoming request URL (before path-variable substitution).
   * @param parameterTypes - Optional maps from parameter name to OpenAPI type
   *   for each of `header`, `path`, and `query`.
   */
  public endpoint(
    httpRequestMethod: RequestMethod,
    url: string,
    parameterTypes: {
      header?: Map<string, string>;
      path?: Map<string, string>;
      query?: Map<string, string>;
    } = {},
    pattern?: string,
  ) {
    const handler = this.handler(url, httpRequestMethod, pattern);

    debug("handler for %s: %o", url, handler);

    if (handler.ambiguous) {
      return () => ({
        body: `Ambiguous wildcard paths: the request to ${url} matches multiple routes. Please resolve the ambiguity in your API spec or route handlers.`,
        contentType: "text/plain",
        headers: {},
        status: 500,
      });
    }

    const execute = this.methodFromModule(handler.module, httpRequestMethod);

    if (!execute) {
      debug(`Could not find a ${httpRequestMethod} method matching ${url}\n`);
      return () => ({
        body: `Could not find a ${httpRequestMethod} method matching ${url}\n`,
        contentType: "text/plain",
        headers: {},
        status: 404,
      });
    }

    return async ({ ...requestData }: RequestDataWithBody) => {
      const operationArgument: RequestDataWithBody & {
        x?: RequestDataWithBody;
      } = {
        ...requestData,
        headers: castParameters(
          requestData.headers,
          parameterTypes.header,
          true,
        ),
        matchedPath: handler.matchedPath,
        path: castParameters(handler.path, parameterTypes.path),
        query: castParameters(requestData.query, parameterTypes.query),
      };

      operationArgument.x = operationArgument;

      const executeAndNormalizeResponse = async (
        requestData: RequestDataWithBody,
      ) => {
        const result = await execute(requestData);
        if (typeof result === "string") {
          return {
            headers: {},
            status: 200,
            body: result,
            contentType: "text/plain",
          };
        }

        if (typeof result === "undefined") {
          return {
            headers: {},
            body: `The ${httpRequestMethod} function did not return anything. Did you forget a return statement?`,
            status: 500,
          };
        }
        return result;
      };

      const middlewares = this.middlewares;

      function recurse(path: string | null, respondTo: RespondTo) {
        debug("recursing path", path);

        if (path === null) return respondTo;

        const nextPath =
          path === "" ? null : path.slice(0, path.lastIndexOf("/"));

        const middleware = middlewares.get(path);
        if (middleware !== undefined) {
          return recurse(nextPath, ($) => middleware($, respondTo));
        }

        return recurse(nextPath, respondTo);
      }

      return recurse(
        operationArgument.matchedPath ?? "/",
        executeAndNormalizeResponse,
      )(operationArgument);
    };
  }
}

export type {
  CounterfactResponseObject,
  HttpMethods,
  RequestMethod,
  Module,
  RequestDataWithBody,
  MiddlewareFunction,
};
