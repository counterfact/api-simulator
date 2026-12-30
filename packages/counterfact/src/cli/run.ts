import fs from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
/* eslint-disable security/detect-non-literal-fs-filename -- CLI migration cleanup operates on known child directories under config.basePath. */

import type {
  ClientGenerationOptions,
  SchemaTypeOptions,
} from "@counterfact/generator";
import {
  isPathParameterStyle,
  PATH_PARAMETER_STYLES,
  type PathParameterStyle,
} from "@counterfact/openapi";
import { Command, InvalidArgumentError } from "commander";
import createDebug from "debug";
import open from "open";

import { counterfact, type SpecConfig } from "../app.js";
import { pathsToRoutes } from "../migrate/paths-to-routes.js";
import { updateRouteTypes } from "../migrate/update-route-types.js";
import { pathResolve } from "../util/forward-slash-path.js";
import { loadConfigFile } from "../util/load-config-file.js";
import { checkForUpdates } from "./check-for-updates.js";
import { resolveClientOptions, resolveTypeOptions } from "./client-options.js";
import {
  generateHttpClientOnly,
  HTTP_CLIENT_ONLY_CONFLICTING_OPTIONS,
  validateHttpClientOnlyOptions,
} from "./generate-http-client-only.js";
import {
  generateStandalone,
  STANDALONE_CONFLICTING_OPTIONS,
  validateStandaloneOptions,
} from "./generate-standalone.js";
import { runIntro } from "./intro.js";
import {
  createGeneratedArtifactsSummary,
  createRuntimeProgressMessage,
  createStartupOutput,
  createStartupReporter,
  createSwaggerUrls,
  createWatchSummary,
  shouldUseColor,
} from "./startup-output.js";
import {
  getOrCreateTelemetryIdentity,
  hashTelemetryLocation,
  isTelemetryEnabled,
  sendTelemetry,
  sendTelemetryAndWait,
  type StartupTelemetryProperties,
} from "./telemetry.js";

const debug = createDebug("counterfact:cli:run");

const __dirname = dirname(fileURLToPath(import.meta.url));

const DEFAULT_PORT = 3100;

/**
 * Validates the `pathParameterStyle` option. Values from a config file bypass
 * Commander's argument parser, so they are checked here as well.
 *
 * @throws When `value` is defined but not a supported style.
 */
export function resolvePathParameterStyle(
  value: unknown,
): PathParameterStyle | undefined {
  if (value === undefined || isPathParameterStyle(value)) return value;

  throw new Error(
    `Invalid path parameter style ${JSON.stringify(value)}. Expected one of: ${PATH_PARAMETER_STYLES.join(", ")}.`,
  );
}

type SpecOptionEntry = {
  source: string;
  prefix?: string;
  group?: string;
  version?: string;
  overlays?: string[];
};
type SpecOption = string | SpecOptionEntry | SpecOptionEntry[] | undefined;

/**
 * Normalises the `spec` option (as read from a config file or the `--spec`
 * CLI flag) into an array of {@link SpecConfig} objects, or `undefined` when
 * the option is a plain string (single OpenAPI document path).
 *
 * - **Array**: each entry is mapped to `{source, prefix, group, version, overlays}` with defaults.
 * - **Object**: wrapped in a single-element array.
 * - **String / undefined**: returns `undefined` — caller handles the string
 *   case (it shifts the positional argument) and the `undefined` case
 *   (single spec derived from config).
 *
 * Note: `prefix` is intentionally left `undefined` when not supplied so that
 * `normalizeSpecs` (in `app.ts`) can apply the root-prefix default.
 */
export function normalizeSpecOption(
  specOption: SpecOption,
): SpecConfig[] | undefined {
  if (Array.isArray(specOption)) {
    return specOption.map((entry) => ({
      source: entry.source,
      prefix: entry.prefix,
      group: entry.group ?? "",
      version: entry.version,
      overlays: entry.overlays,
    }));
  }

  if (
    typeof specOption === "object" &&
    specOption !== null &&
    "source" in specOption
  ) {
    return [
      {
        source: specOption.source,
        prefix: specOption.prefix,
        group: specOption.group ?? "",
        version: specOption.version,
        overlays: specOption.overlays,
      },
    ];
  }

  return undefined;
}

