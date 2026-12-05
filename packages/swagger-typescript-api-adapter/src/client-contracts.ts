import ts from "typescript";

import {
  printNode,
  typeLiteral,
  typeProperty,
  unionType,
  unknownType,
  type CanonicalSchemas,
  type Requirement,
  type TypeScriptModule,
} from "@counterfact/generator/experimental";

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

/** Renders operation types against the prepared canonical schema set. */
export class DataContracts {
  public constructor(private readonly schemas: CanonicalSchemas) {}

  public type(
    script: TypeScriptModule,
    schema: Requirement | undefined,
  ): ts.TypeNode {
    return schema === undefined
      ? unknownType()
      : this.schemas.type(schema, ({ name, path }) =>
          script.importExternalType(
            name,
            `../types/${path.replace(/\.ts$/u, ".js")}`,
          ),
        );
  }

  /** The type of one parameter: its schema (OpenAPI 3) or the parameter itself (Swagger 2). */
  public parameterType(
    script: TypeScriptModule,
    parameter: Requirement,
  ): ts.TypeNode {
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
    script: TypeScriptModule,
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
  public contentType(
    script: TypeScriptModule,
    content: Requirement,
  ): ts.TypeNode {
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
    script: TypeScriptModule,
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
    script: TypeScriptModule,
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
