---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "tests/**"
  - "**/vitest.config.*"
---

# Testing

- Never delete or weaken an assertion to get green. Drop a claim only when the
  user approves it, the issue or spec records it, or another test proves it; name
  that in the handoff.
- New test green before the fix → drop to the unit that owns the behaviour, and
  build a git fixture from `git init` plus `remote add`, since `git clone`
  already writes tracking config. Never bend the environment to force RED.
- Coverage: run `pnpm test:coverage` whole. With `--project` the report is empty
  (`Unknown% ( 0/0 )`) without a warning.
- `vitest run` hides the `console.log` of a passing test: add
  `--reporter=verbose` when the printed output is the point.
- `[test queue] Waiting for a test slot` means other runs use the memory: let the
  run wait and never start a second one. `The queue stayed full` in a blocked
  commit means no test failed: retry the commit.
