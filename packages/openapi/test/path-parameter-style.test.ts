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

  it("wraps every whole-segment parameter in underscores", () => {
    expect(
      routePathToFilePath(
        "/a/{InstitutionId}/calendars/{calendarId}/rules",
        "underscore",
      ),
    ).toBe("/a/_InstitutionId_/calendars/_calendarId_/rules");
  });

  it("converts repository-relative paths without a leading slash", () => {
    expect(routePathToFilePath("types/paths/pets/{petId}", "underscore")).toBe(
      "types/paths/pets/_petId_",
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
    expect(filePathToRoutePath("/pets/_petId_")).toBe("/pets/_petId_");
  });

  it("reads underscore-wrapped segments back as parameters", () => {
    expect(
      filePathToRoutePath("/a/_InstitutionId_/calendars/_id_", "underscore"),
    ).toBe("/a/{InstitutionId}/calendars/{id}");
  });

  it("keeps reserved and partly underscored names literal", () => {
    for (const segment of [
      "_.context",
      "_.counterfact-legacy-0123456789abcdef",
      "_",
      "__",
      "_petId",
      "petId_",
    ]) {
      expect(filePathToRoutePath(`/pets/${segment}`, "underscore")).toBe(
        `/pets/${segment}`,
      );
    }
  });

  it("inverts routePathToFilePath for compatible paths", () => {
    const routePath = "/pets/{pet-id}/toys/{toy.id}/{_toy_name_}/{_}";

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
    expect(pathParameterStyleIssue("/_weird_/{a b}.x", "braces")).toBe(
      undefined,
    );
  });

  it("accepts ordinary parameters and literals with the underscore style", () => {
    expect(
      pathParameterStyleIssue(
        "/pets/{pet-id}/toys/{toy.id}/_x/y_/__internal/_/__",
        "underscore",
      ),
    ).toBe(undefined);
  });

  it("rejects literal segments that would read back as parameters", () => {
    expect(pathParameterStyleIssue("/_internal_/status", "underscore")).toMatch(
      /literal segment "_internal_"/u,
    );
  });

  it("rejects segments that mix a parameter with other text", () => {
    expect(pathParameterStyleIssue("/report.{format}", "underscore")).toMatch(
      /segment "report\.\{format\}" combines a path parameter/u,
    );
  });

  it("accepts a final .d parameter, which cannot name a declaration file", () => {
    expect(routePathToFilePath("/files/{types.d}", "underscore")).toBe(
      "/files/_types.d_",
    );
    expect(
      pathParameterStyleIssue("/files/{types.d}", "underscore"),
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
        ["/pets/{petId}", "/_internal_"],
        "underscore",
      ),
    ).toThrow(
      /Cannot generate files for the OpenAPI path "\/_internal_": .*"braces" path parameter style/u,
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
