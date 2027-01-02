# Coding standards

- The files in `.claude/rules/` bind the code their `paths:` name. Read the one
  that fits when its text is not in your context.
- Before you mirror a derivation, type or resolver, give the invariant one owner:
  a shared type, a deep module or a named seam.

## Checks

`pnpm lint`, `pnpm typecheck`, the tests and CI hold the mechanical rules. When a
check goes red, fix the cause. Adding, changing or removing a check, or
reviewing such a change → read `docs/agents/checks.md`, which lists each rule
with what enforces it.
