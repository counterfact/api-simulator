import assert from "node:assert/strict";
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(
  new URL("../test-fixtures/openapi/canonical-family.yaml", import.meta.url),
);
const overlay = fileURLToPath(
  new URL(
    "../test-fixtures/openapi/canonical-family.overlay.yaml",
    import.meta.url,
  ),
);
const output = "canonical";
const overlayOutput = "canonical-overlay";
const compilerOptions = ["--ignoreConfig", "--target", "ES2022", "--strict"];

const schemaConsumer = `
import type { RecordAlias as SimulatorRecord } from "../counterfact/canonical/types/components/schemas/RecordAlias.js";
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
import { Api as GroupedApi } from "./grouped-sdk/clients/index.js";
import { UsersClient } from "./grouped-sdk/clients/UsersClient.js";
import { HttpClient as GroupedHttpClient, type RequestParams } from "./grouped-sdk/http-client.js";
import type { RecordAlias as UserDto } from "./grouped-sdk/types/RecordAlias.js";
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

declare module "./grouped-sdk/http-client.js" {
  interface FullRequestParams {
    preferAsync?: boolean;
  }
}

class ExtendedUsersClient extends UsersClient {
  override getUser = (id: number, params: RequestParams = {}) =>
    this.http.request<UserDto>({
      path: "/v1/services/users/" + id,
      method: "GET",
      format: "json",
      secure: true,
      ...params,
    });
}

const user = { id: 7, state: "draft", title: "User", details: { label: "root" } } satisfies UserDto;
const userCalls: [string, boolean | undefined][] = [];
const groupedTransport = new GroupedHttpClient<string>({
  baseUrl: "https://example.test",
  securityWorker: (token) => ({ headers: { authorization: "Bearer " + token } }),
  customFetch: async (input, init: (RequestInit & { preferAsync?: boolean }) | undefined) => {
    if (new Headers(init?.headers).get("authorization") !== "Bearer fixture-token") {
      throw new Error("Expected the shared security worker to supply credentials");
    }
    userCalls.push([new URL(String(input)).pathname, init?.preferAsync]);
    return Response.json(user);
  },
});
groupedTransport.setSecurityData("fixture-token");
const grouped = new GroupedApi(groupedTransport);
const generated: UserDto = (await grouped.usersClient.getUser(7, { preferAsync: true })).data;
const extended: UserDto = (await new ExtendedUsersClient(groupedTransport).getUser(8)).data;
if (
  generated.id !== 7 || extended.id !== 7 ||
  JSON.stringify(userCalls) !== JSON.stringify([["/v1/services/users/7", true], ["/v1/services/users/8", undefined]])
) {
  throw new Error("Expected grouped and extended clients to forward typed options to custom Fetch");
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

async function verifyCanonicalSchemas(
  run,
  projects,
  destination,
  flags,
  staFlags = [],
) {
  const inputs = [
    [
      projects.schema,
      "@counterfact/generator/bin/counterfact-schemas.js",
      [],
      "",
    ],
    [
      projects.simulator,
      "counterfact/bin/counterfact.js",
      ["--generate", "--no-update-check"],
      "types/components/schemas",
    ],
    [
      projects.fluent,
      "@counterfact/fluent-client-generator/bin/fluent-client-generator.js",
      [],
      "types/components/schemas",
    ],
    [
      projects.sta,
      "@counterfact/sta-client-generator/bin/sta-client-generator.js",
      staFlags,
      "types",
    ],
  ];
  let expected;
  for (const [project, bin, options, schemaPath] of inputs) {
    await run(
      process.execPath,
      [
        path.join(project, "node_modules", bin),
        source,
        destination,
        ...flags,
        ...options,
      ],
      project,
    );
    const schemas = await generatedSchemas(
      path.join(project, destination, schemaPath),
    );
    if (expected === undefined) {
      expected = schemas;
    } else {
      assert.deepEqual(
        schemas,
        expected,
        `${bin} disagrees with standalone canonical schema files for ${destination}`,
      );
    }
  }
  return new Map(
    expected.map(([name, contents]) => [name, contents.toString("utf8")]),
  );
}

export async function verifyCanonicalFamily({
  run,
  typeScriptCli,
  projects,
  temporaryRoot,
}) {
  const standard = await verifyCanonicalSchemas(run, projects, output, [
    "--enum-style",
    "enum",
    "--prefer-interfaces",
    "--validation-jsdoc",
  ]);
  assert.deepEqual(
    [...standard.keys()],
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
  assert.match(standard.get("Record.ts"), /@min 1/u);
  assert.match(standard.get("Record.ts"), /title: string \| null;/u);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- The installed simulator just generated this isolated output directory.
  const simulatorEntries = await readdir(path.join(projects.simulator, output));
  assert.deepEqual(
    simulatorEntries.filter((entry) =>
      ["client", "clients", "http-client", "http-client.ts"].includes(entry),
    ),
    [],
    "Generating the simulation must leave client generation to the client CLIs",
  );

  const alternate = await verifyCanonicalSchemas(
    run,
    projects,
    overlayOutput,
    ["--overlay", overlay, "--enum-style", "const", "--ignore-nullable"],
    ["--module-name-index", "2", "--module-class-suffix", "Client"],
  );
  const record = alternate.get("Record.ts");
  assert.match(record, /export type Record =/u);
  assert.match(record, /title: string;/u);
  assert.match(record, /overlayTag\?: "from-overlay";/u);
  assert.doesNotMatch(record, /@min 1/u);
  assert.match(alternate.get("State.ts"), /export const State =/u);
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- This is the grouped client module just generated in the isolated STA consumer.
  const groupedModule = await readFile(
    path.join(projects.sta, overlayOutput, "clients", "UsersClient.ts"),
    "utf8",
  );
  assert.match(
    groupedModule,
    /\* @summary Find a user\.\r?\n\s+\* Preserve a multiline summary\./u,
  );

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
  await cp(
    path.join(projects.sta, overlayOutput),
    path.join(detached, "grouped-sdk"),
    { recursive: true },
  );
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
