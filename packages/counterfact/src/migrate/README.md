# `src/migrate/` — Migration Utilities

This directory contains one-time migration scripts that update the on-disk file structure when Counterfact changes how it organises generated files.

The simulator CLI runs these compatibility checks during startup. Layout
migration checks for a legacy `paths/` directory in the output root. Route
type-name migration checks the configured API groups for legacy TypeScript
imports. Run the simulator CLI to migrate a project you normally start with
`counterfact()`. Standalone schema generation takes a separate CLI path.

## Files

| File                    | Description                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `paths-to-routes.ts`    | Copies files from `paths/` to `routes/` and rewrites `path-types` references to `types/paths`                           |
| `update-route-types.ts` | Changes legacy type imports in handlers to stable names such as `HTTP_GET`                                             |

## When to Use

Let the CLI select these migrations during startup. These modules have no
standalone command-line interface.

For contributor verification, use the migration tests in
[`test/migrate/`](../../test/migrate/). The functions are
`pathsToRoutes(basePath)` and
`updateRouteTypes(basePath, openApiPath, overlays?)`. The latter skips spec-free
(`_`) projects and context files. It renames bindings imported from generated
path-type modules while preserving unrelated imports and local declarations;
type-definition generation belongs to the generator.
