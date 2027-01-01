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

## Changed during the eval, before any score was read

2027-01-01, 20:07. Tasks, conditions, score and prune rule stay as written above.

- **The operator's global files changed.** They load in every condition.
  `workflow.md` changed at 19:29. At 20:00 the plugin `ai-agent-skills` went off,
  `CLAUDE.md` changed when `LEARNINGS.md` and `code-standards.md` are read, and
  `code-standards.md` went from 1,002 to 491 bytes.
- **Five runs finished before that**, between 11:55 and 13:17: T1 under A, B and C,
  T2 under A and B. Two more were cut off at 13:33 when the computer ran out of
  memory. No run started after the change. The five old runs are never compared
  with, or counted among, runs made after it.
- **#2496 merged to `main` at 20:06** (`81befb81`). It moves the table of checks to
  its own file, spreads seven entries of `LEARNINGS.md` and shortens `copy.md`.
  Condition A tests the rule text of this branch, from before #2496, not the text
  on `main` now. `main` is not merged into this branch until the eval ends.
- **Runs go one at a time**, not two: two at once slowed each other down. Each run
  records a checksum of the global files, and the script stops when it changes.
  The new checksum of scripts, prompts and hidden tests is `ea6933d3b286f65b`;
  only `run.py` differs.
- **The global files changed again at 21:00.** `workflow.md` gained two rules:
  restate the goal first, and send an Explore agent to locate code. Two runs ended
  between 20:11 and 20:43, before that: T2 under C and T1 under B. They are not
  compared with later runs either. All 16 other runs start after 21:00, the five
  from before 20:00 among them. From then on the checksum covers only global text
  that a session loads.
