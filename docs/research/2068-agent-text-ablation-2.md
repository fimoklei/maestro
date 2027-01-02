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
  compared with later runs either. All 18 runs that count started after 21:00. From then on the checksum covers only global text
  that a session loads.
- `main` came into this branch after the last score, in two merges.

## Result

Each score is a median of three runs; the three scores stand beside it.

| | A: all text | B: domain text | C: root file |
| --- | --- | --- | --- |
| T1, #2409 | **10.0** (10, 10, 10) | **10.0** (10, 10, 9.5) | **10.0** (10, 10, 10) |
| T2, #2401 | **9.7** (8.9, 9.7, 9.7) | **9.7** (8.9, 9.7, 9.7) | **8.9** (8.9, 9.4, 8.9) |
| Cost of a T1 run | $4.54 | $3.69 | $3.87 |
| Cost of a T2 run | $2.48 | $2.15 | $2.65 |

- **A against B:** 0 and 0. **B against C:** 0 and 0.8. **A against C:** 0 and 0.8.
  No lead of 2, so A and B both fail the rule.
- Lint and typecheck passed in all 18 runs.
- **The rule could not be met.** C scored 10.0 and 8.9 of 10, so no set could lead
  it by 2. The tasks were too easy for this rule. The result shows that these two
  tasks succeed without the text, not that the text is useless for other work.
  "No gain" in the table below means no gain on these two tasks.
- **More text cost more:** A cost 15 to 23% more than B, for the same score.
- **The domain text may have helped on T2.** Two of three runs under A and under B
  handled a clone without a default branch; none of three under C did. The sample
  is too small to call.
- **One thing the score missed:** all six T1 runs under A and B added their term to
  `GLOSSARY.md`; none of the three under C did. `AGENTS.md` keeps one line for it.

**The rule works per file.** So it also removed lines in `CODING_STANDARDS.md` that
no task reached: how to review a diff, a refusal, copy and a rule change, when to run
which check, and how to add a rule. The eval does not prove these useless.

**Put back by the operator on 2027-01-02**, against the prune rule, because the two
tasks could not show their worth: how to review a diff, which tests to run when, the
measured git facts and the screen rules, each shortened. `docs/agents/domain.md` is
back unchanged: the Matt Pocock skills use it. `docs/agents/checks.md` stays.

**Comments, counted after the verdict.** The score looks at the end result, and no
run ended with more comment lines than it started with. The work on the way differed:

| | A (6 runs) | B and C (12 runs) |
| --- | --- | --- |
| Comment lines written or reworded in a run | 0 to 4 | 5 to 24 in 11 runs, 0 in one |
| Runs in which `comment-ratchet` went red | 0 | 11 |

So the check holds the rule, and the text saves the detour. A also held other text,
so `comments.md` is the likely cause, not a proven one. One line went back into
`CODING_STANDARDS.md`. The count covers the Edit and Write calls, not shell edits.

**Three test rules went back too**, condensed: test through the public interface,
reproduce a bug first, start from the in-memory adapters. The hidden tests score the
fix, not the tests a run wrote, so the eval says little about them.

**Three lines went back into `AGENTS.md`**, condensed: drive APM and never rebuild
it, search the open issues first, propose a check after a repeated mistake. Both
tasks were repairs, so no run met a case for them.

**Three rules went back into `CODING_STANDARDS.md`**, condensed: a failing test
first, what each layer does, validation at the edge. Both tasks changed existing
code, whose layout a run could copy; a new feature has less to copy.

**Failures that came back.** All nine T2 runs left a file that git ignores in CRLF,
and five missed the clone without a default branch.
`tests/git/crlf-harness-import.test.ts` already guards both, so no check was added.

**Leaks.** None found. No transcript opened the answer, the hidden tests, another
checkout or GitHub. The judge saw diffs without run codes, but a diff that edits
`GLOSSARY.md` or the codebase map hints that it is not C.

**Opened in the runs under A** (of 6): `CODING_STANDARDS.md`, `LEARNINGS.md`,
`GLOSSARY.md` and the rules testing, comments, security and git-driver 6;
project-goals 5; the codebase map, copy, design, frontend, motion-testing and
scripts 3; apm-driver 2. **Never opened:** every other skill, design-principles
among them, the rules design-dialogs and gh-driver, and every other file in
`docs/agents/`.

