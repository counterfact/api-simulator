import type ts from "typescript";

import { ScriptRegistry } from "./script-registry.js";

/** Assemble one TypeScript module with collision-safe names for its imports. */
export function createTypeScriptModule(
  path: string,
  reservedNames: readonly string[],
  comments: readonly string[],
) {
  const script = new ScriptRegistry("types/").get(path);
  script.reservedNames = new Set(reservedNames);
  script.comments = [...comments];

  return {
    importExternal: (name: string, source: string) =>
      script.importExternal(name, source),
    importExternalType: (name: string, source: string) =>
      script.importExternalType(name, source),
    contents(statements: readonly ts.Statement[]): Promise<string> {
      script.statementBuilders.set("module", () => [...statements]);
      return script.contents();
    },
  };
}

export type TypeScriptModule = ReturnType<typeof createTypeScriptModule>;
