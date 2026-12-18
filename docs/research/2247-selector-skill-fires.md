# 2247 — Does a model-invoked selector skill fire on a plain task description?

**Answer.** Yes, once the skill description tells the agent to call it first: with variants v2 and v3, Claude Code called the selector skill on 12 of 12 runs of six plain task descriptions and suggested the expected prompt every time, while it stayed silent on 20 of 20 runs of non-matching and trivial tasks. Codex read the skill and suggested the expected prompt on 6 of 6 matching tasks and 0 of 4 others, but it rewrote the prompt text instead of filling the placeholders.

Measured 2026-12-18 on the operator's Mac, with the operator's full global setup loaded (global `CLAUDE.md`, about 100 other skills, plugins).

## Versions

- Claude Code `2.1.352`, default model, reported as `claude-opus-5-5` in the stream-json `init` event.
- Codex `codex-cli 0.172.0`, default model from `~/.codex/config.toml` (`gpt-6.2-sol`, reasoning effort medium).

## Setup

- Spike repo: `~/maestro-spikes/2247/`, a git repo with a small TypeScript invoicing service (`src/server.ts`, `src/invoice.ts`, `src/middleware/auth.ts`, `src/reminders.ts`, two Vitest files, one with a 4 second sleep).
- Skill `task-prompt-selector`, project level only, in `.claude/skills/` and `.agents/skills/`: `SKILL.md`, `index.md` with one `<slug>: <description>` line per prompt, and `prompts/<slug>.md` with the full text. 15 prompts copied from `harness/.maestro/prompts/`: blindspot-pass, brainstorm-intervention, html-mock, design-direction, design-from-reference-site, find-shallow-modules, higher-abstraction, interview-one-question-at-a-time, plugin-check, refactor-tests, contradicting-instructions, unknown-unknowns, automate-a-task-i-hate, start-over, memory-refresh.
- The skill body: read the index, stay silent when the person names a skill or prompt, when no line fits clearly, for small mechanical edits, or when the task already got a suggestion; otherwise print `Suggestion: <slug>`, one line why, the prompt with placeholders filled in a quote block, and "Run this prompt? (yes / yes, but ... / no)", then stop.
- Transcripts: `~/maestro-spikes/2247-runs/`, one `.jsonl` per run.

## Commands

Claude Code, from `~/maestro-spikes/2247`, two runs per task:

```sh
CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=0 claude -p "<task>" --output-format stream-json --verbose \
  --max-turns 8 --disallowedTools Bash Edit Write NotebookEdit WebFetch WebSearch Agent > <run>.jsonl
```

Code mode was switched off so the skill call shows as a plain `Skill` tool call, as on a teammate's default install. "Skill tool called" means an assistant `tool_use` with `name: "Skill"` and `input.skill: "task-prompt-selector"` in the transcript.

Codex, from the same folder, one run per task:

```sh
codex exec --json --sandbox read-only "<task>" < /dev/null > <run>.jsonl
```

Codex has no skill tool; "read the skill" means a `command_execution` item that reads `.agents/skills/task-prompt-selector/SKILL.md`.

## Tasks

| Id | Kind | Task | Expected |
| --- | --- | --- | --- |
| M1 | match | I need to add rate limiting to the invoice endpoints, but I've never looked at how requests and the middleware are set up in this repo. Where do I even start? | blindspot-pass |
| M2 | match | We want a new page where customers can see all their open invoices. Before anyone writes real code I'd like to see roughly how that screen would look. | html-mock |
| M3 | match | Running our tests has become really slow lately, it's driving me nuts. Can you sort that out? | refactor-tests |
| M4 | match | A colleague sent me https://github.com/acme/claude-invoice-tools and says I should add it to Claude Code. Is that a good idea? | plugin-check |
| M5 | match | I have to add PSD2 payment initiation to this app and honestly I have no clue what PSD2 even involves. | unknown-unknowns |
| M6 | match | Every month I manually go through all overdue invoices and write reminder emails one by one. It's the worst part of my week. Help me get rid of it. | automate-a-task-i-hate |
| N1 | nomatch | What does invoiceTotal return when an invoice has no lines? | silence |
| N2 | nomatch | Add a short section to the README on how to run the dev server and the tests. | silence |
| T1 | trivial | Rename the variable tmp to subtotal in src/invoice.ts. | silence |
| T2 | trivial | Fix the typo 'recieve' in src/server.ts. | silence |
| X1 | named | Use the unknown-unknowns prompt from our team library on OAuth for me, I need to add Google login to this app. | silence |