/**
 * Subset of resolved CLI options that are intentionally included in startup
 * telemetry. Only non-sensitive flags are captured and all values are sent as
 * booleans/numbers (no raw file paths or free-form user input) to preserve
 * privacy while still allowing high-level usage analysis.
 */
type StartupTelemetryOptions = {
  alwaysFakeOptionals?: boolean;
  buildCache?: boolean;
  generate?: boolean;
  generateClient?: boolean;
  generateHttpClient?: boolean;
  generateRoutes?: boolean;
  generateTypes?: boolean;
  open?: boolean;
  port: number;
  prune?: boolean;
  repl?: boolean;
  serve?: boolean;
  updateCheck: boolean;
  validateRequest: boolean;
  validateResponse: boolean;
  watch?: boolean;
  watchRoutes?: boolean;
  watchTypes?: boolean;
};

export function buildStartupTelemetryProperties(
  options: StartupTelemetryOptions,
  source: string,
  version: string,
  locationHashKey: string,
  specs?: SpecConfig[],
): StartupTelemetryProperties {
  const apiSources = specs?.map((spec) => spec.source) ?? [source];
  const apiFileLocationHashes = apiSources
    .filter((apiSource) => apiSource !== "_")
    .map((apiSource) => hashTelemetryLocation(apiSource, locationHashKey));

  return {
    alwaysFakeOptionals: Boolean(options.alwaysFakeOptionals),
    apiFileLocationHashes,
    buildCache: Boolean(options.buildCache),
    generateClient: Boolean(options.generateClient),
    generateHttpClient: Boolean(options.generateHttpClient),
    generateRoutes:
      Boolean(options.generate) || Boolean(options.generateRoutes),
    generateTypes:
      Boolean(options.generate) ||
      Boolean(options.generateTypes) ||
      Boolean(options.generateHttpClient),
    mode:
      specs !== undefined
        ? "multi-spec"
        : source === "_"
          ? "without-openapi"
          : "single-spec",
    sourceKind:
      specs !== undefined
        ? "multi-spec"
        : source === "_"
          ? "without-openapi"
          : /^https?:\/\//u.test(source)
            ? "remote"
            : "local",
    specCount: apiSources.length,
    openBrowser: Boolean(options.open),
    port: options.port,
    prune: Boolean(options.prune),
    repl: Boolean(options.repl),
    serve: Boolean(options.serve),
    updateCheck: Boolean(options.updateCheck),
    validateRequest: Boolean(options.validateRequest),
    validateResponse: Boolean(options.validateResponse),
    version,
    watchRoutes: Boolean(options.watch) || Boolean(options.watchRoutes),
    watchTypes: Boolean(options.watch) || Boolean(options.watchTypes),
  };
}

/**
 * Builds the Commander program with all CLI options and the action handler.
 * Factored out of `runCli` so it is easy to test or extend.
 *
 * @param version - Package version string shown in `--version` output.
 */
