import fs from "node:fs/promises";

import { adoptSpellings } from "./adopt-spellings.js";
import { ensureDirectoryExists } from "./ensure-directory-exists.js";
import { pathRelative } from "./forward-slash-path.js";
import { resolveDestinationPath } from "./output-path.js";

/** Writes files owned by the generator and returns their physical relative paths. */
export async function writeGeneratedFiles(
  destination: string,
  outputs: readonly {
    outputPath: string;
    contents: () => string | Promise<string>;
  }[],
): Promise<string[]> {
  const files = await Promise.all(
    outputs.map(async ({ outputPath, contents }) => ({
      fullPath: resolveDestinationPath(destination, outputPath),
      contents: await contents(),
    })),
  );
  const paths = files.map(({ fullPath }) =>
    pathRelative(destination, fullPath),
  );
  await adoptSpellings(destination, paths);
  await Promise.all(
    files.map(async ({ fullPath, contents }) => {
      await ensureDirectoryExists(fullPath);
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- The destination path has already been checked.
      await fs.writeFile(fullPath, contents);
    }),
  );
  return paths;
}
