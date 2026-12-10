import { afterEach, expect, it, jest } from "@jest/globals";
import { usingTemporaryFiles } from "using-temporary-files";

import { runCli } from "../src/cli.js";

const spec = {
  openapi: "3.1.0",
  info: { title: "Pets", version: "1" },
  paths: {},
};

afterEach(() => jest.restoreAllMocks());

it("prints help and the package version without reading a spec", async () => {
  const output = jest.spyOn(process.stdout, "write").mockReturnValue(true);

  await runCli(["--help"], "2.0.0");
  await runCli(["-V"], "2.0.0");

  expect(output).toHaveBeenCalledWith(
    expect.stringContaining(
      "Usage: counterfact-schemas <openapi> <destination>",
    ),
  );
  expect(output).toHaveBeenCalledWith("2.0.0\n");
});

it("rejects missing arguments and invalid enum styles before generation", async () => {
  await expect(runCli([], "2.0.0")).rejects.toThrow(
    "Provide an OpenAPI source and a destination.",
  );
  await expect(
    runCli(["missing.yaml", "types", "--enum-style", "invalid"], "2.0.0"),
  ).rejects.toThrow("--enum-style must be one of union, enum, const.");
});

it("applies ordered overlays and presentation flags to standalone schema output", async () => {
  await usingTemporaryFiles(async ($) => {
    await $.add(
      "openapi.json",
      JSON.stringify({
        ...spec,
        components: {
          schemas: {
            Pet: {
              type: "object",
              properties: { name: { type: ["string", "null"], minLength: 2 } },
            },
            Status: {
              type: "string",
              enum: ["active"],
              "x-enumNames": ["Active"],
            },
          },
        },
      }),
    );
    for (const [name, type] of [
      ["first", "boolean"],
      ["second", "number"],
    ]) {
      await $.add(
        `${name}.json`,
        JSON.stringify({
          overlay: "1.0.0",
          actions: [
            {
              target: "$.components.schemas.Pet.properties",
              update: { age: { type } },
            },
          ],
        }),
      );
    }

    const output = jest.spyOn(process.stdout, "write").mockReturnValue(true);
    await runCli(
      [
        $.path("openapi.json"),
        $.path("types"),
        "--overlay",
        $.path("first.json"),
        "--overlay",
        $.path("second.json"),
        "--enum-style",
        "enum",
        "--prefer-interfaces",
        "--ignore-nullable",
        "--validation-jsdoc",
      ],
      "2.0.0",
    );
    const pet = await $.read("types/Pet.ts");
    expect(pet).toContain("export interface Pet");
    expect(pet).toContain("age?: number");
    expect(pet).not.toContain("| null");
    expect(pet).toContain("@minLength 2");
    expect(await $.read("types/Status.ts")).toContain("export enum Status");
    expect(output).toHaveBeenCalledWith("Generated 2 schema modules.\n");
  });
});

it("reports a spec with no schema modules", async () => {
  await usingTemporaryFiles(async ($) => {
    await $.add("openapi.json", JSON.stringify(spec));
    const output = jest.spyOn(process.stdout, "write").mockReturnValue(true);

    await runCli([$.path("openapi.json"), $.path("types")], "2.0.0");

    expect(output).toHaveBeenCalledWith("No schemas found.\n");
  });
});
