const UNICODE_RATIO_SYMBOL = "∶";
const REGULAR_COLON = ":";

/** Escapes colons in a generated relative path. */
export function escapePathForWindows(path: string): string {
  return path.replaceAll(REGULAR_COLON, UNICODE_RATIO_SYMBOL);
}
