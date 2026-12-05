import { Requirement } from "./requirement.js";
import { SchemaTypeCoder } from "./schema-type-coder.js";
import type { Specification } from "./specification.js";

/** Reference each component so its coder resolves aliases and chooses its module. */
export function componentReferences(
  specification: Specification,
  category: string,
) {
  const prefix = `#/components/${category}`;
  return (
    specification
      .getRequirement(prefix)
      ?.map(
        (component, name) =>
          [
            name,
            new Requirement(
              { $ref: `${prefix}/${component.escapeJsonPointer(name)}` },
              component.url,
              specification,
            ),
          ] as const,
      ) ?? []
  );
}

export function namedSchemaCoders(
  specification: Specification,
  version: string,
) {
  return componentReferences(specification, "schemas").map(
    ([name, reference]) =>
      [name, new SchemaTypeCoder(reference, version)] as const,
  );
}