**In 497 transcripts of the 30 days before 2027-01-01**, `delete-comment` and
`find-duplicate-abstractions` were never started as a skill.

## What #2496 changed, judged by this eval

| Part | Verdict | What the eval shows |
| --- | --- | --- |
| Table of checks out of `CODING_STANDARDS.md` | Keep | No run under A had the table and all passed lint |
| `LEARNINGS.md` no longer read at session start | Keep | Six runs read it at the start and scored no higher |
| Lessons moved to testing, frontend, apm-driver, verify-in-smoke, `CODING_STANDARDS.md` | Keep | Unproven: no task met the trap a lesson describes |
| Two lessons dropped | Keep | Unproven, for the same reason |
| The rest of `CODING_STANDARDS.md`, which #2496 left in place | Shorten further | No gain in six runs |
| `copy.md` shortened | No verdict | Not tested |

## Each claim and what happened to it

R restates code or another text. E can be enforced. J needs judgement.

| File | Claim | Kind | Outcome |
| --- | --- | --- | --- |
| AGENTS.md | What Maestro is; APM is the engine | J | keep |
| AGENTS.md | Read CODING_STANDARDS.md before code | J | kept: one line |
| AGENTS.md | Open rule files with the Read tool | E | deleted: hook rule-read-guard says it |
| AGENTS.md | Rules outrank always-on modes; do the job at its scope | J | deleted: no gain |
| AGENTS.md | Drive APM, never rebuild it | J | put back, condensed |
| AGENTS.md | New capability only through a job issue | J | kept: pointer to untested text |
| AGENTS.md | Condense docs | J | deleted: no gain |
| AGENTS.md | Merge only on green CI | E | deleted: ruleset on main |
| AGENTS.md | main:state before a merge; release conditions | J | kept: outward action |
| AGENTS.md | Copy reads natural (table row) | R | deleted: repeats the copy.md pointer |
| AGENTS.md | Motion only from named motions | E | deleted: style-rules test |
| AGENTS.md | Three judgement rows on specs, bug briefs, open issues | J | specs kept, open issues put back, bug briefs deleted: no gain |
| AGENTS.md | Where to look: 11 pointers | J | kept: pointers to untested text |
| CODING_STANDARDS.md | Failing test first; browser check for UI | J | test first put back; browser check in AGENTS.md |
| CODING_STANDARDS.md | New suppression needs a yes | E | converted: suppression-ratchet |
| CODING_STANDARDS.md | Rule files by task (11 pointers) | R | one line kept: Codex and worktree agents load no rules |
| CODING_STANDARDS.md | How to review a diff, refusal, copy, rule change | J | put back, condensed |
| CODING_STANDARDS.md | Three layers and their direction | J | put back, condensed |
| CODING_STANDARDS.md | web never copies core types | E | deleted: web-core-types-only |
| CODING_STANDARDS.md | Ports, validation order, required parameters | J | #2496 lesson kept; ports and validation put back, condensed; parameters deleted: no gain |
| CODING_STANDARDS.md | Table of 46 checks | R | deleted: the failures say it |
| CODING_STANDARDS.md | Which checks to run when | J | put back, condensed |
| CODING_STANDARDS.md | How a rule is added | J | put back in AGENTS.md, condensed |
| LEARNINGS.md | 11 active and 8 tentative entries on tool and platform faults | J | read at session start: no gain; #2496 already ended that. Two deleted: `CODING_STANDARDS.md` and the commit skill hold them. Rest kept |
| CLAUDE.md | Points at AGENTS.md | R | keep: the loader needs it |
| .claude/rules/comments.md | No comments; where reasons go | E | one line put back in CODING_STANDARDS.md |
| .claude/rules/comments.md | Never raise the baseline by hand | E | deleted: ratchet message |
| .claude/rules/testing.md | Keep behavioural claims; layout is proven in a browser | J | kept: one line on weakening a test |
| .claude/rules/testing.md | Lanes and where a test goes | R | deleted: no gain |
| .claude/rules/testing.md | How to run one file; the test queue | J | queue put back; one file: AGENTS.md |
| .claude/rules/testing.md | What a test proves; fakes; file size | J | #2496 lessons kept; three rules put back, condensed; rest deleted: no gain |
| .claude/rules/testing.md | No should in a title | E | converted: no-should-in-test-title |
| .claude/rules/testing.md | Typed server responses; no retyped sentence; no test-only export | E | deleted: two ratchets and knip |
| .claude/rules/frontend.md | Server state in Query, UI state in useState, URL state | J | put back, condensed |
| .claude/rules/frontend.md | fetch only in the api module | E | converted: fetch-in-http-only |
| .claude/rules/frontend.md | No own query retry | E | converted: no-own-query-retry |
| .claude/rules/frontend.md | No second state, router or component library | E | converted: no-second-library |
| .claude/rules/frontend.md | Stories without queries or play | E | converted: stories-presentational |
| .claude/rules/frontend.md | queryOptions factories, hooks, effects, dialogs | J | put back, condensed |
| .claude/rules/frontend.md | Copy per feature, busy-copy | R | deleted: no gain |
| .claude/rules/security.md | Three executables; chooser helper | J | kept, condensed |
| .claude/rules/security.md | Path and registry rules; external data | J | kept, condensed |
| .claude/rules/security.md | Never read or pass on a token | E | converted: no-github-token |
| .claude/rules/security.md | No tool prose in an HTTP answer | J | kept, condensed |
| .claude/rules/scripts.md | Scripts are .mjs; a guard exports its check | R | not tested |
| .claude/rules/git-driver.md | Origin URL, default branch, test remotes (8 measured facts) | J | put back, condensed |
| .claude/rules/gh-driver.md | Ten rules on reading and writing through gh | J | not tested |
| .claude/rules/apm-driver.md | About 40 measured rules on driving apm | J | not tested |
| .claude/rules/apm-driver.md | No bare global uninstall; compile only as a dry run | E | converted: hook; line kept for Codex |
| .claude/rules/copy.md | Write a screen, principles, forms, 30 corrections | J | not tested |
| .claude/rules/copy.md | Words copy-guard refuses | E | deleted |
| .claude/rules/design.md | Four tests, emphasis, status, frame, feedback, access | J | not tested |
| .claude/rules/design.md | Floats open below their control | E | deleted: float contract test |
| .claude/rules/design-dialogs.md | Frame, lists, failures of a dialog | J | not tested: dialog contract holds part |
| .claude/rules/motion-testing.md | Three rungs of motion proof | J | not tested |
| skill design-principles | Priority order, invariants, anti-patterns, precedents | J | verdict only |
| skill project-goals | Outcome, scorecards, proof per risk | J | verdict only |
| skill empirical-research | When and how to test an assumption | J | not tested |
| skill development-loop | Route from idea to pull request | J | not tested: pilot running |
| skill verify-ui | Browser check, commands for states | J | not tested |
| skill verify-in-smoke | Five ways a smoke run misleads | J | not tested |
| skill find-duplicate-abstractions | How to sweep for duplicates | J | not tested: 0 starts in 30 days |
| skill delete-comment | How to sweep comments | J | not tested: 0 starts in 30 days |
| docs/agents/codebase-map.md | Where code lives; what to copy from | R | deleted: no gain |
| docs/agents/domain.md | How to look up a term or decision | R | put back unchanged: skills use it |
| docs/agents/issue-tracker.md | gh recipes for specs, tickets, maps | J | not tested |
| docs/agents/triage-labels.md | Label meanings | R | not tested: triage skill reads it |
| docs/agents/worktree-brief.md | Block for a worktree sub-agent | J | not tested |
| docs/agents/apm-upgrade.md | Upgrade runbook | J | not tested |
| docs/agents/code-scanning-fix.md | Cloud routine | J | not tested: runs in the cloud |
| docs/agents/dead-code-sweep.md | Cloud routine | J | not tested: runs in the cloud |
| .github/apm-agent-prompt.md | Prompt of the apm agent in CI | J | not tested: CI input |
| docs/operating-model.md | Board, loop, conflict rule | J | not tested |
