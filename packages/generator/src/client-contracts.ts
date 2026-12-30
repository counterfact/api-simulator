import ts from "typescript";

import {
  printNode,
  typeLiteral,
  typeProperty,
  typeReference,
  unionType,
  unknownType,
} from "./ast.js";
import type { Repository } from "./repository.js";
import type { Requirement } from "./requirement.js";
import { SchemaTypeCoder } from "./schema-type-coder.js";
import type { Script } from "./script.js";
import type { Specification } from "./specification.js";

/** Directory, beside `clients/`, that holds one file per schema. */
export const TYPES_DIRECTORY = "types";

/** The repository directory, under `types/`, of a document's named schemas. */
export function schemaCollection(specification: Specification): string {
  return specification.getRequirement("#/swagger") === undefined
    ? "components/schemas"
    : "definitions";
}

function isJsonMediaType(mediaType: string): boolean {
  const essence = mediaType.split(";")[0]!.trim().toLowerCase();
  return (
    essence === "application/json" ||
    (essence.startsWith("application/") && essence.endsWith("+json"))
  );
}

/**
 * `unknown` for no types, the type itself for one, otherwise the union of the
 * distinct types (responses often share an error schema).
 */
function union(types: readonly ts.TypeNode[]): ts.TypeNode {
  const distinct = [
    ...new Map(types.map((type) => [printNode(type), type])).values(),
  ];
  if (distinct.length === 0) return unknownType();
  return distinct.length === 1 ? distinct[0]! : unionType(distinct);
}

function resolve(requirement: Requirement): Requirement {
  let resolved = requirement;
  while (resolved.isReference) resolved = resolved.reference();
  return resolved;
}

/**
 * A {@link SchemaTypeCoder} for the client's modules, which live in
 * `clients/`. A reference to a named schema imports the type that
 * schema-only generation declares for it in `repository`, written to
 * `types/` with the same names and contents as `--generate-schemas-only`.
 * Other references are written inline.
 */
function clientSchemaTypeCoder(
  repository: Repository,
  collection: string,
): new (requirement: Requirement) => SchemaTypeCoder {
  const schemaPrefix = `${TYPES_DIRECTORY}/${collection}/`;

  return class ClientSchemaTypeCoder extends SchemaTypeCoder {
    protected override child(requirement: Requirement): SchemaTypeCoder {
      return new ClientSchemaTypeCoder(requirement);
    }

    public override write(script: Script): ts.TypeNode {
      if (!this.requirement.isReference) return this.writeCode(script);

      const schema = new SchemaTypeCoder(this.requirement);
      const modulePath = repository.outputPath(schema.modulePath());
      if (!modulePath.startsWith(schemaPrefix)) {
        return this.child(this.requirement.reference()).write(script);
      }

      const name = repository.get(modulePath).exportType(schema);
      const file = modulePath
        .slice(schemaPrefix.length)
        .replace(/\.ts$/u, ".js");
      return typeReference(
        script.importExternalType(name, `../${TYPES_DIRECTORY}/${file}`),
      );
    }
  };
}

/**
 * Writes the request and response types of a standalone client's
 * operations, importing named schemas from `types/` (see
 * {@link clientSchemaTypeCoder}).
 */
export class DataContracts {
  private readonly Coder: new (requirement: Requirement) => SchemaTypeCoder;

  public constructor(specification: Specification, repository: Repository) {
    this.Coder = clientSchemaTypeCoder(
      repository,
      schemaCollection(specification),
    );
  }

  /** Writes the type of `schema`, importing the schemas it references. */
  public type(script: Script, schema: Requirement | undefined): ts.TypeNode {
    return schema === undefined
      ? unknownType()
      : new this.Coder(schema).write(script);
  }

  /**
   * The resolved parameters of an operation, keyed by `location:name`, with
   * operation-level parameters overriding path-level ones.
   */
  public parameters(
    pathItem: Requirement,
    operation: Requirement,
  ): Map<string, Requirement> {
    const parameters = new Map<string, Requirement>();
    for (const list of [
      pathItem.get("parameters"),
      operation.get("parameters"),
    ]) {
      list?.forEach((parameter) => {
        const resolved = resolve(parameter);
        const { in: location, name } = resolved.data as {
          in: string;
          name: string;
        };
        parameters.set(`${location}:${name}`, resolved);
      });
    }
    return parameters;
  }

  /** The type of one parameter: its schema (OpenAPI 3) or the parameter itself (Swagger 2). */
  public parameterType(script: Script, parameter: Requirement): ts.TypeNode {
    if (parameter.has("schema")) {
      return this.type(script, parameter.get("schema"));
    }
    if (parameter.has("content")) {
      return this.contentType(script, parameter.get("content")!);
    }
    return this.type(script, parameter);
  }

  /** An object type with one property per parameter, honoring `required`. */
  public parameterObject(
    script: Script,
    parameters: Iterable<Requirement>,
  ): ts.TypeNode {
    return typeLiteral(
      [...parameters].map((parameter) => {
        const { name, required } = parameter.data as {
          name: string;
          required?: boolean;
        };
        return typeProperty(
          name,
          this.parameterType(script, parameter),
          required !== true,
          parameter.data,
        );
      }),
    );
  }

  /**
   * The schema type of a content map, preferring JSON media types because the
   * client parses JSON by default.
   */
  public contentType(script: Script, content: Requirement): ts.TypeNode {
    const mediaTypes = content.map((_, mediaType) => mediaType);
    const json = mediaTypes.filter(isJsonMediaType);
    const selected = json.length > 0 ? json : mediaTypes;
    const types = selected.map((mediaType) => {
      const schema = resolve(content.get(mediaType)!).get("schema");
      return schema === undefined ? unknownType() : this.type(script, schema);
    });
    return union(types);
  }

  /** The request body type, or `undefined` when the operation has none. */
  public bodyType(
    script: Script,
    operation: Requirement,
    parameters: Map<string, Requirement>,
  ): ts.TypeNode | undefined {
    const requestBody = operation.get("requestBody");
    if (requestBody !== undefined) {
      const content = resolve(requestBody).get("content");
      return content === undefined
        ? unknownType()
        : this.contentType(script, content);
    }

    // Swagger 2.0 declares bodies as parameters.
    const all = [...parameters.values()];
    const body = all.find(
      (parameter) => (parameter.data as { in: string }).in === "body",
    );
    if (body !== undefined) return this.type(script, body.get("schema"));

    const form = all.filter(
      (parameter) => (parameter.data as { in: string }).in === "formData",
    );
    return form.length === 0 ? undefined : this.parameterObject(script, form);
  }

  /**
   * The union of response bodies whose status is (or is not) 2xx: `void` for
   * a response without content, and `unknown` when there are no such
   * responses.
   */
  public responseType(
    script: Script,
    operation: Requirement,
    success: boolean,
  ): ts.TypeNode {
    const types: ts.TypeNode[] = [];
    operation.get("responses")?.forEach((response, status) => {
      if (/^2(?:\d\d|XX)$/iu.test(status) !== success) return;
      const resolved = resolve(response);
      const content = resolved.get("content");
      if (content !== undefined && content.map((_, key) => key).length > 0) {
        types.push(this.contentType(script, content));
      } else if (resolved.has("schema")) {
        types.push(this.type(script, resolved.get("schema")));
      } else {
        types.push(ts.factory.createKeywordTypeNode(ts.SyntaxKind.VoidKeyword));
      }
    });
    return union(types);
  }
}
