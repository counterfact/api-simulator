import assert from "node:assert/strict";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

import { verifyCanonicalFamily } from "./verify-canonical-family.mjs";
import { verifyPackedConsumer } from "../packages/counterfact/test/package/counterfact-consumer-smoke.mjs";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "..");
const packagesRoot = path.join(repositoryRoot, "packages");
const simulatorPackageName = "@counterfact/api-simulator";
const typeScriptCli = path.join(
  repositoryRoot,
  "node_modules",
  "typescript",
  "bin",
  "tsc",
);
const dependencyFields = [
  "dependencies",
  "optionalDependencies",
  "peerDependencies",
];
const examples = new Map([
  ["@counterfact/client", "examples/reusable-request.mjs"],
  ["@counterfact/generator", "examples/generate-schemas.mjs"],
  ["@counterfact/openapi", "examples/load-local-spec.mjs"],
  ["@counterfact/repl", "examples/complete-routes.mjs"],
  ["@counterfact/runtime", "examples/registries.mjs"],
  ["@counterfact/sta-client-generator", "examples/verify-client.mjs"],
  ["@counterfact/types", "examples/middleware.ts"],
]);

async function verifyFluentCli(project, installedWorkspaces) {
  assert.deepEqual([...installedWorkspaces].sort(), [
    "@counterfact/client",
    "@counterfact/fluent-client-generator",
    "@counterfact/generator",
    "@counterfact/openapi",
    "@counterfact/types",
  ]);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- Both fixtures are written inside the isolated fluent client consumer.
  await writeFile(
    path.join(project, "openapi.json"),
    JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Packed Fetch client", version: "1" },
      paths: {
        "/pets/{id}": {
          get: {
            parameters: [
              {
                name: "id",
                in: "path",
                required: true,
                schema: { type: "integer" },
              },
            ],
            responses: {
              200: {
                description: "Pet",
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/Pet" },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: {
          Pet: {
            type: "object",
            properties: { id: { type: "integer" } },
            required: ["id"],
          },
        },
      },
    }),
  );
  await run(
    executable("npm"),
    [
      "exec",
      "--offline",
      "--",
      "fluent-client-generator",
      "openapi.json",
      "client",
    ],
    project,
  );
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The example consumes the generated client within the isolated install.
  await writeFile(
    path.join(project, "client-consumer.ts"),
    `import { createClient } from "./client/index.js";

const route = createClient({
  baseUrl: "https://example.test",
  fetch: async (url) => {
    if (String(url) !== "https://example.test/pets/42") throw new Error(String(url));
    return Response.json({ id: 42 });
  },
});
const getPet = route("/pets/{id}").method("get");
if (false) {
  // @ts-expect-error The id parameter is an integer.
  getPet.path({ id: "42" });
  // @ts-expect-error The request needs a path argument before send.
  getPet.send();
}
const response = await getPet.path({ id: 42 }).send();
if (response.status !== 200) throw new Error("Unexpected status");
const id: number = response.body.id;
if (id !== 42) throw new Error("Unexpected response body");
`,
  );
  await run(
    process.execPath,
    [
      typeScriptCli,
      "--ignoreConfig",
      "--module",
      "NodeNext",
      "--target",
      "ES2022",
      "--strict",
      "--rootDir",
      ".",
      "--outDir",
      "built",
      "client-consumer.ts",
    ],
    project,
  );
  await run(process.execPath, ["built/client-consumer.js"], project);
}

async function verifySchemaCli(project, installedWorkspaces, manifest) {
  assert.deepEqual([...installedWorkspaces].sort(), [
    "@counterfact/generator",
    "@counterfact/openapi",
  ]);
  assert.deepEqual(manifest.bin, {
    "counterfact-schemas": "bin/counterfact-schemas.js",
  });
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The contract is written inside the isolated schema generator consumer.
  await writeFile(
    path.join(project, "openapi.json"),
    JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Packed schema generator", version: "1" },
      paths: {},
      components: {
        schemas: {
          Pet: {
            type: "object",
            properties: { name: { type: "string" } },
            required: ["name"],
          },
        },
      },
    }),
  );
  await run(
    "npm",
    [
      "exec",
      "--offline",
      "--",
      "counterfact-schemas",
      "openapi.json",
      "schemas",
      "--prefer-interfaces",
    ],
    project,
  );
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- Inspect the generated output inside the isolated schema consumer.
  const generated = await readdir(path.join(project, "schemas"));
  assert.deepEqual(generated, ["Pet.ts"]);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The generated schema is read from the isolated schema generator consumer.
  const schema = await readFile(
    path.join(project, "schemas", "Pet.ts"),
    "utf8",
  );
  assert.match(schema, /export interface Pet/u);
  await run(
    process.execPath,
    [
      typeScriptCli,
      "--ignoreConfig",
      "--module",
      "NodeNext",
      "--target",
      "ES2022",
      "--strict",
      "--noEmit",
      "schemas/Pet.ts",
    ],
    project,
  );
}

