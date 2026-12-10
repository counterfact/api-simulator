import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(testDirectory, "../..");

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
  path.join(tmpdir(), "counterfact-client-consumer-"),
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

  const typesTarball = await pack(
    path.resolve(packageRoot, "../types"),
    tarballDirectory,
    cacheDirectory,
  );
  const clientTarball = await pack(
    packageRoot,
    tarballDirectory,
    cacheDirectory,
  );

  // eslint-disable-next-line security/detect-non-literal-fs-filename -- This installed-consumer smoke test intentionally reads/writes fixtures beneath its generated temporary consumer/cache directories.
  await writeFile(
    path.join(consumerDirectory, "package.json"),
    `${JSON.stringify({ name: "client-consumer", private: true, type: "module" }, undefined, 2)}\n`,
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
      typesTarball,
      clientTarball,
    ],
    consumerDirectory,
  );

  // eslint-disable-next-line security/detect-non-literal-fs-filename -- This installed-consumer smoke test intentionally reads/writes fixtures beneath its generated temporary consumer/cache directories.
  await writeFile(
    path.join(consumerDirectory, "consume.mjs"),
    `import assert from "node:assert/strict";
import http from "node:http";
import { createFetchRoute } from "@counterfact/client/fetch";
import { equal, ucs2length } from "@counterfact/client/validation-helpers";
import { createOpenApiRouteCatalog, createRouteFunction } from "@counterfact/client";

assert.equal(equal({ id: 43 }, { id: 43 }), true);
assert.equal(ucs2length("🐈"), 1);

let captured;
const server = http.createServer((request, response) => {
  let body = "";
  request.setEncoding("utf8");
  request.on("data", (chunk) => { body += chunk; });
  request.on("end", () => {
    captured = { body, headers: request.headers, method: request.method, url: request.url };
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ accepted: true }));
  });
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

try {
  const address = server.address();
  assert(address && typeof address !== "string");
  const catalog = createOpenApiRouteCatalog({
    paths: {
      "/pets/{petId}": {
        post: {
          summary: "Update a pet",
          parameters: [
            { in: "path", name: "petId", required: true, type: "integer" },
            { in: "query", name: "notify", required: true, type: "boolean" },
          ],
          responses: { "200": { description: "Accepted" } },
        },
      },
    },
  });
  const route = createRouteFunction(address.port, "127.0.0.1", catalog);
  const base = route("/pets/{petId}").method("post");
  assert.equal(base.ready(), false);
  assert.deepEqual(base.missing()?.path?.map(({ name }) => name), ["petId"]);

  const request = base
    .path({ petId: 42 })
    .query({ notify: true })
    .headers({ "X-Consumer": "packed" })
    .body({ status: "sold" });
  assert.equal(request.ready(), true);
  const helpOutput = [];
  const originalLog = console.log;
  console.log = (message) => helpOutput.push(String(message));
  try {
    assert.equal(request.help(), undefined);
  } finally {
    console.log = originalLog;
  }
  assert.match(helpOutput.join("\\n"), /Update a pet/);

  const rawResponse = await request.send();
  assert(rawResponse.includes("HTTP/1.1 200 OK"));
  assert.match(rawResponse, /"accepted":true/);
  assert.deepEqual(captured, {
    body: '{"status":"sold"}',
    headers: {
      connection: "close",
      "content-length": "17",
      "content-type": "application/json",
      host: "127.0.0.1",
      "x-consumer": "packed",
    },
    method: "POST",
    url: "/pets/42?notify=true",
  });
  const fetchRoute = createFetchRoute({
    "/pets/{petId}": {
      post: {
        parameters: [{ name: "petId", location: "path", required: true, style: "simple", explode: false }],
        body: { mediaType: "application/json", required: true },
        responses: { 200: ["application/json"] },
      },
    },
  }, { baseUrl: \`http://127.0.0.1:\${address.port}\` });
  const pet = fetchRoute("/").segment("pets/{petId}").method("post").path({ petId: 43 });
  assert.equal("send" in pet, false);
  const result = await pet.body({ status: "available" }).send();
  assert.equal(result.matchedStatus, "200");
  assert.deepEqual(result.body, { accepted: true });
  assert.equal(captured.body, '{"status":"available"}');
  assert.equal(captured.url, "/pets/43");
} finally {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
`,
  );

  const result = await run(
    executable("node"),
    ["consume.mjs"],
    consumerDirectory,
  );
  assert.match(result.stdout, /REQUEST #1/);
  assert.match(result.stdout, /RESPONSE #1/);

  process.stdout.write("Packed @counterfact/client consumer passed.\n");
} finally {
  await rm(temporaryRoot, { force: true, recursive: true });
}
