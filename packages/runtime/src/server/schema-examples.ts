import Ajv from "ajv";
import type { JsonSchema } from "json-schema-faker";

import {
  schemaMapKeywords,
  subschemaKeywords,
  validationSchema,
} from "./validation-schema.js";

type SchemaObject = Record<string, unknown>;

const ajv = new Ajv({
  coerceTypes: false,
  inlineRefs: false,
  // Unknown formats are not checked, and must not print a warning per example.
  logger: false,
  strict: false,
});

const cache = new WeakMap<object, SchemaObject>();

function isObject(value: unknown): value is SchemaObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function matchesSchema(example: unknown, schema: SchemaObject): boolean {
  try {
    return (
      ajv.validate(
        validationSchema(schema, ajv.opts.uriResolver.resolve),
        example,
      ) === true
    );
  } catch {
    // Ajv cannot compile every OpenAPI schema (for example, a boolean
    // `exclusiveMinimum` from OpenAPI 3.0). Trust an example it cannot check.
    return true;
  }
}

function visit(value: unknown): unknown {
  if (!isObject(value)) return value;

  const cached = cache.get(value);
  if (cached) return cached;

  const result: SchemaObject = { ...value };
  // Store the copy before visiting children so recursive schemas terminate.
  cache.set(value, result);

  if ("example" in value && !matchesSchema(value.example, value)) {
    delete result.example;
  }

  if (Array.isArray(value.examples)) {
    const examples = value.examples.filter((example) =>
      matchesSchema(example, value),
    );

    if (examples.length > 0) {
      result.examples = examples;
    } else {
      delete result.examples;
    }
  }

  for (const [key, child] of Object.entries(value)) {
    if (schemaMapKeywords.has(key) && isObject(child)) {
      // eslint-disable-next-line security/detect-object-injection -- key is an own schema entry checked against the fixed schema-keyword sets.
      result[key] = Object.fromEntries(
        Object.entries(child).map(([name, schema]) => [name, visit(schema)]),
      );
    } else if (subschemaKeywords.has(key)) {
      // eslint-disable-next-line security/detect-object-injection -- key is an own schema entry checked against the fixed schema-keyword sets.
      result[key] = Array.isArray(child) ? child.map(visit) : visit(child);
    }
  }

  return result;
}

/**
 * Copy a schema without the examples that do not match it, at any depth, so
 * that random generation falls back to a generated value for them.
 */
export function withoutInvalidExamples(schema: JsonSchema): JsonSchema {
  return visit(schema) as JsonSchema;
}
