/** Building blocks for generating TypeScript from an OpenAPI document. */
import { RESERVED_WORDS } from "./reserved-words.js";

export {
  exportedConst,
  formatStatements,
  functionType,
  importDeclaration,
  literalType,
  neverType,
  objectExpression,
  parameter,
  printNode,
  printStatements,
  stringType,
  typeAlias,
  typeLiteral,
  typeProperty,
  typeReference,
  unionType,
  unknownType,
  valueExpression,
  withComment,
  withJsDoc,
} from "./ast.js";
export {
  prepareCanonicalSchemas,
  registerCanonicalSchemas,
  type CanonicalSchemas,
} from "./canonical-schemas.js";
export { adoptSpellings } from "./adopt-spellings.js";
export { CaseLayout } from "./case-layout.js";
export { Coder } from "./coder.js";
export { componentReferences, namedSchemaCoders } from "./component-coders.js";
export { buildJsDoc } from "./jsdoc.js";
export { resolveDestinationPath } from "./output-path.js";
export { operationParameters, pathOperations } from "./path-operations.js";
export { Requirement, type RequirementData } from "./requirement.js";
/** Recognizes reserved identifiers that cannot name a generated declaration. */
export function isReservedWord(name: string): boolean {
  return RESERVED_WORDS.has(name);
}
export { Specification } from "./specification.js";
export {
  createTypeScriptModule,
  type TypeScriptModule,
} from "./typescript-module.js";
export { writeGeneratedFiles } from "./write-generated-files.js";
export { sanitizeIdentifier } from "./sanitize-identifier.js";
export { SchemaTypeCoder } from "./schema-type-coder.js";
export { Script } from "./script.js";
export {
  isPathParameterStyle,
  type PathParameterStyle,
} from "@counterfact/openapi";
export { repositoryFilePath, ScriptRegistry } from "./script-registry.js";
export { TypeCoder } from "./type-coder.js";
