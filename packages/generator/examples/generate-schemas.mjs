import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { generateSchemas } from "@counterfact/generator";
import {
  Specification,
  createTypeScriptModule,
  prepareCanonicalSchemas,
  typeAlias,
  typeLiteral,
  typeProperty,
  typeReference,
  writeGeneratedFiles,
} from "@counterfact/generator/typescript";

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

  const files = await generateSchemas({
    spec: specPath,
    destination: outputPath,
  });
  assert.deepEqual(files, ["HealthStatus.ts"]);

  // eslint-disable-next-line security/detect-non-literal-fs-filename -- This example reads a fixed filename beneath its own mkdtemp directory.
  const generatedSchema = await readFile(
    path.join(outputPath, "HealthStatus.ts"),
    "utf8",
  );
  assert.match(generatedSchema, /export type HealthStatus = string;/u);

  // Add a custom module next to the same canonical declarations.
  const specification = await Specification.fromFile(specPath);
  const schemas = await prepareCanonicalSchemas(specification);
  assert.equal(await schemas.files[0].contents(), generatedSchema);
  const healthCheck = createTypeScriptModule(
    "HealthCheck.ts",
    ["HealthCheck"],
    [],
  );
  const status = healthCheck.importExternalType(
    "HealthStatus",
    "./HealthStatus.js",
  );
  const declarations = [
    typeAlias(
      "HealthCheck",
      typeLiteral([typeProperty("status", typeReference(status))]),
    ),
  ];
  await writeGeneratedFiles(path.join(directory, "custom"), [
    ...schemas.files.map(({ path: outputPath, contents }) => ({
      outputPath,
      contents,
    })),
    {
      outputPath: "HealthCheck.ts",
      contents: () => healthCheck.contents(declarations),
    },
  ]);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- This example reads a fixed filename beneath its own mkdtemp directory.
  const customModule = await readFile(
    path.join(directory, "custom", "HealthCheck.ts"),
    "utf8",
  );
  assert.match(
    customModule,
    /import type \{ HealthStatus \} from "\.\/HealthStatus\.js";/u,
  );
  assert.match(
    customModule,
    /export type HealthCheck = \{\s*status: HealthStatus\s*\};/u,
  );
} finally {
  await rm(directory, { force: true, recursive: true });
}
