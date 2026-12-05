import { describe, expect, it } from "@jest/globals";
import {
  Coder,
  Requirement,
  printNode,
  stringType,
  typeLiteral,
  typeProperty,
} from "@counterfact/generator/typescript";

import {
  declareOperationVersion,
  operationVersionStatements,
} from "../../src/generation/operation-versions.js";
import { Repository } from "../../src/generation/repository.js";
import { importSharedType } from "../../src/generation/simulator-type-imports.js";

describe("simulator operation modules", () => {
  it("creates import statements for shared types", () => {
    const repository = new Repository();

    const script1 = repository.get("paths/import-to-me.ts");
    const script2 = repository.get("paths/sub/sub/import-to-me.ts");

    importSharedType(script1, "SomeType");
    importSharedType(script2, "SomeType");

    expect(script1.externalImportStatements().map(printNode)).toStrictEqual([
      'import type { SomeType } from "../counterfact-types/index.ts";',
    ]);

    expect(script2.externalImportStatements().map(printNode)).toStrictEqual([
      'import type { SomeType } from "../../../counterfact-types/index.ts";',
    ]);
  });

  it("declares versioned code grouped by name and coder version", async () => {
    const repository = new Repository();

    class V1AccountTypeCoder extends Coder {
      public version = "1.0.0";

      *names() {
        yield "AccountV1";
      }

      write() {
        return typeLiteral([typeProperty("id", stringType())]);
      }
    }

    class V2AccountTypeCoder extends Coder {
      public version = "2.0.0";

      *names() {
        yield "AccountV2";
      }

      write() {
        return typeLiteral([
          typeProperty("id", stringType()),
          typeProperty("email", stringType()),
        ]);
      }
    }

    const script = repository.get("export-to-me.ts");

    declareOperationVersion(
      script,
      new V1AccountTypeCoder(new Requirement({})),
      "Account",
      "/account",
    );
    declareOperationVersion(
      script,
      new V2AccountTypeCoder(new Requirement({})),
      "Account",
      "/account",
    );

    await repository.finished();

    expect(
      (await operationVersionStatements(script)).map(printNode),
    ).toStrictEqual([
      'export type Versions = { Account: { "1.0.0": { id: string; }; "2.0.0": { id: string; email: string; }; }; };',
    ]);
  });

  it("outputs the contents including Versions when versions are declared", async () => {
    const repository = new Repository();
    const script = repository.get("script.ts");

    class UserCoder extends Coder {
      public version = "2025-01";

      write() {
        return typeLiteral([typeProperty("id", stringType())]);
      }
    }

    declareOperationVersion(
      script,
      new UserCoder(new Requirement({})),
      "User",
      "/user",
    );
    await repository.finished();

    await expect(
      script.contents({
        leadingDeclarations: await operationVersionStatements(script),
      }),
    ).resolves.toContain(
      'export type Versions = { User: { "2025-01": { id: string } } };\n',
    );
  });
});
