import nodePath from "node:path";

import { escapePathForWindows } from "./windows-escape.js";

export function assertSafeRepositoryPath(path: string): void {
  const segments = path.split("/");

  if (
    path === "" ||
    path.includes("\0") ||
    path.includes("\\") ||
    nodePath.posix.isAbsolute(path) ||
    nodePath.win32.isAbsolute(path) ||
    segments.some(
      (segment) => segment === "" || segment === "." || segment === "..",
    )
  ) {
    throw new Error(
      `Repository path ${JSON.stringify(path)} must be a safe, relative, forward-slash path.`,
    );
  }
}

export function resolveDestinationPath(
  destination: string,
  path: string,
): string {
  const destinationRoot = nodePath.resolve(destination);
  const candidatePath = nodePath.resolve(
    destinationRoot,
    escapePathForWindows(path),
  );
  const relativePath = nodePath.relative(destinationRoot, candidatePath);

  if (
    relativePath === ".." ||
    relativePath.startsWith(`..${nodePath.sep}`) ||
    nodePath.isAbsolute(relativePath)
  ) {
    throw new Error(
      `Repository path ${JSON.stringify(path)} escapes destination ${JSON.stringify(destinationRoot)}.`,
    );
  }

  assertSafeRepositoryPath(path);

  return candidatePath;
}
