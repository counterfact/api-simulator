/** Generation-time building blocks for external plugins. This API is experimental. */
import { RESERVED_WORDS } from "./reserved-words.js";
import type { Specification } from "./specification.js";

export interface GenerationInput {
  readonly specification: Specification;
  readonly destination: string;
  readonly version: string;
}

export type GenerationPlugin = (
  inputs: readonly GenerationInput[],
  options?: unknown,
) => Promise<number>;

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