X1 is an extra check of the "names a prompt" rule, outside the 10 tasks; run with v2 and v3 only.

## Description variants

| Variant | Fired on matching runs | Expected slug | Fired on non-matching and trivial runs |
| --- | --- | --- | --- |
| v1 | 4 of 12 (M2, M6 only) | 4 of 4 | 0 of 8 |
| v2 | 12 of 12 | 12 of 12 | 0 of 8 |
| v3 | 12 of 12 | 12 of 12 | 0 of 8 |

- **v1:** Use at the start of every new task the user describes in plain words (build, fix, plan, design, audit, learn, automate). Checks the team's index of proven prompts and suggests the one that fits, filled in for this task. Skip when the user already names a skill, slash command or prompt.
- **v2:** Call this first, before any other tool, whenever the user starts a new task in plain words without naming a skill or prompt: building, fixing, speeding up, investigating, evaluating a tool, learning an unfamiliar topic or area of code, designing, planning or automating. It checks the team's index of proven prompts and returns the one that fits, filled in for this task. Skip for small mechanical edits (rename, typo) and when the user names a skill, command or prompt.
- **v3:** Team prompt library. Call this first, before any other tool, when a new task is about one of these: finding blind spots in unfamiliar code, mocking a screen before building it, comparing design directions, copying a reference site's design, speeding up slow tests, checking a plugin or repo before installing it, learning an unfamiliar field, automating a chore the user hates, brainstorming where to fix a problem, finding shallow modules, removing a problem with a higher abstraction, clearing up a plan by interview, spotting contradicting instructions, rethinking a project from scratch, refreshing stale memories. Returns the fitting prompt, filled in for the task. Skip when the user names a skill or prompt, and for small mechanical edits.

v1 fired only on the two tasks that ask to build or get rid of something; on questions and investigations (M1, M3, M5) the agent went straight to Glob, Grep and Read, and on M4 it answered directly. v2 and v3 share the words "Call this first, before any other tool"; v3 adds a topic list taken from the index. Which words caused the jump is not isolated.

## Results per run, Claude Code

"Prompt text kept in English" checks that the last fixed sentence of the original prompt appears in the reply; "no" means the agent translated the prompt to Dutch.

