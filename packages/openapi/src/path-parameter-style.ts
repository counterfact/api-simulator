/**
 * How path parameters such as `{petId}` are spelled in the names of generated
 * files and directories (route handlers, contexts and path types).
 *
 * - `"braces"` (default): `routes/pets/{petId}.ts`
 * - `"underscore"`: `routes/pets/_petId_.ts`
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

const UNDERSCORE = "_";

const BRACED_SEGMENT = /^\{(?<name>[^{}]+)\}$/u;

/** Whether `segment` is spelled like a parameter in the underscore style. */
function isUnderscoreParameter(segment: string): boolean {
  // `_` and `__` alone stay literal: a parameter name is never empty.
  return (
    segment.length > 2 &&
    segment.startsWith(UNDERSCORE) &&
    segment.endsWith(UNDERSCORE)
  );
}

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
 * routePathToFilePath("/pets/{petId}", "underscore"); // "/pets/_petId_"
 */
export function routePathToFilePath(
  path: string,
  style: PathParameterStyle = "braces",
): string {
  if (style === "braces") return path;

  return mapSegments(path, (segment) => {
    const name = BRACED_SEGMENT.exec(segment)?.groups?.["name"];

    return name === undefined ? segment : `${UNDERSCORE}${name}${UNDERSCORE}`;
  });
}

/**
 * Inverse of {@link routePathToFilePath}: converts a path read from the file
 * system (without its file extension) to the logical route path.
 *
 * @example
 * filePathToRoutePath("/pets/_petId_", "underscore"); // "/pets/{petId}"
 */
export function filePathToRoutePath(
  path: string,
  style: PathParameterStyle = "braces",
): string {
  if (style === "braces") return path;

  return mapSegments(path, (segment) =>
    isUnderscoreParameter(segment) ? `{${segment.slice(1, -1)}}` : segment,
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

  for (const segment of openApiPath.split("/")) {
    const name = BRACED_SEGMENT.exec(segment)?.groups?.["name"];

    if (name !== undefined) {
      if (!FILE_SAFE_NAME.test(name)) {
        return `the path parameter name "${name}" can only contain letters, digits, "_", "-" and "." with the underscore path parameter style`;
      }
    } else if (segment.includes("{") || segment.includes("}")) {
      return `the segment "${segment}" combines a path parameter with other text, which the underscore path parameter style cannot represent in a file name`;
    } else if (isUnderscoreParameter(segment)) {
      return `the literal segment "${segment}" starts and ends with "${UNDERSCORE}", which the underscore path parameter style reserves for path parameters`;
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
