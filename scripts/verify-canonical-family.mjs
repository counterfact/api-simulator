import assert from "node:assert/strict";
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(
  new URL("../test-fixtures/openapi/canonical-family.yaml", import.meta.url),
);
const output = "canonical";
const flags = [
  "--enum-style",
  "enum",
  "--prefer-interfaces",
  "--validation-jsdoc",
];
const compilerOptions = ["--ignoreConfig", "--target", "ES2022", "--strict"];

const schemaConsumer = `
import type { RecordAlias as SimulatorRecord } from "../counterfact-api-simulator/canonical/types/components/schemas/RecordAlias.js";
import type { RecordAlias as FluentRecord } from "../counterfact-fluent-client-generator/canonical/types/components/schemas/RecordAlias.js";
import type { RecordAlias as StaRecord } from "../counterfact-sta-client-generator/canonical/types/RecordAlias.js";
import type { AnnotatedRecord } from "./canonical/AnnotatedRecord.js";
import type { Record, record as LowercaseRecord } from "./canonical/Record.js";
import type { RecordAlias } from "./canonical/RecordAlias.js";
import type { Selection } from "./canonical/Selection.js";
import { State } from "./canonical/State.js";
import type { Unused } from "./canonical/Unused.js";
import type { Upload } from "./canonical/Upload.js";

type Assignable<Actual extends Expected, Expected> = Actual;
export type SchemaInteroperability = [
  Assignable<RecordAlias, SimulatorRecord>,
  Assignable<SimulatorRecord, RecordAlias>,
  Assignable<RecordAlias, FluentRecord>,
  Assignable<FluentRecord, RecordAlias>,
  Assignable<RecordAlias, StaRecord>,
  Assignable<StaRecord, RecordAlias>,
];

const child: Record = { id: 2, state: State.Published, title: "Child", details: { label: "child" } };
const record: RecordAlias = {
  id: 1,
  state: State.Draft,
  title: null,
  details: { label: "root", child },
  selection: { kind: "count", quantity: 3 },
};
const annotated: AnnotatedRecord = { ...record, note: "retained" };
const lowercase: LowercaseRecord = true;
const unused: Unused = "still generated";
const canonicalUpload: Upload[] = [{ file: "YQ==" }, { file: new Uint8Array([97]), caption: "a" }];
// @ts-expect-error recursive children must satisfy the whole record
const invalidChild: Record = { ...record, details: { label: "child", child: { id: 3 } } };
// @ts-expect-error nullable fields can still be required
const missingTitle: Record = { id: 1, state: State.Draft, details: { label: "root" } };
// @ts-expect-error the named enum is preserved
const invalidState: Record = { ...record, state: "archived" };
// @ts-expect-error union members carry different fields
const invalidSelection: Selection = { kind: "text", quantity: 1 };
// @ts-expect-error composition retains required properties
const missingNote: AnnotatedRecord = record;
// @ts-expect-error case-coalesced declarations retain separate types
const invalidLowercase: LowercaseRecord = record;
// @ts-expect-error Blob is a transport type, not a canonical schema type
const invalidUpload: Upload = { file: new Blob() };
`;

const simulatorConsumer = `
import type { MultipartFile } from "./canonical/counterfact-types/index.ts";
import type { Routes } from "./canonical/types/index.js";

export const upload: Routes["/uploads"]["POST"] = ($) => {
  const file: MultipartFile = $.body.file;
  const bytes: Uint8Array = file.data;
  const caption: string | undefined = $.body.caption;
  // @ts-expect-error simulator handlers receive metadata and bytes
  const raw: string = $.body.file;
  return $.response.status(201).random();
};
`;

const fluentConsumer = `
import { createClient } from "./canonical/index.js";
import type { RecordAlias } from "./canonical/types/components/schemas/RecordAlias.js";

export async function exercise() {
  const route = createClient({ baseUrl: "https://example.test" });
  const get = route("/records/{id}").method("get");
  const response = await get.path({ id: 1 }).send();
  if (response.status === 200) {
    const record: RecordAlias = response.body;
    const title: string | null = record.title;
  }

  const upload = route("/uploads").method("post");
  await upload.body({ file: new Blob(["a"]) }).send();
  await upload.body({ file: new Uint8Array([97]), caption: "a" }).send();
  // @ts-expect-error the path parameter remains numeric
  get.path({ id: "1" });
  // @ts-expect-error a multipart file part expects bytes or a Blob
  upload.body({ file: "YQ==" });
}
`;

