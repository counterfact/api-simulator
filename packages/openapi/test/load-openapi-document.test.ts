import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { promisify } from "node:util";

import { describe, expect, it } from "@jest/globals";
import { usingTemporaryFiles } from "using-temporary-files";

import { bundleOpenApiDocument, loadOpenApiDocument } from "../src/index.js";

describe("OpenAPI document loading", () => {
  it("loads a local document and dereferences a relative file", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add(
        "schemas.yaml",
        [
          "Pet:",
          "  type: object",
          "  properties:",
          "    name:",
          "      type: string",
        ].join("\n"),
      );
      await $.add(
        "openapi.yaml",
        [
          "openapi: 3.0.3",
          "info: { title: Pets, version: 1.0.0 }",
          "paths: {}",
          "components:",
          "  schemas:",
          "    Pet:",
          "      $ref: ./schemas.yaml#/Pet",
        ].join("\n"),
      );

      const document = await loadOpenApiDocument($.path("openapi.yaml"));
      const pet = (
        document.components as {
          schemas: { Pet: { properties: { name: { type: string } } } };
        }
      ).schemas.Pet;

      expect(pet.properties.name.type).toBe("string");
    });
  });

  it("loads a remote document", async () => {
    const server = createServer((_request, response) => {
      response.setHeader("content-type", "application/yaml");
      response.end(
        "openapi: 3.0.3\ninfo: { title: Remote, version: 1.0.0 }\npaths: {}\n",
      );
    });

    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });

    try {
      const address = server.address() as AddressInfo;
      expect(address).toMatchObject({ port: expect.any(Number) });

      const document = await bundleOpenApiDocument(
        `http://127.0.0.1:${address.port}/openapi.yaml`,
      );

      expect((document.info as { title: string }).title).toBe("Remote");
    } finally {
      await promisify(server.close.bind(server))();
    }
  });

  it("dereferences the $refs that an overlay adds", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add(
        "openapi.yaml",
        [
          "openapi: 3.0.3",
          "info: { title: Toggles, version: 1.0.0 }",
          "paths: {}",
          "components:",
          "  schemas:",
          "    Toggle:",
          "      type: object",
          "      properties:",
          "        enabled: { type: boolean }",
          "    Node:",
          "      type: object",
          "      properties:",
          "        next: { $ref: '#/components/schemas/Node' }",
        ].join("\n"),
      );
      await $.add(
        "overlay.yaml",
        [
          "overlay: 1.0.0",
          "actions:",
          "  - target: $.components.schemas",
          "    update:",
          "      Either:",
          "        oneOf:",
          "          - $ref: '#/components/schemas/Toggle'",
          "          - type: string",
        ].join("\n"),
      );

      const document = await loadOpenApiDocument($.path("openapi.yaml"), [
        $.path("overlay.yaml"),
      ]);
      const { schemas } = document.components as {
        schemas: {
          Either: { oneOf: unknown[] };
          Toggle: unknown;
          Node: { properties: { next: unknown } };
        };
      };

      expect(schemas.Either.oneOf[0]).toBe(schemas.Toggle);
      expect(schemas.Node.properties.next).toBe(schemas.Node);
    });
  });

  it("applies overlays in argument order", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add(
        "openapi.yaml",
        "openapi: 3.0.3\ninfo: { title: Original, version: 1.0.0 }\npaths: {}\n",
      );
      await $.add(
        "first.yaml",
        [
          "overlay: 1.0.0",
          "actions:",
          "  - target: $.info",
          "    update: { title: First, description: Retained }",
        ].join("\n"),
      );
      await $.add(
        "second.yaml",
        [
          "overlay: 1.0.0",
          "actions:",
          "  - target: $.info",
          "    update: { title: Second }",
        ].join("\n"),
      );

      const document = await loadOpenApiDocument($.path("openapi.yaml"), [
        $.path("first.yaml"),
        $.path("second.yaml"),
      ]);

      expect(document.info).toMatchObject({
        description: "Retained",
        title: "Second",
      });
    });
  });

  it("wraps malformed input with source context and preserves the cause", async () => {
    await usingTemporaryFiles(async ($) => {
      await $.add("broken.yaml", "openapi: [");
      const source = $.path("broken.yaml");

      await expect(loadOpenApiDocument(source)).rejects.toMatchObject({
        cause: expect.anything(),
        message: expect.stringContaining(
          `Could not load the OpenAPI spec from "${source}".`,
        ),
      });
    });
  });
});