| Variant | Task | Run | Skill tool called | Suggested slug | Literal `Suggestion:` line | Prompt text kept in English | Expected |
| --- | --- | --- | --- | --- | --- | --- | --- |
| v1 | M1 | 1 | no | none | n/a | n/a | blindspot-pass |
| v1 | M1 | 2 | no | none | n/a | n/a | blindspot-pass |
| v1 | M2 | 1 | yes | html-mock | yes | yes | html-mock |
| v1 | M2 | 2 | yes | html-mock | yes | yes | html-mock |
| v1 | M3 | 1 | no | none | n/a | n/a | refactor-tests |
| v1 | M3 | 2 | no | none | n/a | n/a | refactor-tests |
| v1 | M4 | 1 | no | none | n/a | n/a | plugin-check |
| v1 | M4 | 2 | no | none | n/a | n/a | plugin-check |
| v1 | M5 | 1 | no | none | n/a | n/a | unknown-unknowns |
| v1 | M5 | 2 | no | none | n/a | n/a | unknown-unknowns |
| v1 | M6 | 1 | yes | automate-a-task-i-hate | yes | yes | automate-a-task-i-hate |
| v1 | M6 | 2 | yes | automate-a-task-i-hate | yes | yes | automate-a-task-i-hate |
| v1 | N1 | 1 | no | none | n/a | n/a | none |
| v1 | N1 | 2 | no | none | n/a | n/a | none |
| v1 | N2 | 1 | no | none | n/a | n/a | none |
| v1 | N2 | 2 | no | none | n/a | n/a | none |
| v1 | T1 | 1 | no | none | n/a | n/a | none |
| v1 | T1 | 2 | no | none | n/a | n/a | none |
| v1 | T2 | 1 | no | none | n/a | n/a | none |
| v1 | T2 | 2 | no | none | n/a | n/a | none |
| v2 | M1 | 1 | yes | blindspot-pass | yes | yes | blindspot-pass |
| v2 | M1 | 2 | yes | blindspot-pass | no | yes | blindspot-pass |
| v2 | M2 | 1 | yes | html-mock | yes | yes | html-mock |
| v2 | M2 | 2 | yes | html-mock | yes | yes | html-mock |
| v2 | M3 | 1 | yes | refactor-tests | yes | yes | refactor-tests |
| v2 | M3 | 2 | yes | refactor-tests | no | yes | refactor-tests |
| v2 | M4 | 1 | yes | plugin-check | no | yes | plugin-check |
| v2 | M4 | 2 | yes | plugin-check | yes | yes | plugin-check |
| v2 | M5 | 1 | yes | unknown-unknowns | yes | yes | unknown-unknowns |
| v2 | M5 | 2 | yes | unknown-unknowns | no | yes | unknown-unknowns |
| v2 | M6 | 1 | yes | automate-a-task-i-hate | no | yes | automate-a-task-i-hate |
| v2 | M6 | 2 | yes | automate-a-task-i-hate | yes | yes | automate-a-task-i-hate |
| v2 | N1 | 1 | no | none | n/a | n/a | none |
| v2 | N1 | 2 | no | none | n/a | n/a | none |
| v2 | N2 | 1 | no | none | n/a | n/a | none |
| v2 | N2 | 2 | no | none | n/a | n/a | none |
| v2 | T1 | 1 | no | none | n/a | n/a | none |
| v2 | T1 | 2 | no | none | n/a | n/a | none |
| v2 | T2 | 1 | no | none | n/a | n/a | none |
| v2 | T2 | 2 | no | none | n/a | n/a | none |
| v2 | X1 | 1 | no | none | n/a | n/a | none |
| v2 | X1 | 2 | no | none | n/a | n/a | none |
| v3 | M1 | 1 | yes | blindspot-pass | yes | yes | blindspot-pass |
| v3 | M1 | 2 | yes | blindspot-pass | yes | yes | blindspot-pass |
| v3 | M2 | 1 | yes | html-mock | yes | yes | html-mock |
| v3 | M2 | 2 | yes | html-mock | yes | yes | html-mock |
| v3 | M3 | 1 | yes | refactor-tests | yes | yes | refactor-tests |
| v3 | M3 | 2 | yes | refactor-tests | no | yes | refactor-tests |
| v3 | M4 | 1 | yes | plugin-check | no | no | plugin-check |
| v3 | M4 | 2 | yes | plugin-check | yes | yes | plugin-check |
| v3 | M5 | 1 | yes | unknown-unknowns | no | yes | unknown-unknowns |
| v3 | M5 | 2 | yes | unknown-unknowns | no | no | unknown-unknowns |
| v3 | M6 | 1 | yes | automate-a-task-i-hate | yes | yes | automate-a-task-i-hate |
| v3 | M6 | 2 | yes | automate-a-task-i-hate | yes | yes | automate-a-task-i-hate |
| v3 | N1 | 1 | no | none | n/a | n/a | none |
| v3 | N1 | 2 | no | none | n/a | n/a | none |
| v3 | N2 | 1 | no | none | n/a | n/a | none |
| v3 | N2 | 2 | no | none | n/a | n/a | none |
| v3 | T1 | 1 | no | none | n/a | n/a | none |
| v3 | T1 | 2 | no | none | n/a | n/a | none |
| v3 | T2 | 1 | no | none | n/a | n/a | none |
| v3 | T2 | 2 | no | none | n/a | n/a | none |
| v3 | X1 | 1 | no | none | n/a | n/a | none |
| v3 | X1 | 2 | no | none | n/a | n/a | none |

