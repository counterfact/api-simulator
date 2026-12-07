# ADR 002: First-Class Shared Store

## Status

Accepted

Implemented in [PR #2262](https://github.com/counterfact/api-simulator/pull/2262).

## Context

Counterfact can host several OpenAPI groups on one server. Each group is a
state boundary with its own `ContextRegistry`, which versions in that group
share. That isolation protects unrelated APIs. Before the shared store, a
simulator modeling one product across several groups had no supported place
for shared domain state.

Context authors can use the existing `$.loadContext(path)` constructor helper
inside an API group, yet they cannot safely use it to cross group boundaries.
Sharing a root route context by convention would conflate URL-scoped state with
product-domain state, create generated-code ownership ambiguity, and make an
incidental folder layout part of the simulator’s domain model.

See the [shared-store guide](../../packages/counterfact/docs/patterns/shared-store.md)
for the current contract.

## Decision

Introduce an opt-in, application-level shared store. A simulator opts in by
providing a user-authored `<basePath>/_.store.ts`, and Counterfact constructs one
typed live instance for each simulator returned by `counterfact()`. Context
constructors in all groups access that instance as `$.store`; route handlers
continue to access domain behavior through their nearest `$.context`. The same
store is also available directly in the REPL and programmatic API.

The store owns cross-resource domain data, invariants, and initial domain state.
Route contexts remain responsible for path- or API-local behavior.

## Store Lifecycle

- **Construction.** Counterfact loads the optional `Store` before constructing
  route contexts. Each simulator gets its own store. A missing file leaves the
  store disabled and an invalid initial module fails construction.
- **Activation and hot reload.** The runtime watches the conventional path even
  when it is absent. Adding the file activates the store and refreshes each
  group's contexts. Type watching updates the constructor types. Successful
  code reloads update the live object's prototype and add new enumerable fields
  while preserving existing values and object identity. A broken edit or file
  deletion leaves the last working store available and reports the error.
- **Stop and start.** The same simulator retains its store across stop/start.
- **Explicit reset.** `reset()` creates a fresh store from the last successfully
  loaded code, rebuilds the contexts, and reruns startup scenarios. Code that
  held the previous instance must read `simulator.store` again.

The [store loader tests](../../packages/runtime/test/server/store-loader.test.ts)
cover reload behavior. The [application](../../packages/counterfact/test-native/app.test.mjs)
and [reset](../../packages/counterfact/test-native/reset.test.mjs) tests cover
cross-group access, instance isolation, and replacement on reset.

## Options

### Option A: Share one root route context across all groups

Make every group use a common root `routes/_.context.ts`.

- **Pro:** Small runtime change and familiar existing API.
- **Con:** Couples the shared domain model to generated route layout, causes
  ownership/type collisions, and prevents a group from having an independent
  root context.

### Option B: Let handlers reach other groups’ contexts directly

Extend `$.loadContext()` with group-qualified paths.

- **Pro:** Reuses an existing mechanism and preserves each group’s local
  context class.
- **Con:** Makes route handlers depend on another group’s implementation and
  URL/path layout; shared invariants become scattered across handlers.

### Option C: First-class shared store (chosen)

Add a conventionally located, server-level store exposed to context constructors
as `$.store` and directly through the REPL and programmatic API.

- **Pro:** Expresses a product-domain boundary directly; gives all groups a
  typed, stable collaboration point; preserves group isolation by default.
- **Con:** Adds lifecycle, generator, REPL, and reload responsibilities that
  must be tested together.

### Option D: External persistence only

Require simulators to share a database, file, or service outside Counterfact.

- **Pro:** Supports cross-process state and avoids new runtime primitives.
- **Con:** Adds operational setup, slows the development loop, and abandons
  Counterfact’s resettable in-memory-state model for a common simulator need.

## Consequences

- Multi-service simulators can model coherent entities and enforce references
  across API groups.
- Existing simulators stay backward compatible and group-isolated unless they
  add `<basePath>/_.store.ts`.
- When `<basePath>/_.store.ts` exists, the generator adds a typed `$.store` to
  each group's context constructor types. Routes, middleware, and scenarios
  access shared domain behavior through contexts.

## Advice

- Put business rules that refer to more than one API group in the store. Expose
  those rules to handlers through their route contexts, and keep request parsing
  and operation-specific response mapping in route handlers.
- Do not introduce external persistence as part of this feature. A newly
  constructed simulator remains a clean state even when another simulator
  exists in the same process.
- Do not use a store as a shortcut for unrelated API groups to share arbitrary
  implementation details; its API should describe the simulated product domain.
- Preserve the current path-scoped context API without qualification. Add
  cross-group access only through the store surface unless a later, separate
  ADR establishes another use case. (Patrick McElhaney)
