type Schema = Record<string, unknown> | boolean;
type ResolveUri = (base: string, reference: string) => string;
const cache = new WeakMap<object, Record<string, unknown>>();
let sequence = 0;
/** Keywords whose value maps names to schemas. */
export const schemaMapKeywords = new Set([
  "properties",
  "patternProperties",
  "$defs",
  "definitions",
  "dependentSchemas",
]);
/** Keywords whose value is a schema or a list of schemas. */
export const subschemaKeywords = new Set([
  "items",
  "prefixItems",
  "allOf",
  "anyOf",
  "oneOf",
  "not",
  "additionalProperties",
  "additionalItems",
  "contains",
  "if",
  "then",
  "else",
  "propertyNames",
  "unevaluatedProperties",
  "unevaluatedItems",
  "contentSchema",
]);
const token = (key: string) =>
  encodeURIComponent(key.replaceAll("~", "~0").replaceAll("/", "~1"));

/** Convert repeated schema nodes into URI references within the correct $id resource. */
export function validationSchema(
  schema: Schema,
  resolveUri: ResolveUri,
): Schema {
  if (typeof schema === "boolean") return schema;
  const cached = cache.get(schema);
  if (cached) return cached;
  const base = "https://counterfact.invalid/request-schema/" + ++sequence;
  const targets = new Map<object, { resource: string; pointer: string }>();
  const resources = new Map<string, object>();
  function visit(value: unknown, pointer: string, resource: string): unknown {
    if (typeof value !== "object" || value === null || Array.isArray(value))
      return value;
    const target = targets.get(value);
    if (target)
      return {
        $ref:
          target.resource === resource
            ? target.pointer
            : target.resource + target.pointer,
      };
    const source = value as Record<string, unknown>;
    const id =
      typeof source.$id === "string"
        ? resolveUri(resource, source.$id)
        : undefined;
    if (id !== undefined) {
      if (resources.get(id) === value) return { $ref: id };
      resource = id;
      pointer = "#";
      resources.set(id, value);
    }
    targets.set(value, { resource, pointer });
    const result: Record<string, unknown> = { ...source };
    if (id !== undefined) result.$id = id;
    for (const [key, child] of Object.entries(source)) {
      const path = pointer + "/" + token(key);
      if (
        schemaMapKeywords.has(key) &&
        typeof child === "object" &&
        child !== null &&
        !Array.isArray(child)
      ) {
        // eslint-disable-next-line security/detect-object-injection -- key comes from own schema entries and is checked against the fixed schema-keyword sets before assignment.
        result[key] = Object.fromEntries(
          Object.entries(child).map(([name, node]) => [
            name,
            visit(node, path + "/" + token(name), resource),
          ]),
        );
      } else if (subschemaKeywords.has(key)) {
        // eslint-disable-next-line security/detect-object-injection -- key comes from own schema entries and is checked against the fixed schema-keyword sets before assignment.
        result[key] = Array.isArray(child)
          ? child.map((node, index) =>
              visit(node, path + "/" + index, resource),
            )
          : visit(child, path, resource);
      }
    }
    return result;
  }
  const normalized = visit(schema, "#", base) as Record<string, unknown>;
  normalized.$id ??= base;
  cache.set(schema, normalized);
  return normalized;
}
