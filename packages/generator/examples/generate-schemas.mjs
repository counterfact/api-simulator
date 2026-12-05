import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { generateSchemas } from "@counterfact/generator";

const directory = await mkdtemp(path.join(tmpdir(), "counterfact-generator-"));

try {
  const specPath = path.join(directory, "openapi.yaml");
  const outputPath = path.join(directory, "generated");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- This example reads/writes fixed relative filenames beneath its own mkdtemp directory.
  await writeFile(
    specPath,
    `openapi: 3.0.3
info:
  title: Package example
  version: 1.0.0
paths: {}
components:
  schemas:
    HealthStatus:
      type: string
`,
  );

  await generateSchemas({ source: specPath, destination: outputPath });

  assert.match(
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- This example reads/writes fixed relative filenames beneath its own mkdtemp directory.
    await readFile(path.join(outputPath, "HealthStatus.ts"), "utf8"),
    /export type HealthStatus = string;/u,
  );
} finally {
  await rm(directory, { force: true, recursive: true });
}
