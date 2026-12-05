import { type FSWatcher, watch } from "chokidar";
import createDebug from "debug";
import { getLocalOpenApiSourcePaths } from "@counterfact/openapi";

import {
  generateFetchClient,
  type SchemaTypeOptions,
} from "@counterfact/generator";
import { pathJoin } from "../util/forward-slash-path.js";
import { prepareCache, registerMockRoutes } from "./mock-routes.js";
import { Repository } from "./repository.js";
import { Specification } from "@counterfact/generator/typescript";
import { waitForEvent } from "./wait-for-event.js";
import { CHOKIDAR_OPTIONS } from "./watch-options.js";

const debug = createDebug("counterfact:typescript-generator:generate");

export interface GenerateOptions {
  prune?: boolean;
  routes?: boolean;
  types?: boolean;
  typeOptions?: SchemaTypeOptions;
}

/**
 * Orchestrates the code-generation pipeline and optional file-system watching.
 *
 * When {@link watch} is called, Counterfact watches the source OpenAPI document
 * for changes and re-runs code generation automatically.  `"generate"` and
 * `"failed"` events are emitted after each attempt.
 */
export class CodeGenerator extends EventTarget {
  private readonly openapiPath: string;

  private readonly destination: string;

  private readonly version: string;

  private readonly overlays: readonly string[];

  private readonly generateOptions: GenerateOptions;

  private watcher: FSWatcher | undefined;

  public constructor(
    openApiPath: string,
    destination: string,
    generateOptions: GenerateOptions,
    version = "",
    overlays: readonly string[] = [],
  ) {
    super();
    this.openapiPath = openApiPath;
    this.destination = destination;
    this.version = version;
    this.overlays = overlays;
    this.generateOptions = generateOptions;
  }

  private async loadSpecification(): Promise<Specification> {
    const specification = await Specification.fromFile(
      this.openapiPath,
      this.overlays,
    );
    specification.typeOptions = this.generateOptions.typeOptions ?? {};
    return specification;
  }

  /**
   * Runs the main code-generation pipeline once and resolves when complete.
   *
   * Loads the OpenAPI spec from `openapiPath`, optionally prunes defunct route
   * files, and generates the mock server’s routes and types in `destination`.
   * Type generation also writes the corresponding Fetch client.
   *
   * @param repository - Injectable repository instance; defaults to a fresh one
   *   (primarily useful in tests).
   */
  public async generate(
    repository = new Repository(),
    deferWrite = false,
  ): Promise<void> {
    const { destination } = this;

    debug("generating code from %s to %s", this.openapiPath, destination);

    await prepareCache(destination);

    debug("creating specification from %s", this.openapiPath);

    const specification = await this.loadSpecification();

    debug("created specification: $o", specification);

    await registerMockRoutes(specification, repository, this.version);

    if (!deferWrite) {
      await this.finishGeneration(repository);
    }

    if (this.generateOptions.types) {
      await generateFetchClient(
        specification,
        pathJoin(destination, "client"),
        this.version,
      );
    }

    debug("finished writing the files");
  }

  /** Write the complete shared route layout once all versions have registered. */
  public async finishGeneration(repository: Repository): Promise<void> {
    await repository.writeFiles(this.destination, {
      ...this.generateOptions,
      keepVersionsFile: this.version !== "",
    });
  }

  /**
   * Starts watching the OpenAPI document and any overlay files for changes.
   *
   * Has no effect when neither source is watchable (for example, an HTTP
   * OpenAPI source with no local overlays).
   * Resolves once the watcher is ready.
   * A caller may supply regeneration for a whole group of versioned sources.
   */
  public async watch(regenerate: () => Promise<void> = () => this.generate()) {
    const watchablePaths = getLocalOpenApiSourcePaths([
      this.openapiPath,
      ...this.overlays,
    ]);

    if (watchablePaths.length === 0) {
      return;
    }

    this.watcher = watch(watchablePaths, CHOKIDAR_OPTIONS).on("change", () => {
      void regenerate().then(
        () => {
          this.dispatchEvent(new Event("generate"));

          return true;
        },
        () => {
          this.dispatchEvent(new Event("failed"));

          return false;
        },
      );
    });

    await waitForEvent(this.watcher, "ready");
  }

  /** Closes the file-system watcher. */
  public async stopWatching(): Promise<void> {
    await this.watcher?.close();
  }
}
