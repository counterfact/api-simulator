import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
/* eslint-disable security/detect-non-literal-fs-filename -- pruning inspects regular files beneath physical generated directories. */

import { READ_ONLY_COMMENTS } from "./read-only-comments.js";

const ownershipFilename = ".counterfact-route-ownership.json";
const ownershipFormat = "counterfact-route-sha256-v1";

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

async function isDirectory(directory: string): Promise<boolean> {
  try {
    return (await fs.lstat(directory)).isDirectory();
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

async function* typeScriptFiles(
  root: string,
  relative = "",
): AsyncGenerator<string> {
  const directory = path.join(root, relative);
  if (!(await isDirectory(directory))) return;

  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      yield* typeScriptFiles(root, file);
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      yield file;
    }
  }
}

async function removePrunedFile(root: string, file: string): Promise<void> {
  const fullPath = path.join(root, file);
  if (!(await fs.lstat(fullPath)).isFile()) return;
  await fs.unlink(fullPath);
  let directory = path.dirname(fullPath);
  while (directory !== root) {
    try {
      await fs.rmdir(directory);
    } catch (error) {
      if (
        isMissing(error) ||
        (error as NodeJS.ErrnoException).code === "ENOTEMPTY"
      )
        break;
      throw error;
    }
    directory = path.dirname(directory);
  }
}

function hash(contents: string | Buffer): string {
  return createHash("sha256").update(contents).digest("hex");
}

function isDigestEntry(entry: unknown): entry is [string, string] {
  return (
    Array.isArray(entry) &&
    entry.length === 2 &&
    typeof entry[0] === "string" &&
    typeof entry[1] === "string" &&
    /^[a-f0-9]{64}$/u.test(entry[1])
  );
}

async function readOwnership(
  file: string,
): Promise<{ previous: string; hashes: Map<string, string> } | undefined> {
  let previous: string;
  try {
    if (!(await fs.lstat(file)).isFile()) return undefined;
    previous = await fs.readFile(file, "utf8");
  } catch (error) {
    if (isMissing(error)) return { previous: "", hashes: new Map() };
    throw error;
  }

  try {
    const record = JSON.parse(previous) as unknown;
    if (
      Array.isArray(record) &&
      record.length === 2 &&
      record[0] === ownershipFormat &&
      Array.isArray(record[1]) &&
      record[1].every(isDigestEntry)
    )
      return { previous, hashes: new Map(record[1] as [string, string][]) };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  return undefined;
}

/**
 * Records the bytes Counterfact used to create route stubs. Edited and legacy
 * routes are left in place when their path is no longer in the spec.
 */
export async function updateRouteOwnership(
  destination: string,
  createdRoutes: ReadonlyMap<string, string>,
  expectedRoutes: ReadonlySet<string> | undefined,
): Promise<void> {
  const routesDir = path.join(destination, "routes");
  if (!(await isDirectory(destination)) || !(await isDirectory(routesDir)))
    return;
  const ownershipFile = path.join(routesDir, ownershipFilename);
  const ownership = await readOwnership(ownershipFile);
  if (!ownership) return;

  const { previous, hashes } = ownership;
  if (expectedRoutes) {
    const remaining = new Set<string>();
    for await (const file of typeScriptFiles(routesDir)) {
      const name = path.posix.basename(file);
      if (
        name === "_.context.ts" ||
        name === "_.middleware.ts" ||
        name.startsWith("_.counterfact-legacy-")
      )
        continue;
      if (!hashes.has(file)) continue;
      remaining.add(file);
      if (expectedRoutes.has(`routes/${file}`)) continue;

      const fullPath = path.join(routesDir, file);
      const generated = hashes.get(file) === hash(await fs.readFile(fullPath));
      if (generated) await removePrunedFile(routesDir, file);
      // Never claim a file whose contents have changed.
      hashes.delete(file);
    }
    for (const file of hashes.keys()) {
      if (!remaining.has(file)) hashes.delete(file);
    }
  }

  for (const [file, contents] of createdRoutes) {
    hashes.set(file.slice("routes/".length), hash(contents));
  }
  if (!previous && hashes.size === 0) return;
  const entries = [...hashes].sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  const contents = JSON.stringify([ownershipFormat, entries]) + "\n";
  if (contents === previous) return;

  // The context watcher observes added directory names. Stage a non-route
  // file in the same directory to avoid triggering helper regeneration.
  const temporaryFile = `${ownershipFile}.${randomUUID()}.tmp`;
  const handle = await fs.open(temporaryFile, "wx");
  try {
    try {
      await handle.writeFile(contents);
    } finally {
      await handle.close();
    }
    // If another run or the user changed the record, keep their record.
    if ((await readOwnership(ownershipFile))?.previous === previous) {
      await fs.rename(temporaryFile, ownershipFile);
    }
  } finally {
    await fs.rm(temporaryFile, { force: true });
  }
}

const typeHeader = READ_ONLY_COMMENTS.map((line) => `// ${line}\n`).join("");
const versionsHeader =
  "// This file is auto-generated by Counterfact. Do not edit.\n";

function isGeneratedTypeNamespace(file: string): boolean {
  const [first, second] = file.split("/");
  const generatedCategory = (segment: string | undefined) =>
    segment === "paths" || segment === "components" || segment === "#";
  return (
    file === "versions.ts" ||
    first === "multipart" ||
    generatedCategory(first) ||
    generatedCategory(second)
  );
}

/** Prunes only obsolete files bearing the generator's header. */
export async function pruneTypes(
  destination: string,
  expectedPaths: Iterable<string>,
): Promise<number> {
  if (!(await isDirectory(destination))) return 0;
  const typesDir = path.join(destination, "types");
  const expected = new Set(expectedPaths);
  let count = 0;

  for await (const file of typeScriptFiles(typesDir)) {
    if (expected.has(`types/${file}`) || !isGeneratedTypeNamespace(file))
      continue;
    const target = path.join(typesDir, file);
    const contents = (await fs.readFile(target, "utf8")).replaceAll(
      "\r\n",
      "\n",
    );
    const header = file === "versions.ts" ? versionsHeader : typeHeader;
    if (contents.startsWith(header)) {
      await removePrunedFile(typesDir, file);
      count++;
    }
  }
  return count;
}
