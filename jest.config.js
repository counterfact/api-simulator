import { fileURLToPath } from "node:url";

export default {
  collectCoverage: false,

  maxWorkers: 2,

  collectCoverageFrom: [
    "packages/client/src/**/*.{js,jsx,ts,tsx}",
    "packages/counterfact/src/**/*.{js,jsx,ts,tsx}",
    "packages/fluent-client-generator/src/**/*.{js,jsx,ts,tsx}",
    "packages/generator/src/**/*.{js,jsx,ts,tsx}",
    "packages/openapi/src/**/*.{js,jsx,ts,tsx}",
    "packages/runtime/src/**/*.{js,jsx,ts,tsx}",
    "packages/repl/src/**/*.{js,jsx,ts,tsx}",
    "packages/sta-client-generator/src/**/*.{js,jsx,ts,tsx}",
    "!**/node_modules/**",
    "!**/*.d.ts",
    // Native Node coverage enforces the module/application integration boundary.
    "!packages/runtime/src/server/module-loader.ts",
    "!packages/runtime/src/server/module-generation.ts",
    "!packages/counterfact/src/app.ts",
    "!packages/counterfact/src/api-runner.ts",
    "!packages/types/src/**",
    "!packages/counterfact/src/config.ts",
  ],

  coverageProvider: "v8",

  coverageThreshold: {
    [fileURLToPath(
      new URL(
        "./packages/runtime/src/server/context-registry.ts",
        import.meta.url,
      ),
    )]: { branches: 90 },
    global: {
      branches: 90,
      functions: 80,
      lines: 77,
      statements: 77,
    },
  },

  extensionsToTreatAsEsm: [".ts", ".mts"],

  moduleNameMapper: {
    "^@counterfact/generator$": "<rootDir>/packages/generator/src/index.ts",
    "^@counterfact/generator/typescript$":
      "<rootDir>/packages/generator/src/typescript.ts",
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },

  roots: [
    "<rootDir>/packages/client/test",
    "<rootDir>/packages/counterfact/test",
    "<rootDir>/packages/fluent-client-generator/test",
    "<rootDir>/packages/generator/test",
    "<rootDir>/packages/openapi/test",
    "<rootDir>/packages/runtime/test",
    "<rootDir>/packages/repl/test",
    "<rootDir>/packages/sta-client-generator/test",
  ],

  testEnvironment: "node",

  testTimeout: 10_000,

  transform: {
    "^.+\\.(t|j|mj)s?$": "@swc/jest",
  },
};
