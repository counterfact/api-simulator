import {
  isPathParameterStyle,
  type PathParameterStyle,
} from "@counterfact/generator/typescript";
import {
  isClassName,
  RESERVED_MODULE_NAMES,
  type ClientGroupingOptions,
} from "./client-operations.js";

export interface StaClientOptions {
  pathParameterStyle?: PathParameterStyle;
  apiClassName?: string;
  moduleClassSuffix?: string;
  moduleNameFirstTag?: boolean;
  moduleNameIndex?: number;
  unwrapResponseData?: boolean;
}

export interface ClientGenerationOptions extends ClientGroupingOptions {
  pathParameterStyle?: PathParameterStyle;
  apiClassName: string;
  unwrapResponseData?: boolean;
}

function isOptionsObject(options: unknown): options is Record<string, unknown> {
  return (
    options !== null && typeof options === "object" && !Array.isArray(options)
  );
}

export function resolveOptions(raw: unknown): ClientGenerationOptions {
  const options: unknown = raw ?? {};
  if (!isOptionsObject(options)) {
    throw new Error("The client options must be an object.");
  }

  const apiClassName = options["apiClassName"] ?? "Api";
  if (typeof apiClassName !== "string" || !isClassName(apiClassName)) {
    throw new Error(
      `The API class name ${JSON.stringify(apiClassName)} is not a valid TypeScript class name.`,
    );
  }
  if (RESERVED_MODULE_NAMES.has(apiClassName)) {
    throw new Error(
      `The API class name ${JSON.stringify(apiClassName)} is reserved by the generated client.`,
    );
  }

  const moduleClassSuffix = options["moduleClassSuffix"] ?? "";
  if (
    typeof moduleClassSuffix !== "string" ||
    !/^[\w$]*$/u.test(moduleClassSuffix)
  ) {
    throw new Error(
      "The client option moduleClassSuffix must contain only identifier characters.",
    );
  }

  const moduleNameIndex = options["moduleNameIndex"] ?? 0;
  if (
    typeof moduleNameIndex !== "number" ||
    !Number.isSafeInteger(moduleNameIndex) ||
    moduleNameIndex < 0
  ) {
    throw new Error(
      "The client option moduleNameIndex must be a non-negative integer.",
    );
  }

  const moduleNameFirstTag = options["moduleNameFirstTag"] ?? false;
  const unwrapResponseData = options["unwrapResponseData"] ?? false;
  if (
    typeof moduleNameFirstTag !== "boolean" ||
    typeof unwrapResponseData !== "boolean"
  ) {
    throw new Error(
      "The client options moduleNameFirstTag and unwrapResponseData must be booleans.",
    );
  }

  if (
    (options["typePrefix"] ?? "") !== "" ||
    (options["typeSuffix"] ?? "") !== ""
  ) {
    throw new Error(
      "The client options typePrefix and typeSuffix do not apply to a standalone client, whose types keep the schema names in the OpenAPI document.",
    );
  }

  const pathParameterStyle = options["pathParameterStyle"] ?? "braces";
  if (!isPathParameterStyle(pathParameterStyle))
    throw new Error(
      "Invalid path parameter style: expected braces or underscore.",
    );
  return {
    pathParameterStyle,
    apiClassName,
    moduleClassSuffix,
    moduleNameIndex,
    moduleNameFirstTag,
    unwrapResponseData,
  };
}
