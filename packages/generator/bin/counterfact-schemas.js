#!/usr/bin/env node

import { runCli } from "../dist/cli.js";
import manifest from "../package.json" with { type: "json" };

try {
  await runCli(process.argv.slice(2), manifest.version);
} catch (error) {
  process.stderr.write(
    `Error: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}
