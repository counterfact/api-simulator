import {
  type Coder,
  type Script,
  typeAlias,
  typeLiteral,
  typeProperty,
  unknownType,
} from "@counterfact/generator/typescript";
import ts from "typescript";

type VersionBuilder = (
  versions: ReadonlyMap<string, ts.TypeNode>,
) => ts.Statement[];
type VersionTypes = Map<string, Promise<ts.Expression | ts.TypeNode>>;

interface Operations {
  primaryPaths: Map<string, string>;
  variants: Map<string, VersionTypes>;
  builders: Map<string, VersionBuilder>;
}

const operationsByScript = new WeakMap<Script, Operations>();

function operationsFor(script: Script): Operations {
  const existing = operationsByScript.get(script);
  if (existing) return existing;
  const operations: Operations = {
    primaryPaths: new Map(),
    variants: new Map(),
    builders: new Map(),
  };
  operationsByScript.set(script, operations);
  return operations;
}

function operationKey(
  operations: Operations,
  name: string,
  logicalPath: string,
): string {
  const first = operations.primaryPaths.get(name);
  if (first === undefined) {
    operations.primaryPaths.set(name, logicalPath);
    return name;
  }
  return first === logicalPath ? name : `${name}:${logicalPath}`;
}

export function declareOperationVersion(
  script: Script,
  coder: Coder,
  name: string,
  logicalPath: string,
): void {
  const operations = operationsFor(script);
  const key = operationKey(operations, name, logicalPath);
  const versions = operations.variants.get(key) ?? new Map();
  operations.variants.set(key, versions);
  if (versions.has(coder.version)) return;

  const type = coder
    .delegate()
    .then((available) => available.write(script))
    .catch(() => unknownType());
  versions.set(coder.version, type);
}

export function setOperationVersionBuilder(
  script: Script,
  name: string,
  logicalPath: string,
  builder: VersionBuilder,
): void {
  const operations = operationsFor(script);
  operations.builders.set(operationKey(operations, name, logicalPath), builder);
}

/** Variant coders can discover more modules when creating per-version imports. */
export async function resolveOperationVersions(
  scripts: Iterable<Script>,
): Promise<void> {
  const pending = Array.from(scripts).flatMap((script) =>
    Array.from(operationsByScript.get(script)?.variants.values() ?? []).flatMap(
      (versions) => [...versions.values()],
    ),
  );
  await Promise.all(pending);
}

export async function operationVersionStatements(
  script: Script,
): Promise<ts.Statement[]> {
  const operations = operationsByScript.get(script);
  if (!operations) return [];

  const statements: ts.Statement[] = [];
  const unbuilt: ts.PropertySignature[] = [];
  for (const [name, versions] of operations.variants) {
    const types = new Map<string, ts.TypeNode>();
    for (const [version, pending] of versions) {
      const type = await pending;
      if (!ts.isTypeNode(type))
        throw new Error(`Expected a type for ${name} version ${version}`);
      types.set(version, type);
    }
    const builder = operations.builders.get(name);
    if (builder) statements.push(...builder(types));
    else
      unbuilt.push(
        typeProperty(
          name,
          typeLiteral(
            [...types].map(([version, type]) => typeProperty(version, type)),
          ),
        ),
      );
  }
  if (unbuilt.length > 0)
    statements.push(typeAlias("Versions", typeLiteral(unbuilt)));
  return statements;
}
