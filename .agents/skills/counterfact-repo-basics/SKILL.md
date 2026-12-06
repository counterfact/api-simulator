---
name: counterfact-repo-basics
description: >
  Provide Counterfact repository orientation, high-level architecture, and the
  canonical command reference for install/build/test/lint workflows.
applyTo:
  - "**/*"
---

# Counterfact Repository Basics Skill

## When to use this skill

Use this skill when you need quick repository orientation, command references, or issue-proposal workflow rules.

## What Counterfact is

Counterfact provides three independent OpenAPI applications. Use
`@counterfact/api-simulator` to generate and run a mock API with hot reload and
the REPL, `@counterfact/fluent-client-generator` for a fluent Fetch client, or
`@counterfact/sta-client-generator` for a self-contained class-based SDK. Schema
generation alone uses `counterfact-schemas` from `@counterfact/generator`.

From the checkout, build with `yarn build` and run the simulator with:

```sh
node packages/counterfact/bin/counterfact.js test-fixtures/openapi/petstore.yaml api
```

## Repository structure

```text
packages/
  counterfact/                # @counterfact/api-simulator and counterfact CLI
    src/
      app.ts                  # Main entry point; generation + server + REPL orchestration
      cli/                    # Options, startup, telemetry, first-run selection
      migrate/                # Helpers for migrating generated route files
      util/                   # Shared utilities
    bin/counterfact.js        # CLI entry point
    test/                     # Jest unit tests
    docs/                     # Canonical user documentation
  fluent-client-generator/    # Fluent generator application and CLI
  sta-client-generator/       # Class-based SDK generator application and CLI
  runtime/                    # Koa server, dispatch, registries, hot reload
  generator/                  # Canonical schemas, TS assembly, counterfact-schemas
  openapi/                    # Specification loading, source classification, overlays
  client/                     # Typed request builder and route catalog
  repl/                       # Interactive terminal and completion
  types/src/                  # Shared types copied into generated projects
test-fixtures/openapi/        # Shared OpenAPI fixtures
test-black-box/               # Gherkin journeys with Python harness and step glue
examples/                     # Checked consumer examples
site/                         # Documentation website
```

Each workspace keeps its implementation in `src/`, pure unit tests in `test/`,
and native module/application integration tests in `test-native/`. Root
`jest.config.js` selects the pure unit-test roots; `package.json` is the authority
for the combined and focused commands.

## Essential commands

| Task                            | Command                       |
| ------------------------------- | ----------------------------- |
| Install dependencies            | `yarn install --immutable`    |
| Build                           | `yarn build`                  |
| Type-check                      | `yarn typecheck`              |
| Native integration + unit tests | `yarn test`                   |
| Native integration tests        | `yarn test:native`            |
| Tests with coverage             | `yarn test:coverage`          |
| Product black-box tests         | `yarn test:black-box`         |
| Installed package smoke test    | `yarn test:package-closures`  |
| TypeScript type tests           | `yarn build && yarn test:tsd` |
| Lint (check)                    | `yarn lint`                   |
| Lint (auto-fix)                 | `yarn lint:fix`               |
| Run against Petstore            | `yarn go:petstore`            |

## Development container

The repository's `.devcontainer` supplies the reproducible Linux development
environment used for contributor validation: Node 24, Corepack/Yarn 4, and
Python dependencies for black-box tests. Use the non-root `node` user and keep
the container limited to the intended repository mount; do not expose Docker,
host credentials, SSH agents, or production secrets.

Run `bash .devcontainer/verify.sh` inside the container for the Linux
CI-equivalent suite. Codex Desktop's native workspace sandbox remains separate
from the development container: use the devcontainer for reproducible
dependencies and tests, and use a dedicated Git worktree/branch for each task.

## New issue proposals

Never create GitHub issues directly. Propose them as Markdown files under `.github/issue-proposals/` and follow `.github/instructions/issue-proposals.instructions.md`.
