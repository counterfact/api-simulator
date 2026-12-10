import type ts from "typescript";

import {
  type Requirement,
  SchemaTypeCoder,
  type Script,
  literalType,
  typeReference,
  unionType,
} from "@counterfact/generator/typescript";
import { importSharedType } from "./simulator-type-imports.js";

/** Multipart file types must not change the same model's JSON representation. */
export class MultipartSchemaTypeCoder extends SchemaTypeCoder {
  protected override child(requirement: Requirement): SchemaTypeCoder {
    return new MultipartSchemaTypeCoder(requirement, this.version);
  }

  public override modulePath(): string {
    return super.modulePath().replace("types/", "types/multipart/");
  }

  protected override writeSchema(script: Script): ts.TypeNode {
    const rawType = this.requirement.get("type")?.data;
    const types = Array.isArray(rawType) ? rawType : [rawType];
    if (
      (types.includes("string") &&
        this.requirement.get("format")?.data === "binary") ||
      types.includes("file")
    ) {
      const file = typeReference(importSharedType(script, "MultipartFile"));
      const alternatives: ts.TypeNode[] = [file];
      if (
        types.includes("null") ||
        this.requirement.get("nullable")?.data === true
      )
        alternatives.push(literalType(null));
      return unionType(alternatives);
    }
    return super.writeSchema(script);
  }
}
