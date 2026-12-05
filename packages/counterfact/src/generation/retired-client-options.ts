const retiredGenerationKeys = new Set([
  "httpClient",
  "http-client",
  "moduleNameFirstTag",
  "module-name-first-tag",
  "moduleNameIndex",
  "module-name-index",
]);

/** Identify a retired client option in the simulator's generation settings. */
export function retiredGenerationKey(generate: unknown): string | undefined {
  if (typeof generate !== "object" || generate === null) return undefined;
  const key = Object.keys(generate).find((entry) =>
    retiredGenerationKeys.has(entry),
  );
  return key === undefined ? undefined : `generate.${key}`;
}

export function retiredGenerationMessage(option: string): string {
  const replacement =
    option === "--generate-client" || option === "generateClient"
      ? "Generate Fetch clients separately with npx @counterfact/fluent-client-generator openapi.yaml ./client."
      : "Generate class-based SDKs separately with npx @counterfact/sta-client-generator openapi.yaml ./sdk.";
  return `${option} is no longer supported by counterfact. ${replacement} See counterfact.dev/features/generated-client/ for migration details.`;
}