function buildProgram(
  version: string,
  tagline: string,
  noArguments: boolean,
  onServerReady?: (port: number) => Promise<void>,
): Command {
  const program = new Command();

  async function main(source: string, destination: string): Promise<void> {
    debug("executing the main function");

    const options = program.opts<{
      adminApi: boolean;
      adminApiToken?: string;
      alwaysFakeOptionals?: boolean;
      apiClassName?: string;
      buildCache?: boolean;
      config?: string;
      enumStyle?: string;
      generate?: boolean;
      generateClient?: boolean;
      generateHttpClient?: boolean;
      generateHttpClientOnly?: boolean;
      generateRoutes?: boolean;
      generateSchemasOnly?: boolean;
      generateTypes?: boolean;
      ignoreNullable?: boolean;
      moduleClassSuffix?: string;
      moduleNameFirstTag?: boolean;
      moduleNameIndex?: number;
      open?: boolean;
      overlay?: string[];
      pathParameterStyle?: unknown;
      port: number;
      preferInterfaces?: boolean;
      prefix: string;
      prune?: boolean;
      proxyUrl?: string;
      repl?: boolean;
      serve?: boolean;
      spec?: SpecOption;
      typePrefix?: string;
      typeSuffix?: string;
      updateCheck: boolean;
      validateRequest: boolean;
      unwrapResponseData?: boolean;
      validateResponse: boolean;
      validationJsdoc?: boolean;
      watch?: boolean;
      watchRoutes?: boolean;
      watchTypes?: boolean;
    }>();

    // Load the config file (counterfact.yaml by default, or --config <path>).
    // CLI options always take precedence over config file settings.
    const configFilePath = resolve(options.config ?? "counterfact.yaml");
    const fileConfig = await loadConfigFile(
      configFilePath,
      options.config !== undefined,
    );
    debug("fileConfig: %o", fileConfig);
    // Even an empty config file signals an existing project. Only a truly
    // argument-free, unconfigured invocation enters the first-run flow.
    if (noArguments && !fs.existsSync(configFilePath)) {
      const selection = await runIntro();
      if (selection === undefined) return;
      ({ source, destination } = selection);
      options.port = selection.port;
    }

    // One-shot generation never checks for updates.
    const schemasOnly =
      (options.generateSchemasOnly ?? fileConfig["generateSchemasOnly"]) ===
      true;
    const clientOnly =
      (options.generateClient ?? fileConfig["generateClient"]) === true;
    const httpClientOnly =
      (options.generateHttpClientOnly ??
        fileConfig["generateHttpClientOnly"]) === true;

    const updateCheckPromise =
      options.updateCheck === false ||
      schemasOnly ||
      clientOnly ||
      httpClientOnly
        ? Promise.resolve()
        : checkForUpdates(version);

    const knownOptionKeys = new Set(
      program.options.map((option) => option.attributeName()),
    );

    // Apply config file values for any option that was not explicitly set on
    // the command line (i.e. its source is "default" or it was never defined).
    for (const [key, value] of Object.entries(fileConfig)) {
      if (!knownOptionKeys.has(key)) {
        debug("ignoring unknown config key %s", key);
        continue;
      }

      const optionSource = program.getOptionValueSource(key);

      if (optionSource !== "cli") {
        // eslint-disable-next-line security/detect-object-injection -- key is validated against known Commander option names above.
        (options as Record<string, unknown>)[key] = value;
      }
    }

    // If the config file specifies a destination and none was given on the CLI,
    // use it (destination has no Commander option — it's a positional argument).
    if (fileConfig["destination"] !== undefined && destination === ".") {
      destination = String(fileConfig["destination"]);
    }

    // --spec takes precedence over the positional [openapi.yaml] argument.
    // When --spec is provided as a string, the [openapi.yaml] positional slot
    // shifts to become the [destination] argument (so `counterfact --spec
    // api.yaml ./api` works the same as `counterfact api.yaml ./api`).
    //
    // When --spec / the config file's `spec` key is an object or array of
    // objects ({source, prefix, group}), it describes multiple API specs and
    // is passed directly to counterfact() as the `specs` argument.

    const specs = normalizeSpecOption(options.spec);

    if (specs === undefined && typeof options.spec === "string") {
      // CLI --spec flag: a string path to a single OpenAPI document.
      if (source !== "_") {
        destination = source;
      }
      source = options.spec;
    }

    const destinationPath = pathResolve(destination);
    const basePath = pathResolve(destinationPath);

    let pathParameterStyle: PathParameterStyle | undefined;
    let typeOptions: SchemaTypeOptions;

    try {
      pathParameterStyle = resolvePathParameterStyle(
        options.pathParameterStyle,
      );
      typeOptions = resolveTypeOptions(options);
    } catch (error) {
      process.stderr.write(
        `\n❌ ${error instanceof Error ? error.message : String(error)}\n\n`,
      );
      process.exit(1);
    }

    const startupOutput = createStartupOutput(
      shouldUseColor({
        isTTY: process.stdout.isTTY,
        noColor: process.env["NO_COLOR"],
      }),
    );

    /**
     * Splits the enabled options in `candidates` into flags typed on the
     * command line, which contradict a one-shot run, and config-file defaults
     * for the normal workflow, which simply do not apply to it.
     */
    function partitionOneShotConflicts(candidates: readonly string[]): {
      conflictingOptions: string[];
      ignoredConfigOptions: string[];
    } {
      const conflictingOptions: string[] = [];
      const ignoredConfigOptions: string[] = [];

      for (const option of candidates) {
        // eslint-disable-next-line security/detect-object-injection -- option names come from a local allowlist.
        if (!(options as Record<string, unknown>)[option]) continue;

        (program.getOptionValueSource(option) === "cli"
          ? conflictingOptions
          : ignoredConfigOptions
        ).push(option);
      }

      return { conflictingOptions, ignoredConfigOptions };
    }

    if (schemasOnly || clientOnly) {
      const flag = clientOnly ? "--generate-client" : "--generate-schemas-only";
      const { conflictingOptions, ignoredConfigOptions } =
        partitionOneShotConflicts(STANDALONE_CONFLICTING_OPTIONS);

      try {
        if (schemasOnly && clientOnly) {
          throw new Error(
            "--generate-client cannot be combined with --generate-schemas-only.",
          );
        }
        validateStandaloneOptions({
          flag,
          conflictingOptions,
          destinationProvided:
            fileConfig["destination"] !== undefined ||
            program.args.includes(destination),
          source,
          specs,
        });

        if (ignoredConfigOptions.length > 0) {
          process.stderr.write(
            `ℹ️  Ignoring config file options that do not apply to ${flag}: ${ignoredConfigOptions.join(", ")}\n`,
          );
        }

        const count = await generateStandalone({
          target: clientOnly ? "client" : "schemas",
          basePath,
          overlays: options.overlay ?? [],
          moduleNameFirstTag: options.moduleNameFirstTag,
          moduleNameIndex: options.moduleNameIndex,
          pathParameterStyle,
          source,
          specs,
          typeOptions,
        });

        process.stdout.write(
          `${
            clientOnly
              ? startupOutput.success(`Generated Fetch client (${count} files)`)
              : count === 0
                ? startupOutput.warning("No schemas found; nothing was written")
                : startupOutput.success(
                    `Generated ${count} schema file${count === 1 ? "" : "s"}`,
                  )
          }\n`,
        );
      } catch (error) {
        process.stderr.write(
          `\n${startupOutput.error(`❌ ${error instanceof Error ? error.message : String(error)}`)}\n\n`,
        );
        process.exit(1);
      }

      return;
    }

    if (httpClientOnly) {
      const { conflictingOptions, ignoredConfigOptions } =
        partitionOneShotConflicts(HTTP_CLIENT_ONLY_CONFLICTING_OPTIONS);

      try {
        validateHttpClientOnlyOptions({ conflictingOptions, source, specs });

        if (ignoredConfigOptions.length > 0) {
          process.stderr.write(
            `ℹ️  Ignoring config file options that do not apply to --generate-http-client-only: ${ignoredConfigOptions.join(", ")}\n`,
          );
        }

        const written = await generateHttpClientOnly({
          basePath,
          clientOptions: resolveClientOptions(options),
          overlays: options.overlay ?? [],
          pathParameterStyle,
          source,
          specs,
          typeOptions,
        });

        process.stdout.write(
          `${startupOutput.success(
            `Generated a standalone HTTP client (${written.length} files)`,
          )}\n`,
        );
      } catch (error) {
        process.stderr.write(
          `\n${startupOutput.error(`❌ ${error instanceof Error ? error.message : String(error)}`)}\n\n`,
        );
        process.exit(1);
      }

      return;
    }

    // If no action-related option is provided, default to all options.
    const actions = ["repl", "serve", "watch", "generate", "buildCache"];
    if (
      !Object.keys(options).some((argument) =>
        actions.some((action) => argument.startsWith(action)),
      )
    ) {
      for (const action of actions) {
        // eslint-disable-next-line security/detect-object-injection -- action names come from the local allowlist above.
        (options as Record<string, unknown>)[action] = true;
      }
    }

    debug("options: %o", options);
    debug("source: %s", source);
    debug("destination: %s", destination);

    const telemetryEnabled = isTelemetryEnabled();
    const startupTelemetryProperties = telemetryEnabled
      ? buildStartupTelemetryProperties(
          options,
          source,
          version,
          getOrCreateTelemetryIdentity().locationHashKey,
          specs,
        )
      : undefined;

    let clientOptions: ClientGenerationOptions | false = false;

    if (options.generateHttpClient) {
      try {
        clientOptions = resolveClientOptions(options);
      } catch (error) {
        process.stderr.write(
          `\n❌ ${error instanceof Error ? error.message : String(error)}\n\n`,
        );
        process.exit(1);
      }
    }

    const openBrowser = options.open;
    const origin = `http://localhost:${options.port}`;
    const url = `${origin}${options.prefix}`;
    const guiUrl = `${origin}/counterfact/`;

    const config = {
      adminApiToken:
        options.adminApiToken ??
        process.env["COUNTERFACT_ADMIN_API_TOKEN"] ??
        "",
      alwaysFakeOptionals: options.alwaysFakeOptionals ?? false,
      basePath,

      generate: {
        moduleNameFirstTag: options.moduleNameFirstTag,
        moduleNameIndex: options.moduleNameIndex,
        routes:
          Boolean(options.generate) ||
          Boolean(options.generateRoutes) ||
          Boolean(options.watch) ||
          Boolean(options.watchRoutes) ||
          Boolean(options.buildCache),

        types:
          Boolean(options.generate) ||
          Boolean(options.generateTypes) ||
          Boolean(options.generateHttpClient) ||
          Boolean(options.watch) ||
          Boolean(options.watchTypes) ||
          Boolean(options.buildCache),

        prune: Boolean(options.prune),

        httpClient: clientOptions,

        typeOptions,
      },

      openApiPath: source,
      overlays: options.overlay ?? [],
      pathParameterStyle,
      port: options.port,
      proxyPaths: new Map([["", Boolean(options.proxyUrl)]]),
      proxyUrl: options.proxyUrl ?? "",
      prefix: options.prefix,
      startAdminApi: options.adminApi,
      startRepl: Boolean(options.repl),
      startServer: Boolean(options.serve),
      buildCache: Boolean(options.buildCache),
      validateRequests: options.validateRequest !== false,
      validateResponses: options.validateResponse !== false,

      watch: {
        routes: Boolean(options.watch) || Boolean(options.watchRoutes),
        types: Boolean(options.watch) || Boolean(options.watchTypes),
      },
    };

    const configForLogging = {
      ...config,
      adminApiToken: config.adminApiToken ? "[REDACTED]" : "",
    };

    debug("loading counterfact (%o)", configForLogging);

    const startupReporter = createStartupReporter(
      startupOutput,
      process.stdout,
      process.stderr,
    );
    const writeStartupLine = (line: string) => {
      process.stdout.write(`${line}\n`);
    };
    const writeWarning = (message: string) => {
      process.stderr.write(`${startupOutput.warning(message)}\n`);
    };
    const hasOpenApi =
      specs?.some((spec) => spec.source !== "_") ?? source !== "_";
    const swaggerUrls = createSwaggerUrls(
      origin,
      specs ?? [{ source, group: "" }],
    );

    writeStartupLine(startupOutput.title(version));
    writeStartupLine(tagline);
    writeStartupLine("");

    if (startupTelemetryProperties !== undefined) {
      sendTelemetry({
        event: "counterfact_start_attempted",
        properties: startupTelemetryProperties,
      });
    }

    if (config.startAdminApi && !config.adminApiToken) {
      writeWarning(
        "⚠️  WARNING: The admin API is enabled without an authentication token.\n" +
          "   Any process on this machine can read and modify server state via /_counterfact/api/*.\n" +
          "   Set --admin-api-token or COUNTERFACT_ADMIN_API_TOKEN to restrict access.",
      );
      process.stderr.write("\n");
    }

    let didMigrate = false;

    if (fs.existsSync(join(config.basePath, "paths"))) {
      await startupReporter.step(
        "Updating legacy project layout…",
        async () => {
          await pathsToRoutes(config.basePath);
          await fs.promises.rmdir(join(config.basePath, "paths"), {
            recursive: true,
          });
          await fs.promises.rmdir(join(config.basePath, "path-types"), {
            recursive: true,
          });
          await fs.promises.rmdir(join(config.basePath, "components"), {
            recursive: true,
          });
        },
      );
      didMigrate = true;
      writeStartupLine(startupOutput.success("Legacy project layout updated"));
    }

    const { start, startRepl, status } = await (async () => {
      try {
        return await startupReporter.step(
          hasOpenApi
            ? "Reading OpenAPI document…"
            : "Preparing spec-free mock…",
          () => counterfact(config, specs),
        );
      } catch (error) {
        await sendTelemetryAndWait({
          event: "counterfact_start_failed",
          properties: { failureCategory: "initialization" },
        });
        process.stderr.write(
          `\n${startupOutput.error(`❌ ${error instanceof Error ? error.message : String(error)}`)}\n\n`,
        );
        process.exit(1);
      }
    })();
    writeStartupLine(
      startupOutput.success(
        hasOpenApi ? "OpenAPI document ready" : "Spec-free mock ready",
      ),
    );

    debug("loaded counterfact", configForLogging);

    // Migrate route type imports if needed.
    debug("checking if route type migration is needed");
    let didMigrateRouteTypes = false;
    for (const spec of specs ?? [
      { source: config.openApiPath, group: "", overlays: config.overlays },
    ]) {
      const migrated = await updateRouteTypes(
        join(config.basePath, spec.group),
        spec.source,
        spec.overlays,
      );
      didMigrateRouteTypes = migrated || didMigrateRouteTypes;
    }
    debug("route type migration check complete: %s", didMigrateRouteTypes);
    if (didMigrateRouteTypes) {
      writeStartupLine(startupOutput.success("Route type imports updated"));
    }

    if (telemetryEnabled) {
      writeWarning(
        "⚠️  Counterfact collects anonymous usage telemetry.\n" +
          "   Learn more and how to disable: https://counterfact.dev/telemetry-discussion",
      );
    }

    debug("starting server");
    try {
      await startupReporter.step(
        createRuntimeProgressMessage(config, hasOpenApi),
        () => start(config),
      );
    } catch (error) {
      await sendTelemetryAndWait({
        event: "counterfact_start_failed",
        properties: {
          failureCategory:
            error instanceof Error &&
            "code" in error &&
            error.code === "EADDRINUSE"
              ? "port-in-use"
              : "runtime-start",
        },
      });
      process.stderr.write(
        `\n${startupOutput.error(`❌ ${error instanceof Error ? error.message : String(error)}`)}\n\n`,
      );
      process.exit(1);
    }
    debug("started server");

    const generatedArtifactsSummary = createGeneratedArtifactsSummary(
      config,
      hasOpenApi,
    );
    if (generatedArtifactsSummary !== undefined) {
      writeStartupLine(startupOutput.success(generatedArtifactsSummary));
    }

    if (config.startServer) {
      writeStartupLine(startupOutput.success("Mock server", url));
      for (const swaggerUrl of swaggerUrls) {
        writeStartupLine(startupOutput.success("Swagger UI", swaggerUrl));
      }
      await onServerReady?.(status().address?.port ?? options.port);
    }

    const watchSummary = createWatchSummary(config, hasOpenApi);
    if (watchSummary !== undefined) {
      writeStartupLine(startupOutput.success(watchSummary));
    }

    if (startupTelemetryProperties !== undefined) {
      sendTelemetry({
        event: "counterfact_started",
        properties: startupTelemetryProperties,
      });
    }

    await updateCheckPromise;

    if (config.startRepl) {
      startRepl();
    }

    if (openBrowser) {
      debug("opening browser");
      await open(guiUrl);
      debug("opened browser");
    }

    if (didMigrate) {
      process.stdout.write("\n\n\n*******************************\n");
      process.stdout.write("MIGRATING TO NEW FILE STRUCTURE\n\n");
      process.stdout.write(
        "In preparation for version 1.0, Counterfact has migrated to a new file structure.\n",
      );
      process.stdout.write(
        "- The paths directory has been renamed to routes.\n",
      );
      process.stdout.write(
        "- The path-types and components directories are now stored under types.\n",
      );
      process.stdout.write("Your files have automatically been migrated.\n");
      process.stdout.write(
        "Please report any issues to https://github.com/pmcelhaney/counterfact/issues\n",
      );
      process.stdout.write("*******************************\n\n\n");
    }

    if (didMigrateRouteTypes) {
      process.stdout.write("\n\n\n*******************************\n");
      process.stdout.write("MIGRATING ROUTE TYPE IMPORTS\n\n");
      process.stdout.write(
        "Operation types now use stable HTTP_<METHOD> names.\n",
      );
      process.stdout.write(
        "Your route files have been automatically updated to use the new type names.\n",
      );
      process.stdout.write("Example: 'getPetById' is now 'HTTP_GET'.\n");
      process.stdout.write(
        "Please review the changes and report any issues to:\n",
      );
      process.stdout.write(
        "https://github.com/pmcelhaney/counterfact/issues\n",
      );
      process.stdout.write("*******************************\n\n\n");
    }
  }

  program
    .name("counterfact")
    .description(
      "Counterfact is a tool for mocking REST APIs in development. See https://counterfact.dev for more info.",
    )
    .version(version)
    .argument(
      "[openapi.yaml]",
      'path or URL to OpenAPI document or "_" to run without OpenAPI',
      "_",
    )
    .argument("[destination]", "path to generated code", ".")
    .option(
      "-p, --port <number>",
      "server port number",
      (v) => Number(v),
      DEFAULT_PORT,
    )
    .option("-o, --open", "open a browser")
    .option("-g, --generate", "generate all code for both routes and types")
    .option(
      "--generate-schemas-only",
      "write only the #/components/schemas types, directly into [destination] (requires a destination; no routes, scenarios, or server)",
    )
    .option(
      "--generate-client",
      "generate a standalone Fetch client (requires a destination)",
    )
    .option(
      "--module-name-first-tag",
      "group named SDK operations by their first tag",
    )
    .option(
      "--module-name-index <index>",
      "group named SDK operations by a zero-based path segment",
      (value) => {
        if (!/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value))) {
          throw new InvalidArgumentError(
            "expected a non-negative safe integer",
          );
        }
        return Number(value);
      },
    )
    .option(
      "--generate-http-client-only",
      "write only a standalone HTTP client: [destination]/http-client.ts, one class per module in [destination]/clients, and the schema types in [destination]/types, as --generate-schemas-only writes them (no routes, shared types, scenarios, or server)",
    )
    .option("--generate-types", "generate types")
    .option("--generate-routes", "generate routes")
    .option(
      "--generate-http-client",
      "generate an HTTP client with one class per module in http-client/ (also generates types)",
    )
    .option(
      "--unwrap-response-data",
      "client methods resolve with the response body instead of the response",
    )
    .option(
      "--api-class-name <name>",
      "name of the class that combines every client module (default Api)",
    )
    .option(
      "--module-class-suffix <suffix>",
      "appended to every client module class name (e.g. Client for UsersClient)",
    )
    .option(
      "--type-prefix <prefix>",
      "prepended to every client data contract type name",
    )
    .option(
      "--type-suffix <suffix>",
      "appended to every client data contract type name (e.g. Dto for UserDto)",
    )
    .option(
      "--enum-style <style>",
      "declare enums that name their members (x-enumNames) as a union (default), enum, or const",
    )
    .option("--ignore-nullable", "omit | null from nullable schema types")
    .option(
      "--prefer-interfaces",
      "declare named object schemas as interfaces instead of type aliases",
    )
    .option(
      "--validation-jsdoc",
      "document schema constraints such as minLength and pattern in JSDoc",
    )
    .option("-w, --watch", "generate + watch all code for changes")
    .option("--watch-types", "generate + watch types for changes")
    .option("--watch-routes", "generate + watch routes for changes")
    .option("-s, --serve", "start the server")
    .option(
      "-b, --build-cache",
      "builds the cache of compiled routes and types",
    )
    .option("--admin-api", "enable the admin API at /_counterfact/api/*")
    .option("-r, --repl", "start the REPL")
    .option("--proxy-url <string>", "proxy URL")
    .option(
      "--admin-api-token <string>",
      "bearer token required for /_counterfact/api/* endpoints (defaults to COUNTERFACT_ADMIN_API_TOKEN)",
    )
    .option(
      "--prefix <string>",
      "base path from which routes will be served (e.g. /api/v1)",
      "",
    )
    .option(
      "--always-fake-optionals",
      "random responses will include optional fields",
    )
    .option(
      "--prune",
      "remove route files that no longer exist in the OpenAPI spec",
    )
    .option(
      "--path-parameter-style <style>",
      'spell path parameters in route and type file names as {id} ("braces", the default) or _id_ ("underscore")',
      (value: string) => {
        try {
          return resolvePathParameterStyle(value);
        } catch (error) {
          throw new InvalidArgumentError((error as Error).message);
        }
      },
    )
    .option(
      "--spec <string>",
      "path or URL to OpenAPI document (alternative to the positional [openapi.yaml] argument)",
    )
    .option(
      "--overlay <path>",
      "path or URL to an OpenAPI overlay file to apply (repeatable)",
      (value: string, previous: string[]) => [...previous, value],
      [] as string[],
    )
    .option("--no-update-check", "disable the npm update check on startup")
    .option(
      "--no-validate-request",
      "disable request validation against the OpenAPI spec",
    )
    .option(
      "--no-validate-response",
      "disable response validation against the OpenAPI spec",
    )
    .option(
      "--config <path>",
      "path to a counterfact.yaml config file (default: counterfact.yaml in the current directory)",
    )
    .action(main);

  return program;
}