async function verifyStaCli(project, installedWorkspaces) {
  assert.deepEqual([...installedWorkspaces].sort(), [
    "@counterfact/generator",
    "@counterfact/openapi",
    "@counterfact/sta-client-generator",
  ]);
  const source = path.join(project, "openapi.json");
  const destination = path.join(project, "sdk");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The contract is written inside this isolated consumer.
  await writeFile(
    source,
    JSON.stringify({
      openapi: "3.1.0",
      info: { title: "Packed SDK", version: "1" },
      paths: {},
      components: { schemas: { Pet: { type: "string" } } },
    }),
  );
  await run(
    executable("npm"),
    ["exec", "--offline", "--", "sta-client-generator", source, destination],
    project,
  );
  const files = ["http-client.ts", "clients/index.ts", "types/Pet.ts"];
  for (const file of files) {
    assert(
      await pathExists(path.join(destination, file)),
      `STA CLI output is missing ${file}`,
    );
  }
  await run(
    process.execPath,
    [
      typeScriptCli,
      "--ignoreConfig",
      "--module",
      "NodeNext",
      "--target",
      "ES2022",
      "--strict",
      "--noEmit",
      ...files.map((file) => path.join(destination, file)),
    ],
    project,
  );
}

function executable(name) {
  return name === "node" ? process.execPath : name;
}

async function run(command, args, cwd, env = process.env) {
  const started = performance.now();
  const result = await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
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

  process.stdout.write(
    `${path.basename(command)} ${args
      .slice(0, 2)
      .map((argument) =>
        path.isAbsolute(argument) ? path.basename(argument) : argument,
      )
      .join(
        " ",
      )} (${path.basename(cwd)}): ${((performance.now() - started) / 1000).toFixed(1)}s\n`,
  );
  return result;
}

async function pathExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function loadPackages() {
  const directories = await readdir(packagesRoot, { withFileTypes: true });
  const packages = [];

  for (const directory of directories) {
    if (!directory.isDirectory()) continue;
    const packageRoot = path.join(packagesRoot, directory.name);
    const manifestPath = path.join(packageRoot, "package.json");
    if (!(await pathExists(manifestPath))) continue;

    packages.push({
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
      manifest: JSON.parse(await readFile(manifestPath, "utf8")),
      root: packageRoot,
    });
  }

  return new Map(
    packages.map((workspace) => [workspace.manifest.name, workspace]),
  );
}

function internalDependencies(workspace, workspaces) {
  const dependencies = new Set();

  for (const field of dependencyFields) {
    // eslint-disable-next-line security/detect-object-injection -- field is selected from the fixed production dependency-field list above.
    for (const name of Object.keys(workspace.manifest[field] ?? {})) {
      if (workspaces.has(name)) dependencies.add(name);
    }
  }

  return dependencies;
}

function topologicallySort(workspaces) {
  const visiting = new Set();
  const visited = new Set();
  const result = [];

  function visit(name, trail = []) {
    if (visited.has(name)) return;
    if (visiting.has(name)) {
      throw new Error(
        `Workspace dependency cycle: ${[...trail, name].join(" -> ")}`,
      );
    }

    visiting.add(name);
    const workspace = workspaces.get(name);
    assert(workspace, `Unknown workspace ${name}`);
    for (const dependency of internalDependencies(workspace, workspaces)) {
      visit(dependency, [...trail, name]);
    }
    visiting.delete(name);
    visited.add(name);
    result.push(name);
  }

  for (const name of [...workspaces.keys()].sort()) visit(name);
  return result;
}

