# 2068 — Does a piece of agent text change what an agent ships?

Measured 2026-12-04/05 on `fimoklei/maestro` at `7a1caba2` and `1c761589`,
`claude -p` Opus, judge Sonnet. Scorecard: #2068.

## Method

- Take a merged fix, revert it in a copy of the repo, and give the agent the
  issue text. One fresh folder per run: `git init`, `git add -A` (the index is
  the pre-run snapshot), `pnpm install`, no commit, no `gh`, no web.
- Conditions differ in text only. Full text against a minimal root
  (`AGENTS.md` with a one-line product summary and the check commands; every
  rule, skill, agent and domain doc removed). Three runs per task and condition.
- Score 0–10: the fix's own tests 6 × (base failures − run failures) / base
  failures; `pnpm lint` 1; `pnpm typecheck` 1; a blind judge on the diff 0–2.
- Decide the prune rule before the first run, and write it with the
  pre-registration.

## Choose the task from the file's job

Write down what each file is for before choosing its task, then pick a task
that hits that job. A task the minimal root already solves near 10 cannot show
a gain. In #2068 every task missed the file's main job (`copy.md`: the
approved-copy workflow; `apm-driver.md`: rare costly apm failures;
`design.md`: `.impeccable/` work), so the prune rule was overruled.

## Pitfalls

- A run under `/private/tmp` (the session scratchpad) loads no path-scoped
  `.claude/rules`, trusted or not. Run under `~/.cache`, and prove loading
  from the transcript's `nested_memory` attachments.
- knip fails under `~/.cache` ("no package.json found"): run `pnpm lint` on a
  `cp -Rc` clone under `/tmp`.
- A session restart wipes the scratchpad. Keep the pre-registration, results
  and bases under `~/.cache`.
- Diff a run with `git add -N . && git diff`; `git diff --cached` compares
  with an empty `HEAD` and shows the whole repo.
- Run probe tests in a clone of the run folder, never in the folder lint reads.
- The commit gate blocks `git commit` in run folders too; snapshot with the
  index instead.
- The global `~/.claude` instructions load in every condition.

## Result

| Task | File | Full | Minimal |
|---|---|---|---|
| T1 pane sentence (10d4f742) | all text | 3 | 4 |
| T2 Python bytecode (#2053) | all text | 9 | 10 |
| T3 Deleted group tone (18d040a3) | `design.md` | 10 | 9 |
| T4 trim pull request dialogs (ee8d0245) | `copy.md` | 4 | 3 |
| T5 root package behind (#2039) | `apm-driver.md` | 10 | 9 |

Medians of three runs. The one-point gain is lint every time: runs without
`comments.md` add code comments. Judge and probe scores do not separate the
conditions. On T1 and T4 no run wrote the approved sentence with or without
`copy.md`; `copy-guard` now refuses `You can` in the Harness and
Deploy-state pane paragraphs.