const staConsumer = `
import { Api } from "./sdk/clients/index.js";
import { Uploads } from "./sdk/clients/Uploads.js";
import { HttpClient } from "./sdk/http-client.js";
import type { RecordAlias } from "./sdk/types/RecordAlias.js";
import { State } from "./sdk/types/State.js";

const record: RecordAlias = { id: 7, state: State.Draft, title: null, details: { label: "root" } };
const calls: string[] = [];
const transport = new HttpClient({
  baseUrl: "https://example.test",
  customFetch: async (input, init) => {
    const url = new URL(String(input));
    calls.push(url.pathname);
    if (url.pathname === "/uploads") {
      if (!(init?.body instanceof FormData)) throw new Error("Expected a multipart body");
      const file = init.body.get("file");
      if (!(file instanceof Blob) || await file.text() !== "a") throw new Error("Expected the uploaded bytes");
      return Response.json(record, { status: 201 });
    }
    if (url.pathname !== "/records/7") throw new Error("Unexpected route");
    return Response.json(record);
  },
});
const api = new Api(transport);
const uploads = new Uploads(transport);
if (false) {
  // @ts-expect-error the module class retains the canonical caption type
  uploads.uploadFile({ file: new Blob(), caption: 1 });
  // @ts-expect-error the aggregate API keeps the numeric path parameter
  api.records.getRecord("7");
}

const read: RecordAlias = (await api.records.getRecord(7)).data;
const uploaded: RecordAlias = (await uploads.uploadFile({ file: new Blob(["a"]) })).data;
if (read.id !== 7 || uploaded.title !== null || calls.join(",") !== "/records/7,/uploads") {
  throw new Error("Expected both SDK modules to use the injected transport");
}
`;

async function generatedSchemas(directory) {
  const paths =
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- Only inspect canonical output below isolated consumer directories.
    (await readdir(directory, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) =>
        path.relative(directory, path.join(entry.parentPath, entry.name)),
      )
      .sort();
  return Promise.all(
    paths.map(async (relative) => [
      relative.split(path.sep).join("/"),
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- The path comes from enumerating this canonical output directory.
      await readFile(path.join(directory, relative)),
    ]),
  );
}

async function compileConsumer(
  run,
  typeScriptCli,
  project,
  name,
  contents,
  outputOptions,
) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The consumer is written into a dedicated temporary project.
  await writeFile(path.join(project, name), contents);
  await run(
    process.execPath,
    [typeScriptCli, ...compilerOptions, ...outputOptions, name],
    project,
  );
}

export async function verifyCanonicalFamily({
  run,
  typeScriptCli,
  projects,
  temporaryRoot,
}) {
  const inputs = [
    [
      projects.schema,
      "@counterfact/generator/bin/counterfact-schemas.js",
      [],
      output,
    ],
    [
      projects.simulator,
      "@counterfact/api-simulator/bin/counterfact.js",
      ["--generate", "--no-update-check"],
      path.join(output, "types/components/schemas"),
    ],
    [
      projects.fluent,
      "@counterfact/fluent-client-generator/bin/fluent-client-generator.js",
      [],
      path.join(output, "types/components/schemas"),
    ],
    [
      projects.sta,
      "@counterfact/sta-client-generator/bin/sta-client-generator.js",
      [],
      path.join(output, "types"),
    ],
  ];
  let expected;
  for (const [project, bin, options, schemaPath] of inputs) {
    await run(
      process.execPath,
      [
        path.join(project, "node_modules", bin),
        source,
        output,
        ...flags,
        ...options,
      ],
      project,
    );
    const schemas = await generatedSchemas(path.join(project, schemaPath));
    if (expected === undefined) {
      assert.deepEqual(
        schemas.map(([name]) => name),
        [
          "AnnotatedRecord.ts",
          "Record.ts",
          "RecordAlias.ts",
          "Selection.ts",
          "State.ts",
          "Unused.ts",
          "Upload.ts",
        ],
      );
      assert.match(schemas[1][1].toString("utf8"), /@min 1/u);
      expected = schemas;
    } else {
      assert.deepEqual(
        schemas,
        expected,
        `${bin} disagrees with standalone canonical schema files`,
      );
    }
  }

  await compileConsumer(
    run,
    typeScriptCli,
    projects.schema,
    "family-models.ts",
    schemaConsumer,
    ["--module", "NodeNext", "--noEmit"],
  );
  await compileConsumer(
    run,
    typeScriptCli,
    projects.simulator,
    "family-simulator.ts",
    simulatorConsumer,
    [
      "--module",
      "ESNext",
      "--moduleResolution",
      "Bundler",
      "--noEmit",
      "--allowImportingTsExtensions",
    ],
  );
  await compileConsumer(
    run,
    typeScriptCli,
    projects.fluent,
    "family-fluent.ts",
    fluentConsumer,
    ["--module", "NodeNext", "--noEmit"],
  );

  const detached = path.join(temporaryRoot, "detached-sdk-consumer");
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The detached consumer is a sibling of the npm consumers and has no installs of its own.
  await mkdir(detached);
  await cp(path.join(projects.sta, output), path.join(detached, "sdk"), {
    recursive: true,
  });
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- Mark only the detached SDK consumer as ESM.
  await writeFile(path.join(detached, "package.json"), '{"type":"module"}\n');
  await run(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      'import assert from "node:assert/strict"; for (const name of ["@counterfact/runtime", "@counterfact/client"]) assert.throws(() => import.meta.resolve(name), { code: "ERR_MODULE_NOT_FOUND" });',
    ],
    detached,
  );
  await compileConsumer(
    run,
    typeScriptCli,
    detached,
    "family-sta.ts",
    staConsumer,
    ["--module", "NodeNext", "--outDir", "built"],
  );
  await run(process.execPath, ["built/family-sta.js"], detached);

  process.stdout.write(
    "Verified identical canonical schemas and compiled consumers across the installed applications.\n",
  );
}
