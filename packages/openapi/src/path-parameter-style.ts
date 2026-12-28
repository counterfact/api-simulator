/**
 * How path parameters such as `{petId}` are spelled in the names of generated
 * files and directories (route handlers, contexts and path types).
 *
 * - `"braces"` (default): `routes/pets/{petId}.ts`
 * - `"underscore"`: `routes/pets/__petId.ts`
 *
 * The underscore style exists for repositories and tools that reject `{` and
 * `}` in file names. Logical route paths (`$.route("/pets/{petId}")`, the
 * generated `Routes` type, context keys) always keep the OpenAPI braces; only
 * names on the file system change.
 */
export type PathParameterStyle = "braces" | "underscore";

/** Every supported {@link PathParameterStyle}, default first. */
export const PATH_PARAMETER_STYLES: readonly PathParameterStyle[] = [
  "braces",
  "underscore",
];

/** Returns whether `value` names a supported {@link PathParameterStyle}. */
export function isPathParameterStyle(
  value: unknown,
): value is PathParameterStyle {
  return PATH_PARAMETER_STYLES.includes(value as PathParameterStyle);
}

const UNDERSCORE_PREFIX = "__";

const BRACED_SEGMENT = /^\{(?<name>[^{}]+)\}$/u;

// Characters every common file system accepts and that ordinary file-name
// policies (shell metacharacter rules, for example) leave alone.
const FILE_SAFE_NAME = /^[\w.-]+$/u;

function mapSegments(
  path: string,
  convert: (segment: string) => string,
): string {
  return path.split("/").map(convert).join("/");
}

/**
 * Converts a route path, or a path relative to a `routes/` or `types/paths/`
 * directory, to the spelling used on the file system. Pass the path without
 * its file extension.
 *
 * @example
 * routePathToFilePath("/pets/{petId}", "underscore"); // "/pets/__petId"
 */
export function routePathToFilePath(
  path: string,
  style: PathParameterStyle = "braces",
): string {
  if (style === "braces") return path;

  return mapSegments(path, (segment) => {
    const name = BRACED_SEGMENT.exec(segment)?.groups?.["name"];

    return name === undefined ? segment : `${UNDERSCORE_PREFIX}${name}`;
  });
}

/**
 * Inverse of {@link routePathToFilePath}: converts a path read from the file
 * system (without its file extension) to the logical route path.
 *
 * @example
 * filePathToRoutePath("/pets/__petId", "underscore"); // "/pets/{petId}"
 */
export function filePathToRoutePath(
  path: string,
  style: PathParameterStyle = "braces",
): string {
  if (style === "braces") return path;

  return mapSegments(path, (segment) =>
    segment.startsWith(UNDERSCORE_PREFIX) &&
    segment.length > UNDERSCORE_PREFIX.length
      ? `{${segment.slice(UNDERSCORE_PREFIX.length)}}`
      : segment,
  );
}

/**
 * Explains why `openApiPath` cannot be written with `style`, or returns
 * `undefined` when it can. The underscore style must be able to read every
 * generated file name back to exactly one route path.
 */
export function pathParameterStyleIssue(
  openApiPath: string,
  style: PathParameterStyle,
): string | undefined {
  if (style === "braces") return undefined;

  const segments = openApiPath.split("/");
  // Terminal slashes do not create a file segment, so the route file is named
  // after the last non-empty segment.
  let fileSegmentIndex = segments.length - 1;
  while (fileSegmentIndex > 0 && segments.at(fileSegmentIndex) === "") {
    fileSegmentIndex -= 1;
  }

  for (const [index, segment] of segments.entries()) {
    const name = BRACED_SEGMENT.exec(segment)?.groups?.["name"];

    if (name !== undefined) {
      if (!FILE_SAFE_NAME.test(name)) {
        return `the path parameter name "${name}" can only contain letters, digits, "_", "-" and "." with the underscore path parameter style`;
      }
      if (name.endsWith(".d") && index === fileSegmentIndex) {
        return `the final path parameter name "${name}" would produce a TypeScript declaration file (.d.ts) with the underscore path parameter style`;
      }
    } else if (segment.includes("{") || segment.includes("}")) {
      return `the segment "${segment}" combines a path parameter with other text, which the underscore path parameter style cannot represent in a file name`;
    } else if (
      segment.startsWith(UNDERSCORE_PREFIX) &&
      segment.length > UNDERSCORE_PREFIX.length
    ) {
      return `the literal segment "${segment}" starts with "${UNDERSCORE_PREFIX}", which the underscore path parameter style reserves for path parameters`;
    }
  }

  return undefined;
}

/**
 * Throws when any of `openApiPaths` cannot be written with `style`.
 * See {@link pathParameterStyleIssue}.
 */
export function assertPathParameterStyleCompatible(
  openApiPaths: Iterable<string>,
  style: PathParameterStyle,
): void {
  for (const openApiPath of openApiPaths) {
    const issue = pathParameterStyleIssue(openApiPath, style);

    if (issue !== undefined) {
      throw new Error(
        `Cannot generate files for the OpenAPI path ${JSON.stringify(openApiPath)}: ${issue}. Rename the path or use the default "braces" path parameter style.`,
      );
    }
  }
}
