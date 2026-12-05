/** Building blocks for generating TypeScript from an OpenAPI document. */
import { RESERVED_WORDS } from "./reserved-words.js";

export {
  formatStatements,
  literalType,
  parameter,
  printNode,
  typeLiteral,
  typeProperty,
  typeReference,
  unionType,
  unknownType,
  withComment,
} from "./ast.js";
export {
  prepareCanonicalSchemas,
  type CanonicalSchemas,
} from "./canonical-schemas.js";
export { operationParameters, pathOperations } from "./path-operations.js";
export { Requirement } from "./requirement.js";
export function isReservedWord(name: string): boolean {
  return RESERVED_WORDS.has(name);
}
export { Specification } from "./specification.js";
export {
  createTypeScriptModule,
  type TypeScriptModule,
} from "./typescript-module.js";
export { writeGeneratedFiles } from "./write-generated-files.js";
