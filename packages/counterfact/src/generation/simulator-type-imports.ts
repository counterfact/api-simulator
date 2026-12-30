import type { Script } from "@counterfact/generator/typescript";

import {
  pathDirname,
  pathJoin,
  pathRelative,
} from "../util/forward-slash-path.js";

const contextImports = new WeakMap<Script, { name: string; route: string }>();

export function importSharedType(script: Script, name: string): string {
  return script.importExternalType(
    name,
    pathJoin(script.relativePathToBase, "counterfact-types/index.ts"),
  );
}

export function importVersionsType(script: Script, name: string): string {
  return script.importExternalType(
    name,
    pathJoin(script.relativePathToBase, "types/versions.ts"),
  );
}

export function importContextType(script: Script, route: string): string {
  const fallback = pathRelative(
    pathDirname(script.path),
    "routes/_.context.ts",
  );
  const name = script.importExternalType("Context", moduleSpecifier(fallback));
  contextImports.set(script, { name, route });
  return name;
}

export function contextImportPaths(
  script: Script,
  resolveContextPath: (logicalRoute: string) => string,
): ReadonlyMap<string, string> | undefined {
  const context = contextImports.get(script);
  if (context)
    return new Map([
      [context.name, moduleSpecifier(resolveContextPath(context.route))],
    ]);
  return undefined;
}

function moduleSpecifier(path: string): string {
  return path.startsWith(".") ? path : `./${path}`;
}