function dependencyClosure(name, workspaces) {
  const closure = new Set();

  function collect(currentName) {
    if (closure.has(currentName)) return;
    closure.add(currentName);
    const workspace = workspaces.get(currentName);
    assert(workspace, `Unknown workspace ${currentName}`);
    for (const dependency of internalDependencies(workspace, workspaces)) {
      collect(dependency);
    }
  }

  collect(name);
  return closure;
}

function parsePackOutput(stdout) {
  const jsonStart = Math.max(
    stdout.lastIndexOf("\n["),
    stdout.startsWith("[") ? 0 : -1,
  );
  const [metadata] = JSON.parse(
    stdout.slice(jsonStart === 0 ? 0 : jsonStart + 1),
  );
  assert(metadata, "npm pack did not describe a tarball");
  return metadata;
}

async function packWorkspace(
  workspace,
  tarballDirectory,
  cacheDirectory,
  lifecycle = false,
) {
  const result = await run(
    executable("npm"),
    [
      "pack",
      ...(lifecycle ? [] : ["--ignore-scripts"]),
      "--json",
      "--pack-destination",
      tarballDirectory,
      "--cache",
      cacheDirectory,
    ],
    workspace.root,
  );
  const metadata = parsePackOutput(result.stdout);
  return { metadata, path: path.join(tarballDirectory, metadata.filename) };
}

function exportSpecifiers(manifest) {
  assert(manifest.exports, `${manifest.name} must declare package exports`);
  return Object.keys(manifest.exports).map((subpath) =>
    subpath === "." ? manifest.name : `${manifest.name}${subpath.slice(1)}`,
  );
}

function representativeDeepImport(manifest) {
  const rootExport = manifest.exports["."];
  const target =
    typeof rootExport === "string"
      ? rootExport
      : (rootExport.import ?? rootExport.default);
  assert.equal(
    typeof target,
    "string",
    `${manifest.name} needs an import export`,
  );
  return `${manifest.name}/${target.replace(/^\.\//u, "")}`;
}

async function verifyPackageContents(packageDirectory, packageName) {
  const requiredPaths = ["README.md", "License.md", "dist"];
  const examplePath = examples.get(packageName);
  if (examplePath !== undefined) requiredPaths.push(examplePath);

  for (const required of requiredPaths) {
    assert(
      await pathExists(path.join(packageDirectory, required)),
      `${packageName} is missing ${required}`,
    );
  }

  for (const forbidden of ["src", "test"]) {
    assert(
      !(await pathExists(path.join(packageDirectory, forbidden))),
      `${packageName} unexpectedly contains ${forbidden}/`,
    );
  }

  async function findBuildInfo(directory) {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name);
      if (entry.name.endsWith(".tsbuildinfo")) return entryPath;
      if (entry.isDirectory()) {
        const nested = await findBuildInfo(entryPath);
        if (nested !== undefined) return nested;
      }
    }
    return undefined;
  }

  assert.equal(
    await findBuildInfo(packageDirectory),
    undefined,
    `${packageName} unexpectedly contains TypeScript build metadata`,
  );
}

function collectInstalledWorkspaces(tree, workspaceNames, found = new Set()) {
  for (const [name, dependency] of Object.entries(tree.dependencies ?? {})) {
    if (workspaceNames.has(name)) found.add(name);
    collectInstalledWorkspaces(dependency, workspaceNames, found);
  }
  return found;
}

async function verifyImports(consumerDirectory, manifest) {
  const specifiers = exportSpecifiers(manifest);
  const deepImport = representativeDeepImport(manifest);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
  await writeFile(
    path.join(consumerDirectory, "verify-imports.mjs"),
    `import assert from "node:assert/strict";
for (const specifier of ${JSON.stringify(specifiers)}) {
  await import(specifier);
}
try {
  await import(${JSON.stringify(deepImport)});
  assert.fail("deep import unexpectedly succeeded");
} catch (error) {
  assert.equal(error?.code, "ERR_PACKAGE_PATH_NOT_EXPORTED");
}
`,
  );
  await run(executable("node"), ["verify-imports.mjs"], consumerDirectory);
}

