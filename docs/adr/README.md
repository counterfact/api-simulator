# Architecture Decision Records

This directory contains Architecture Decision Records (ADRs) for Counterfact, using Andrew Harmel-Law's "Architecture Advice" template from _Facilitating Software Architecture_.

## What is an ADR?

An ADR captures the context, options considered, decision taken, and expected consequences for a significant architectural choice. ADRs are living documents reviewed and discussed in pull requests before a decision is finalised.

## Template Sections

Each ADR uses these sections:

| Section | Purpose |
|---------|---------|
| **Title** | Short, descriptive name for the decision |
| **Status** | The decision's current stage, as defined below |
| **Context** | The problem or forces that prompted this decision |
| **Decision** | The choice that was made |
| **Options** | Alternatives that were considered (with brief pros/cons) |
| **Consequences** | Outcomes, trade-offs, and follow-up work resulting from the decision |
| **Advice** | Guidance for anyone implementing or working within this decision |

## File Naming

New ADR files are named `xxx-short-title.md` (with a literal `xxx` prefix) when first drafted. When the PR is merged to `main`, a CI automation replaces `xxx` with the next sequential three-digit number (e.g. `001`, `002`).

## Decision Lifecycle

- **Draft** records a problem or options while the decision is open.
- **Proposed** records a preferred option for review.
- **Accepted** records the adopted decision. Link to the implementation and its
  verification when available. An accepted decision can precede implementation.
- **Superseded by [NNN]** preserves a replaced decision and links to its
  replacement. The new ADR should link back and explain what changed.

Numbering gives a record a stable identifier at any stage. When an older draft
or proposal already has an implementation, record the choice that actually
shipped and cite the evidence before changing its status to Accepted.

## Workflow

1. **Identify** a significant architectural problem or decision point.
2. **Draft** an ADR as `docs/adr/xxx-short-title.md` on a new branch.
3. **Discuss** the ADR in a pull request — update the document as the conversation evolves.
4. **Decide** when the choice is ready for adoption. Update the status to
   `Accepted` and record the selected option and its rationale.
5. **Merge** the PR. CI automatically opens a separate pull request that renames `xxx-*.md` to the next sequential ADR number and sets it to auto-merge.
6. **Plan implementation** if work remains. Link the ADR from the implementation PR and add the implementation reference to the ADR when it lands.
