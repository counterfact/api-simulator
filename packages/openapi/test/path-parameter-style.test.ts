import { describe, expect, it } from "@jest/globals";

import {
  assertPathParameterStyleCompatible,
  filePathToRoutePath,
  isPathParameterStyle,
  pathParameterStyleIssue,
  routePathToFilePath,
} from "../src/index.js";

describe("routePathToFilePath", () => {
  it("leaves paths unchanged with the default braces style", () => {
    expect(routePathToFilePath("/pets/{petId}")).toBe("/pets/{petId}");
    expect(routePathToFilePath("/pets/{petId}", "braces")).toBe(
      "/pets/{petId}",
    );
  });

  it("spells every whole-segment parameter with a double underscore", () => {
    expect(
      routePathToFilePath(
        "/a/{InstitutionId}/calendars/{calendarId}/rules",
        "underscore",
      ),
    ).toBe("/a/__InstitutionId/calendars/__calendarId/rules");
  });

  it("converts repository-relative paths without a leading slash", () => {
    expect(routePathToFilePath("types/paths/pets/{petId}", "underscore")).toBe(
      "types/paths/pets/__petId",
    );
  });

  it("does not convert segments that are not a single parameter", () => {
    expect(routePathToFilePath("/report.{format}", "underscore")).toBe(
      "/report.{format}",
    );
    expect(routePathToFilePath("/pets/mine", "underscore")).toBe("/pets/mine");
  });
});

describe("filePathToRoutePath", () => {
  it("leaves paths unchanged with the default braces style", () => {
    expect(filePathToRoutePath("/pets/__petId")).toBe("/pets/__petId");
  });

  it("reads double-underscore segments back as parameters", () => {
    expect(
      filePathToRoutePath("/a/__InstitutionId/calendars/__id", "underscore"),
    ).toBe("/a/{InstitutionId}/calendars/{id}");
  });

  it("keeps reserved and bare-underscore names literal", () => {
    expect(filePathToRoutePath("/pets/_.context", "underscore")).toBe(
      "/pets/_.context",
    );
    expect(filePathToRoutePath("/pets/__", "underscore")).toBe("/pets/__");
    expect(filePathToRoutePath("/pets/_petId", "underscore")).toBe(
      "/pets/_petId",
    );
  });

  it("inverts routePathToFilePath for compatible paths", () => {
    const routePath = "/pets/{pet-id}/toys/{toy.id}/{toy_name}";

    expect(
      filePathToRoutePath(
        routePathToFilePath(routePath, "underscore"),
        "underscore",
      ),
    ).toBe(routePath);
  });
});

describe("pathParameterStyleIssue", () => {
  it("accepts every path with the braces style", () => {
    expect(pathParameterStyleIssue("/__weird/{a b}.x", "braces")).toBe(
      undefined,
    );
  });

  it("accepts ordinary parameters and literals with the underscore style", () => {
    expect(
      pathParameterStyleIssue(
        "/pets/{pet-id}/toys/{toy.id}/_x/__",
        "underscore",
      ),
    ).toBe(undefined);
  });

  it("rejects literal segments that would read back as parameters", () => {
    expect(pathParameterStyleIssue("/__internal/status", "underscore")).toMatch(
      /literal segment "__internal"/u,
    );
  });

  it("rejects segments that mix a parameter with other text", () => {
    expect(pathParameterStyleIssue("/report.{format}", "underscore")).toMatch(
      /segment "report\.\{format\}" combines a path parameter/u,
    );
  });

  it("rejects a final parameter that would name a declaration file", () => {
    expect(pathParameterStyleIssue("/files/{types.d}", "underscore")).toMatch(
      /final path parameter name "types\.d"/u,
    );
    expect(pathParameterStyleIssue("/files/{types.d}//", "underscore")).toMatch(
      /final path parameter name "types\.d"/u,
    );
  });

  it("allows a .d parameter that names a directory", () => {
    expect(
      pathParameterStyleIssue("/files/{types.d}/raw", "underscore"),
    ).toBeUndefined();
  });

  it("rejects parameter names that are not safe in file names", () => {
    expect(pathParameterStyleIssue("/pets/{pet$id}", "underscore")).toMatch(
      /path parameter name "pet\$id"/u,
    );
  });
});

describe("assertPathParameterStyleCompatible", () => {
  it("names the offending OpenAPI path", () => {
    expect(() =>
      assertPathParameterStyleCompatible(
        ["/pets/{petId}", "/__internal"],
        "underscore",
      ),
    ).toThrow(
      /Cannot generate files for the OpenAPI path "\/__internal": .*"braces" path parameter style/u,
    );
  });

  it("does not throw for compatible paths", () => {
    expect(() =>
      assertPathParameterStyleCompatible(["/pets/{petId}"], "underscore"),
    ).not.toThrow();
  });
});

describe("isPathParameterStyle", () => {
  it("recognizes only the supported styles", () => {
    expect(isPathParameterStyle("braces")).toBe(true);
    expect(isPathParameterStyle("underscore")).toBe(true);
    expect(isPathParameterStyle("brackets")).toBe(false);
    expect(isPathParameterStyle(undefined)).toBe(false);
  });
});
