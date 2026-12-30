import {
  routePathToFilePath,
  type PathParameterStyle,
} from "@counterfact/openapi";
import createDebug from "debug";

import { CaseLayout } from "./case-layout.js";
import { assertSafeRepositoryPath } from "./output-path.js";
import { Script } from "./script.js";

const debug = createDebug("counterfact:server:repository");

/**
 * Spells the path parameters in a repository-relative path (with its
 * extension) as `style` names them on the file system.
 */
export function repositoryFilePath(
  path: string,
  style: PathParameterStyle,
): string {
  if (style === "braces") return path;
  const extension =
    [".types.ts", ".ts"].find((suffix) => path.endsWith(suffix)) ?? "";
  // Route paths only have whole-segment parameters by now (the generator
  // rejects the rest), but a module named after a reference into #/paths,
  // such as types/paths/~1pets~1{petId}/get/…, embeds braces in a segment.
  // A JSON pointer spells every literal "~" as "~0", so "~2" and "~3" never
  // occur in one and can stand for "{" and "}" without a collision.
  return (
    routePathToFilePath(path.slice(0, path.length - extension.length), style)
      .replaceAll("{", "~2")
      .replaceAll("}", "~3") + extension
  );
}

/** Registers TypeScript modules and resolves their asynchronous exports. */
export class ScriptRegistry {
  public scripts = new Map<string, Script<this>>();
  private readonly layout = new CaseLayout();
  private readonly caseFoldedScripts = new Map<string, Script<this>>();

  public constructor(
    private readonly caseFoldedPrefix: string,
    public pathParameterStyle: PathParameterStyle = "braces",
  ) {}

  public outputPath(logical: string): string {
    logical = repositoryFilePath(logical, this.pathParameterStyle);
    return logical.startsWith(this.caseFoldedPrefix)
      ? this.layout.file(logical)
      : logical;
  }

  /** Returns the existing script for a relative path or registers a new one. */
  public get(path: string): Script<this> {
    debug("getting script at %s", path);

    assertSafeRepositoryPath(path);
    path = repositoryFilePath(path, this.pathParameterStyle);
    // The preferred spelling can still change as modules are registered.
    const key = path.startsWith(this.caseFoldedPrefix)
      ? path.toLowerCase()
      : undefined;
    const existing =
      key === undefined
        ? this.scripts.get(path)
        : this.caseFoldedScripts.get(key);
    const output = this.outputPath(path);

    if (existing) {
      debug("already have script %s, returning it", output);
      return existing;
    }

    debug("don't have %s, creating it", output);
    const script = new Script(this, output);
    this.scripts.set(output, script);
    if (key !== undefined) this.caseFoldedScripts.set(key, script);
    return script;
  }

  protected additionalScripts(): Iterable<Script<this>> {
    return [];
  }

  /** Waits for pending exports, including modules discovered during resolution. */
  public async finished(): Promise<void> {
    for (;;) {
      const scripts = [
        ...new Set([...this.scripts.values(), ...this.additionalScripts()]),
      ];
      if (!scripts.some((script) => script.isInProgress())) return;

      debug("waiting for %i scripts to finish", this.scripts.size);
      await Promise.all(scripts.map((script) => script.finished()));
    }
  }
}
