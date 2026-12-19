import createDebug from "debug";

import { CaseLayout } from "./case-layout.js";
import { assertSafeRepositoryPath } from "./output-path.js";
import { Script } from "./script.js";

const debug = createDebug("counterfact:server:repository");

/** Registers TypeScript modules and resolves their asynchronous exports. */
export class ScriptRegistry {
  public scripts = new Map<string, Script<this>>();
  private readonly layout = new CaseLayout();
  private readonly caseFoldedScripts = new Map<string, Script<this>>();

  public constructor(private readonly caseFoldedPrefix: string) {}

  public outputPath(logical: string): string {
    return logical.startsWith(this.caseFoldedPrefix)
      ? this.layout.file(logical)
      : logical;
  }

  /** Returns the existing script for a relative path or registers a new one. */
  public get(path: string): Script<this> {
    debug("getting script at %s", path);

    assertSafeRepositoryPath(path);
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
