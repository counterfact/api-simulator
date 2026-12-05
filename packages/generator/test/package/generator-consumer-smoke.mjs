import assert from "node:assert/strict";
import { usingTemporaryFiles } from "using-temporary-files";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(testDirectory, "../..");
const openApiPackageRoot = path.resolve(packageRoot, "../openapi");
const typesPackageRoot = path.resolve(packageRoot, "../types");

function executable(name) {
  return name === "node" ? process.execPath : name;
}

async function run(command, args, cwd) {
  const result = await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      shell: process.platform === "win32" && command !== process.execPath,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    let stdout = "";

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stderr, stdout }));
  });

  if (result.code !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed (${result.code})\n${result.stdout}\n${result.stderr}`,
    );
  }

  return result;
}

async function pack(packageDirectory, tarballDirectory, cacheDirectory) {
  const result = await run(
    executable("npm"),
    [
      "pack",
      "--json",
      "--pack-destination",
      tarballDirectory,
      "--cache",
      cacheDirectory,
    ],
    packageDirectory,
  );
  const jsonStart = Math.max(
    result.stdout.lastIndexOf("\n["),
    result.stdout.startsWith("[") ? 0 : -1,
  );
  const [metadata] = JSON.parse(
    result.stdout.slice(jsonStart === 0 ? 0 : jsonStart + 1),
  );

  assert(metadata, "npm pack did not describe a tarball");
  return path.join(tarballDirectory, metadata.filename);
}

const temporaryRoot = await mkdtemp(
  path.join(tmpdir(), "counterfact-generator-consumer-"),
);
try {
  const cacheDirectory = path.join(temporaryRoot, "npm-cache");
  const consumerDirectory = path.join(temporaryRoot, "consumer");
  const tarballDirectory = path.join(temporaryRoot, "tarballs");
  await Promise.all([
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- This installed-consumer smoke test intentionally reads/writes fixtures beneath its generated temporary consumer/cache directories.
    mkdir(cacheDirectory),
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- This installed-consumer smoke test intentionally reads/writes fixtures beneath its generated temporary consumer/cache directories.
    mkdir(consumerDirectory),
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- This installed-consumer smoke test intentionally reads/writes fixtures beneath its generated temporary consumer/cache directories.
    mkdir(tarballDirectory),
  ]);

  const generatorTarball = await pack(
    packageRoot,
    tarballDirectory,
    cacheDirectory,
  );
  const openApiTarball = await pack(
    openApiPackageRoot,
    tarballDirectory,
    cacheDirectory,
  );
  const typesTarball = await pack(
    typesPackageRoot,
    tarballDirectory,
    cacheDirectory,
  );

  // eslint-disable-next-line security/detect-non-literal-fs-filename -- This installed-consumer smoke test intentionally reads/writes fixtures beneath its generated temporary consumer/cache directories.
  await writeFile(
    path.join(consumerDirectory, "package.json"),
    `${JSON.stringify({ name: "generator-consumer", private: true, type: "module" }, undefined, 2)}\n`,
  );
  await run(
    executable("npm"),
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--package-lock=false",
      "--cache",
      cacheDirectory,
      openApiTarball,
      typesTarball,
      generatorTarball,
    ],
    consumerDirectory,
  );

  const openApiPath = path.join(consumerDirectory, "openapi.yaml");
  const outputPath = path.join(consumerDirectory, "api");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- This installed-consumer smoke test intentionally reads/writes fixtures beneath its generated temporary consumer/cache directories.
  await writeFile(
    openApiPath,
    `openapi: 3.0.3
info:
  title: Installed generator
  version: 1.0.0
paths: {}
components:
  schemas:
    HealthStatus:
      type: string
`,
  );
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- This installed-consumer smoke test intentionally reads/writes fixtures beneath its generated temporary consumer/cache directories.
  await writeFile(
    path.join(consumerDirectory, "generate.mjs"),
    `import { generateSchemas } from "@counterfact/generator";
await generateSchemas({
  source: ${JSON.stringify(openApiPath)},
  destination: ${JSON.stringify(outputPath)},
});
`,
  );
  await run(executable("node"), ["generate.mjs"], consumerDirectory);
  assert.match(
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- This installed-consumer smoke test reads its generated schema.
    await readFile(path.join(outputPath, "HealthStatus.ts"), "utf8"),
    /export type HealthStatus = string;/u,
  );

  await usingTemporaryFiles(async ($) => {
    await $.add(
      "consumer.ts",
      `
import type { HealthStatus } from ${JSON.stringify(path.join(outputPath, "HealthStatus.js"))};
const status: HealthStatus = "healthy";
// @ts-expect-error HealthStatus is a string.
const invalid: HealthStatus = 123;
`,
    );
    await run(
      executable("node"),
      [
        "node_modules/typescript/bin/tsc",
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "--target",
        "es2022",
        "--module",
        "esnext",
        "--moduleResolution",
        "bundler",
        $.path("consumer.ts"),
      ],
      consumerDirectory,
    );
  });
  await assert.rejects(
    access(path.join(consumerDirectory, "node_modules", "counterfact")),
  );

  process.stdout.write("installed generator consumer smoke test passed\n");
} finally {
  await rm(temporaryRoot, { force: true, recursive: true });
}
