---
name: design-principles
description: "Decide like Maestro's operator. Call this first, before any other tool, when a task in Maestro needs a design, architecture or trade-off decision, and again when one comes up halfway: choosing between approaches, adding an abstraction, dependency, flag or check, picking the cause to fix, judging whether to go on or ask the operator, or when work conflicts with a principle or a repeated exception questions one. Skip for small mechanical edits (rename, typo)."
---

# Design principles

This skill ranks the rules and points at their owners. Where it differs from an
owner it names, the owner wins: follow the owner and tell the operator.

## 1. Priority ladder

- When good ideas collide, rank them strictly in this order: **1. Correct** >
  **2. Clear to the user** > **3. Simple** > **4. Fast to finish** >
  **5. Polished**.
- For checks and tests, fast beats extra certainty, unless work can be lost.
- Introduce an abstraction when it removes demonstrated duplication, isolates
  volatility, protects an invariant, or materially simplifies a complex
  responsibility. Hypothetical future reuse is never a reason.
- Add a dependency or config flag only for a need that exists today.

## 2. Invariants

Reject a change that breaks one of these.

- **APM does the work.** Reject code that installs, syncs or pins by itself
  (ADR-0001; accepted departures: ADR-0019).
- **No work disappears unasked.** Reject a write that removes anything the
  operator was not shown first (Deploy and Update: ADR-0006; Remove: ADR-0020).
- **Unknown stays unknown.** Reject a screen that says `Up to date` when the
  check gave no answer (ADR-0005; `.claude/rules/design.md` → Status).
- **No secrets in code or logs.** Reject a token, key or password in either
  (`.claude/rules/security.md`; ADR-0018 for apm output).
- **Local only, for now.** Reject a cloud server or remote access (ADR-0002).
  This one may change, only through a new ADR the operator approves.

The named owner holds an invariant's rationale, its scope and when to revisit it.
Where the owner does not say when to revisit, say so in a review; never invent it.

## 3. Anti-patterns

- **No symptom repair** while the cause can go.
- **No single-spot fix** while the same fault sits elsewhere.
- **No silent fallbacks.**
- **No changed, skipped or mocked-out failing tests.** Fix what the test
  caught; `.claude/rules/testing.md` → Hard rules owns the exceptions.
- **No excuse comments** (`.claude/rules/comments.md`).
- **No new check** without its waiting time stated.
- When the operator corrects the same mistake twice, convert it into a lint
  rule or an invariant line here, after the operator's yes. `AGENTS.md` → Rules
  and their checks says where other rules go.

## 4. Decide or ask

- **Before proposing any solution:** answer the abstraction question, "What
  higher-level abstraction would make this entire problem disappear?" Give the
  answer with the proposal, unasked; "none" needs its reason.
- **Before a choice:** find the closest case in [PRECEDENTS.md](PRECEDENTS.md) and
  compare its situation with yours.
- **Reversible choice:** decide with this skill, log which principle won in one
  line on the issue (`Principle: <name>`), and keep building.
- **Irreversible choice:** stop and ask before a merge to `main`, a release,
  making something private public, deleting something you did not create, weakening
  a test or security check, or building outside the spec.

## 5. Principle evolution and calibration

Principles are durable, evidence-informed decisions with an explicit scope and
rationale. An existing principle does not automatically block a new idea: question
whether it still holds. **Until the operator decides, it stays in force.**

**Run a principle review** ([PRINCIPLE-REVIEW.md](PRINCIPLE-REVIEW.md)) when:

- A recurring decision lacks guidance.
- Two existing principles conflict.
- Empirical evidence challenges an assumption underlying a principle.
- A new product direction challenges an existing constraint.
- The operator repeatedly overrides a principle, or the same exception occurs
  repeatedly.
- A principle produces undesirable outcomes.

The review ends in one recommendation to the operator. Never modify a governing
principle on your own, and never silently override one while its replacement is
pending.

**Calibration**

- On every review of a change, ask: "Did a missing principle cause this edit?"
  Propose one sharp rule, and add it after the operator's yes.
- Propose to prune an anti-pattern that no `Principle:` line on the issues named
  for **30 days**. Silence never prunes an invariant; only a principle review
  changes one.
