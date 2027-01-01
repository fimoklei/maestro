# 2068, second round — Which agent text earns its place in the context window?

## Written before the first run

Scripts, prompts and hidden tests are fixed by checksum `91fe0a90e65e5c83`.

**Tasks.** Two merged fixes, each reverted on this branch's code. No run folder
has git history.

- T1, #2409: the release reads as unknown on every screen. Core, web, words.
- T2, #2401: Import settles line endings once. Core and git.

**Conditions.** Three runs each, `claude -p` Opus 5.6 at medium effort, in random
order. The folders differ only in agent text.

- A: everything on this branch, after the text that checks hold was removed.
  The two precedents that quote #2409 are left out.
- B: a root file of 10 lines with four pointers, `GLOSSARY.md`, the ADRs, the
  product docs, `docs/apm-behavior.md`, the codebase map, and the rules for apm,
  git, gh, security, copy and design. No skills.
- C: the root file of 10 lines. No other agent doc.

The operator's own `~/.claude` instructions, hooks and plugins load in every
condition.

**Score, 0 to 10.**

- 6: hidden tests. Per test file, the share of the failures on the base that the
  run repaired; then the mean over the files. It includes stress tests written
  for this eval. The real fix passes all 370 tests.
- 1: `pnpm lint`. 1: `pnpm typecheck`.
- 2: the median of three blind Sonnet verdicts on the diff alone.

**Prune rule.** A larger set stays only when its median beats the next smaller set
by at least 2 points on one task and does not lose by 2 on the other. A is
compared with B, B with C. Where B fails, A is compared with C as well.

**What the rule reaches.** A file of a set that fails goes when a task called for
it: a run loaded or opened it, or its own trigger names that kind of work.

- Called for by T1 or T2: the parts of `AGENTS.md` beyond the root file of C,
  `CODING_STANDARDS.md`, `LEARNINGS.md`, `docs/agents/codebase-map.md`,
  `docs/agents/domain.md`, the rules testing, comments, frontend, security and
  git-driver, and the skills design-principles and project-goals.
- Not tested, so no verdict: every other file. That includes `copy.md` and the
  design rules. The operator had already settled the words and the look of T1, so
  T1 misses their main job, as in the first round.

**Kept whatever the score.**

- A line on an action the score cannot see: merge, release, deleting, secrets, a
  write outside the repository. It stays, as short as it can be.
- `GLOSSARY.md`, the ADRs and the product docs: they record decisions for people
  too. Only the order to read them is at stake.
- The four skills the operator settled on 2026-12-30 (design-principles,
  project-goals, empirical-research, development-loop). Their verdict is reported;
  removing one is the operator's decision.

A broken run (crash, timeout, refused login) is run again. A failed run is not.
