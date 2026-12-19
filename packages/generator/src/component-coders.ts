import { Requirement } from "./requirement.js";
import { SchemaTypeCoder } from "./schema-type-coder.js";
import type { Specification } from "./specification.js";

/** Reference each component so its coder resolves aliases and chooses its module. */
export function componentReferences(
  specification: Specification,
  category: string,
) {
  return references(specification, `#/components/${category}`);
}

function references(specification: Specification, prefix: string) {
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
  collection = "components/schemas",
) {
  return references(specification, `#/${collection}`).map(
    ([name, reference]) =>
      [name, new SchemaTypeCoder(reference, version)] as const,
  );
}
