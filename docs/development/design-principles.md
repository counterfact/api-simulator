# Design Principles

These are the guiding principles behind Counterfact's design. When making architectural decisions or evaluating trade-offs, consult this list.

## Status

Active. Each principle below guides current design and review. Use the linked
product documentation for the behavior a particular mode or configuration
supports. If an architectural decision changes a principle's scope or replaces
it, update the principle and link to the [decision record](../adr/README.md).

## Principle of Least Surprise

The system should behave in ways that developers intuitively expect. Naming, behavior, and interfaces should be consistent with common conventions in the Node.js and TypeScript ecosystems. When something unexpected happens, provide a clear, actionable error message.

## Easy Things Should Be Easy, Hard Things Should Be Possible

> "Easy things should be easy, hard things should be possible." — Larry Wall

Running `npx counterfact openapi.yaml` should get a developer to a working mock server with zero configuration. Advanced use cases — custom middleware, fine-grained proxy control, MSW integration — must also be supported, even if they require more effort.

## Speed Is Important

Startup time matters. Hot-reload latency matters. Response time matters. Every interaction in a developer's inner loop compounds; slow tools erode productivity. Prefer solutions that keep the feedback loop fast.

## Simulate Deliberately, Not Faithfully

Counterfact should make client workflows predictable, not reproduce a real
backend. Prefer deterministic handlers for the workflow being simulated. Contexts, stores, scenarios,
and the REPL make selected cross-request behavior possible, but the authored
state model should remain smaller and simpler than production. Prefer explicit,
client-visible states over databases, background work, and internal service
architecture.

**Rationale.** A small, deterministic model makes a client result easier to
reproduce and explain. A test for an expired payment, for example, can set that
state explicitly and exercise the same client path on every run. Recreating the
backend's scheduling and storage would add failure modes to diagnose without
helping verify the client's response to expiry.

## Make Restarting the Server Unnecessary

With the relevant watchers enabled, route and context edits should take effect
on the running server, and specification edits should regenerate the affected
types. Preserve live state where the [reload contract](../../packages/counterfact/docs/features/hot-reload.md)
allows it. An explicit [reset](../../packages/counterfact/docs/api/simulator.md#reset-and-state-identity)
reconstructs state when the user wants a clean baseline.

**Rationale.** Developers often edit a handler after reaching a particular step
in a client workflow. Applying the edit with the same listener and live state
lets them retry that step without reconnecting the client or recreating the
conditions that exposed the problem.

## Degrade Gracefully Without Breaking

Keep a running simulator useful when a failure can be isolated. A broken route
edit should leave unrelated routes and contexts usable while Counterfact
reports the error. At startup, an explicitly selected spec that cannot load
should fail with an actionable diagnostic. The simulator also supports an
explicit [mode without a spec](../../packages/counterfact/docs/features/without-openapi.md).

**Rationale.** File edits often pass through invalid intermediate states. Keeping
working routes available lets developers repair a local error while continuing
to use the rest of the simulator. An invalid startup contract has wider impact
because the simulator cannot serve the API the caller selected.

## Type Safety as a Feature, Not a Burden

Route handlers are typed directly from the OpenAPI specification. This means TypeScript catches contract violations at edit time rather than at runtime. Keep generated types accurate and ergonomic so developers benefit from type checking without fighting it.

## Separation of Concerns

The code generator, server, REPL, transpiler, and proxy are independent components that cooperate through well-defined interfaces. Each component can be understood, tested, and replaced in isolation. Avoid tight coupling between subsystems.

## The OpenAPI Spec Is the Source of Truth

In a spec-driven simulation, derive generated types and route scaffolding from
the OpenAPI spec after any configured overlays. Change the contract in the spec
or an overlay and regenerate it. Put business behavior in authored routes and
contexts. [Regeneration](../../packages/counterfact/docs/features/generated-code.md)
replaces generated types and preserves edits to existing route files unless the
user enables pruning and removes the corresponding paths from the contract.

**Rationale.** A single effective contract keeps each operation's generated
types and scaffold in agreement as the API changes. Keeping behavior in files
the developer owns allows a team to adopt a contract revision without rewriting
the workflows it already simulates.
