import ts from "typescript";
import { describe, expect, it } from "@jest/globals";

import { Coder } from "../src/coder.js";
import { ScriptRegistry } from "../src/script-registry.js";
import { Requirement } from "../src/requirement.js";
import { Specification } from "../src/specification.js";

describe("integration Test", () => {
  it("writes some code", async () => {
    const specification = new Specification(
      new Requirement({
        paths: {
          "/accounts": {
            get: {},
            post: {},
          },

          "/accounts/{id}": {
            get: {},
            put: {},
          },
        },
      }),
    );

    const repository = new ScriptRegistry("types/");
    const requirement = await specification.getRequirement("#/paths");

    class OperationCoder extends Coder {
      *names() {
        yield `HTTP_${this.requirement.url.split("/").at(-1).toUpperCase()}`;
      }

      write() {
        return ts.factory.createArrowFunction(
          undefined,
          undefined,
          [],
          undefined,
          ts.factory.createToken(ts.SyntaxKind.EqualsGreaterThanToken),
          ts.factory.createBlock([], false),
        );
      }
    }

    requirement.forEach((pathDefinition, key) => {
      pathDefinition.forEach((operation) => {
        repository.get(`paths${key}.ts`).export(new OperationCoder(operation));
      });
    });

    const account = repository.get("paths/accounts.ts");
    const accountId = repository.get("paths/accounts/{id}.ts");

    await account.finished();

    await expect(account.contents()).resolves.toBe(
      "export const HTTP_GET = () => {};\nexport const HTTP_POST = () => {};\n",
    );
    await expect(accountId.contents()).resolves.toBe(
      "export const HTTP_GET = () => {};\nexport const HTTP_PUT = () => {};\n",
    );
  });
});
