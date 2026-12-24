export function mediaTypeOf(value: string | null): string | undefined {
  return value?.split(";", 1)[0]?.trim().toLowerCase();
}

export function isJsonMediaType(value: string): boolean {
  const mediaType = mediaTypeOf(value);
  return (
    mediaType === "application/json" || mediaType?.endsWith("+json") === true
  );
}

function parameters(value: string): [string, string][] {
  return Array.from(
    value.matchAll(
      /;\s*(?<name>[^=\s;]+)\s*=\s*(?<raw>"(?:[^"\\]|\\.)*"|[^;]*)/gu,
    ),
    ({ groups }) => {
      const { name, raw } = groups!;
      const key = name!.toLowerCase();
      const trimmed = raw!.trim();
      const parameter = trimmed.startsWith('"')
        ? trimmed.slice(1, -1).replaceAll(/\\(?<character>.)/gu, "$<character>")
        : trimmed;
      return [key, key === "charset" ? parameter.toLowerCase() : parameter];
    },
  );
}

/** Return the original declaration for the most specific matching media type. */
export function matchMediaType(
  declared: readonly string[],
  contentType: string | null,
): string | undefined {
  if (contentType === null) return undefined;
  const essence = mediaTypeOf(contentType);
  const [type, subtype] = essence?.split("/") ?? [];
  if (!type || !subtype || type === "*" || subtype === "*") return undefined;
  const received = new Map(parameters(contentType));
  let match: string | undefined;
  let bestRank = -1;
  let bestParameterCount = -1;
  for (const candidate of declared) {
    const range = mediaTypeOf(candidate);
    const rank =
      range === essence
        ? 2
        : range === `${type}/*`
          ? 1
          : range === "*/*"
            ? 0
            : -1;
    if (rank < 0 || rank < bestRank) continue;
    const required = parameters(candidate);
    if (
      (rank > bestRank || required.length > bestParameterCount) &&
      required.every(([key, value]) => received.get(key) === value)
    ) {
      match = candidate;
      bestRank = rank;
      bestParameterCount = required.length;
    }
  }
  return match;
}