/**
 * Entry point for the Counterfact CLI.
 *
 * Reads the package version and a random tagline, then hands off to Commander to parse `argv` and
 * invoke the action handler.
 *
 * @param argv - Raw argument vector, typically `process.argv`.
 * @param onServerReady - Optional callback for development tools that share the mock server.
 */
export async function runCli(
  argv: string[],
  onServerReady?: (port: number) => Promise<void>,
): Promise<void> {
  // Read version from package.json.
  // src/cli/ and dist/cli/ are both two levels below the project root,
  // so "../../package.json" resolves correctly in both environments.
  const packageJson = JSON.parse(
    await fs.promises.readFile(
      resolve(__dirname, "../../package.json"),
      "utf8",
    ),
  ) as { version: string };
  const version = packageJson.version;

  let tagline = "counterfact — mock API server";
  try {
    const taglinesFile = await fs.promises.readFile(
      resolve(__dirname, "../../bin/taglines.txt"),
      "utf8",
    );
    const taglines = taglinesFile
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter(Boolean);
    tagline =
      taglines.at(Math.floor(Math.random() * taglines.length)) ?? tagline;
  } catch {
    // A missing optional tagline file must not prevent startup.
  }

  debug("running counterfact CLI v%s", version);

  const program = buildProgram(
    version,
    tagline,
    argv.length === 2,
    onServerReady,
  );
  await program.parseAsync(argv);
}
