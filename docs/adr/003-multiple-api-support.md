# ADR 003: Multiple API Support

## Status

Accepted

The configuration and runner model landed in [PR #1879](https://github.com/counterfact/api-simulator/pull/1879).
Shared groups for versioned specs followed in [PR #1938](https://github.com/counterfact/api-simulator/pull/1938).

## Context

The original simulator accepted one OpenAPI specification per process. A
client that calls several services or API versions needs to test them together.
Supporting several specs on one listener raises three separate questions: which
operations to serve, where their generated code goes, and which ones share
simulation state.

## Decision

Declare the specs in the `spec` list in `counterfact.yaml`, or pass a
`SpecConfig[]` to `counterfact()`. Preserve the existing single-spec invocation
and flat layout. For each configured spec, use the following fields:

- `source` selects the contract, with optional `overlays` applied in order.
- `group` selects the generated subdirectory and the context and scenario
  registries. Use distinct groups for independent APIs.
- `version` distinguishes specs within a group so several versions of the
  same API can share routes, context, and scenarios.
- `prefix` mounts a spec's paths beneath an explicit URL segment. Omitting it
  mounts the paths at the root, with no prefix derived from the group, version,
  or spec metadata.

Each spec has its own runner on the shared HTTP listener. Specs can share a
prefix. If more than one eligible spec declares the same operation, the first
match in declaration order wins.

## Rationale

A checked-in list makes a multi-API setup repeatable and keeps per-spec options
visible during review. Keeping the URL mount independent of the group lets two
specs serve paths at the same URL root while retaining separate generated files
and context state. Versions of a single API can deliberately share that state.
For a product whose independent groups need shared domain data, use the
optional [shared store](./002-first-class-store.md).

## Options Considered

- **Repeated `--spec` flags with inline prefixes.** A short command suits one
  or two specs, but an encoded `prefix+location` value is harder to read and
  commands grow as per-spec settings accumulate.
- **A typed `counterfact.config.ts` with `defineConfig`.** The draft favored an
  explicit, version-controlled list with editor completion. The implemented
  YAML list carries that explicit configuration without adding a config-module
  loader or a public `defineConfig` helper. Programmatic callers use
  `SpecConfig` for type checking.
- **Automatic workspace scanning.** A directory convention could eliminate
  basic configuration, but scanning and sidecar overrides would make the
  active contracts and routing less explicit.

The draft also considered inferring prefixes from OpenAPI metadata and sharing
one root context across every API. Those defaults would tie URLs to contract
metadata and couple unrelated state. The implemented fields and opt-in store
make both choices explicit.

## Lifecycle and Consequences

- Construction establishes the runners and group boundaries. Starting the
  simulator generates each group's files when generation is enabled and awaits
  each group's startup scenario once, in first declaration order, before
  opening the listener.
- With spec watching enabled, a contract edit regenerates its group. Versions
  in the same group regenerate together so their shared output stays coherent.
- REPL bindings expose each group's context, route builder, and scenarios.
  Simulator reset reconstructs the managed state and reruns each group's
  startup scenario while keeping the listener bound.

The [multi-API guide](../../packages/counterfact/docs/manual/multiple-apis.md)
and [versioning guide](../../packages/counterfact/docs/features/multiple-versions.md)
show how to configure these boundaries. The [configured portfolio journey](../../test-black-box/features/configured_portfolio.feature)
covers shared-prefix dispatch and declaration-order precedence.

## Advice

Choose group names for code and state ownership. Set prefixes to match the URLs
the client actually calls. Keep declarations in intentional order when several
specs provide the same operation.