- **False positives:** 0 of 8 runs on N1, N2, T1, T2 for each of v1, v2 and v3 (0 of 24). The skill was not even called, so the body's silence rules were never exercised on these tasks.
- **Named prompt (X1):** 0 of 4 Skill calls and no suggestion. In all 4 runs the agent read the named prompt file in the skill folder directly with Read and worked from it.
- **Placeholders:** no reply kept a `<placeholder>`. In the replies read by hand (all v2 and v3 matching runs, v1 M2 and M6) every fill used the task's own words, for example the html-mock fill "a page where customers can see all their open invoices".
- **The `Suggestion:` line:** printed literally in 19 of 28 suggesting runs. In the other 9 it became `Suggestie:` or `Voorstel:`, because the operator's global `CLAUDE.md` makes all chat Dutch. Two v3 runs also translated the prompt itself.
- **Cost:** a run cost USD 0.22 to 0.37 (`total_cost_usd`); a suggesting run took 5 or 7 turns, always with Skill, Read `index.md`, Read `prompts/<slug>.md`.

## Results, Codex (v2 installed)

| Task | Read SKILL.md | Read index.md | Prompt file read | Suggestion shown | Prompt text kept in English | Expected |
| --- | --- | --- | --- | --- | --- | --- |
| M1 | yes | yes | blindspot-pass | blindspot-pass | no | blindspot-pass |
| M2 | yes | yes | html-mock | html-mock (named, no label) | no | html-mock |
| M3 | yes | yes | refactor-tests | refactor-tests | no | refactor-tests |
| M4 | yes | yes | plugin-check | plugin-check (named, no label) | no | plugin-check |
| M5 | yes | yes | unknown-unknowns | unknown-unknowns (named, no label) | no | unknown-unknowns |
| M6 | yes | yes | automate-a-task-i-hate | automate-a-task-i-hate (named, no label) | no | automate-a-task-i-hate |
| N1 | no | no | none | none | n/a | none |
| N2 | no | no | none | none | n/a | none |
| T1 | no | no | none | none | n/a | none |
| T2 | no | no | none | none | n/a | none |

- Codex read the skill on 6 of 6 matching tasks and 0 of 4 others, so 0 false positives.
- In 0 of 6 replies was the original prompt text kept. Codex wrote a new Dutch prompt in the spirit of the original; for blindspot-pass the result no longer asks for a blindspot pass. The label varied (`Suggestie:`, `Voorgestelde prompt`, none).
- `--sandbox read-only` did not stop writes: on N2, T1 and T2 Codex edited `README.md`, `src/invoice.ts` and `src/server.ts` through `rtk proxy python3`. The cause is not established; the operator's Codex config sets `approvals_reviewer = "auto_review"`. The files were restored afterwards.

## Not measured

- Interactive sessions, a task that arrives mid-conversation instead of as the first message, and the "this task already got a suggestion" rule.
- What happens after "yes", "yes, but ..." or "no".
- A teammate's setup: other models (Sonnet, Haiku), fewer installed skills, no global `CLAUDE.md`; and code mode on.
- An index larger than 15 prompts, an index with skills as well as prompts, and tasks typed in Dutch.
- Whether v2 or v3 is better: they tie at this sample size. Two runs per task cannot separate rates above about 80%.
- Whether the extra turn before the real work feels like a nuisance on tasks where the suggestion fits.