async function verifyDeclarations(consumerDirectory, manifest, examplePath) {
  const imports = exportSpecifiers(manifest)
    .map(
      (specifier, index) =>
        `import type * as PackageExport${index} from ${JSON.stringify(specifier)};`,
    )
    .join("\n");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
  await writeFile(path.join(consumerDirectory, "contract.ts"), `${imports}\n`);
  const files = ["contract.ts"];

  if (examplePath?.endsWith(".ts")) {
    files.push(examplePath);
  }

  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
  await writeFile(
    path.join(consumerDirectory, "tsconfig.json"),
    `${JSON.stringify(
      {
        compilerOptions: {
          lib: ["ES2022"],
          module: "NodeNext",
          moduleResolution: "NodeNext",
          noEmit: true,
          skipLibCheck: false,
          strict: true,
          target: "ES2022",
          typeRoots: [path.join(repositoryRoot, "node_modules", "@types")],
          types: ["node"],
        },
        files,
      },
      undefined,
      2,
    )}\n`,
  );
  await run(
    process.execPath,
    [typeScriptCli, "--project", "tsconfig.json", "--pretty", "false"],
    consumerDirectory,
  );
}

async function runExample(consumerDirectory, examplePath) {
  if (examplePath === undefined || examplePath.endsWith(".ts")) return;
  await run(executable("node"), [examplePath], consumerDirectory);
}

function consumerPath(temporaryRoot, packageName) {
  const slug = packageName.replaceAll("@", "").replaceAll("/", "-");
  return path.join(temporaryRoot, "consumers", slug);
}

async function verifyConsumer({
  cacheDirectory,
  manifest,
  name,
  tarballs,
  temporaryRoot,
  topologicalOrder,
  workspaces,
}) {
  const consumerDirectory = consumerPath(temporaryRoot, name);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
  await mkdir(consumerDirectory, { recursive: true });
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
  await writeFile(
    path.join(consumerDirectory, "package.json"),
    `${JSON.stringify({ name: `${path.basename(consumerDirectory)}-closure-consumer`, private: true, type: "module" }, undefined, 2)}\n`,
  );

  const closure = dependencyClosure(name, workspaces);
  const closureTarballs = topologicalOrder
    .filter((packageName) => closure.has(packageName))
    .map((packageName) => tarballs.get(packageName)?.path);
  assert(
    closureTarballs.every(Boolean),
    `${name} closure has an unpacked package`,
  );
  await run(
    executable("npm"),
    [
      "install",
      "--ignore-scripts",
      "--prefer-offline",
      "--no-audit",
      "--no-fund",
      "--package-lock=false",
      "--cache",
      cacheDirectory,
      ...closureTarballs,
    ],
    consumerDirectory,
  );

  const listResult = await run(
    executable("npm"),
    ["ls", "--all", "--json"],
    consumerDirectory,
  );
  const installedWorkspaces = collectInstalledWorkspaces(
    JSON.parse(listResult.stdout),
    new Set(workspaces.keys()),
  );
  assert.deepEqual(
    [...installedWorkspaces].sort(),
    [...closure].sort(),
    `${name} installed Counterfact-package closure differs from its manifest closure`,
  );

  const packageDirectory = path.join(consumerDirectory, "node_modules", name);
  await verifyPackageContents(packageDirectory, name);
  await verifyImports(consumerDirectory, manifest);
  const example = examples.get(name);
  const examplePath = example
    ? path.join(packageDirectory, example)
    : undefined;
  await verifyDeclarations(consumerDirectory, manifest, examplePath);
  await runExample(consumerDirectory, examplePath);
  if (name === "@counterfact/generator") {
    await verifySchemaCli(consumerDirectory, installedWorkspaces, manifest);
  }
  if (name === "@counterfact/fluent-client-generator") {
    await verifyFluentCli(consumerDirectory, installedWorkspaces);
  }
  if (name === "@counterfact/sta-client-generator") {
    await verifyStaCli(consumerDirectory, installedWorkspaces);
  }
  if (name === simulatorPackageName) {
    assert.deepEqual([...installedWorkspaces].sort(), [
      simulatorPackageName,
      "@counterfact/client",
      "@counterfact/generator",
      "@counterfact/openapi",
      "@counterfact/repl",
      "@counterfact/runtime",
      "@counterfact/types",
    ]);
    await verifyPackedConsumer({
      consumerDirectory,
      pack: tarballs.get(name).metadata,
    });
  }
  process.stdout.write(
    `Verified ${name} with ${closure.size} package tarball(s).\n`,
  );
}

const suiteStarted = performance.now();
const temporaryRoot = await mkdtemp(
  path.join(tmpdir(), "counterfact-package-closures-"),
);

try {
  const cacheDirectory =
    process.env.COUNTERFACT_PACKAGE_CACHE ??
    path.join(tmpdir(), "counterfact-package-npm-cache");
  const tarballDirectory = path.join(temporaryRoot, "tarballs");
  await Promise.all([
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
    mkdir(cacheDirectory, { recursive: true }),
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
    mkdir(tarballDirectory),
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- The packaging harness intentionally reads workspace files and writes fixtures in its generated consumer/cache directories.
    mkdir(path.join(temporaryRoot, "consumers")),
  ]);

  const workspaces = await loadPackages();
  const topologicalOrder = topologicallySort(workspaces);
  process.stdout.write(`Workspace order: ${topologicalOrder.join(" -> ")}\n`);
  await rm(path.join(repositoryRoot, "node_modules", ".cache", "counterfact"), {
    force: true,
    recursive: true,
  });
  process.stdout.write(
    `Packing ${simulatorPackageName} with its prepack lifecycle (builds its workspace dependencies)...\n`,
  );

  const tarballs = new Map();
  tarballs.set(
    simulatorPackageName,
    await packWorkspace(
      workspaces.get(simulatorPackageName),
      tarballDirectory,
      cacheDirectory,
      true,
    ),
  );
  // Build the separate client applications after the shared libraries.
  for (const name of [
    "@counterfact/fluent-client-generator",
    "@counterfact/sta-client-generator",
  ]) {
    await run("yarn", ["workspace", name, "build"], repositoryRoot);
  }
  for (const name of topologicalOrder) {
    if (name === simulatorPackageName) continue;
    const workspace = workspaces.get(name);
    assert(workspace);
    tarballs.set(
      name,
      await packWorkspace(workspace, tarballDirectory, cacheDirectory),
    );
  }

  const pending = [...topologicalOrder];
  // All builds and packs have finished; consumers only read immutable tarballs.
  // Await both workers even on failure so cleanup cannot race a running consumer.
  const results = await Promise.allSettled(
    Array.from({ length: 2 }, async () => {
      while (pending.length > 0) {
        const name = pending.shift();
        const workspace = workspaces.get(name);
        await verifyConsumer({
          cacheDirectory,
          manifest: workspace.manifest,
          name,
          tarballs,
          temporaryRoot,
          topologicalOrder,
          workspaces,
        });
      }
    }),
  );
  const failures = results.filter((result) => result.status === "rejected");
  if (failures.length > 0)
    throw new AggregateError(
      failures.map((result) => result.reason),
      "Package consumers failed",
    );

  await verifyCanonicalFamily({
    run,
    typeScriptCli,
    temporaryRoot,
    projects: {
      schema: consumerPath(temporaryRoot, "@counterfact/generator"),
      simulator: consumerPath(temporaryRoot, simulatorPackageName),
      fluent: consumerPath(
        temporaryRoot,
        "@counterfact/fluent-client-generator",
      ),
      sta: consumerPath(temporaryRoot, "@counterfact/sta-client-generator"),
    },
  });

  process.stdout.write(
    `All isolated package closures and packed-consumer checks passed (${((performance.now() - suiteStarted) / 1000).toFixed(1)}s).\n`,
  );
} finally {
  await rm(temporaryRoot, { force: true, recursive: true });
}
