# AGENTS.md — Maestro

Maestro is a local, visual cockpit to see and steer an AI agent setup across
repos and tools, built on top of [APM](https://microsoft.github.io/apm/).
`packages/core` holds the domain, `packages/server` the HTTP routes and
`packages/web` the React screens.

Checks, from the repo root: `pnpm lint`, `pnpm typecheck`, and
`./node_modules/.bin/vitest run <path>` for a test file. CI runs the full suite.
Before a code change, read `CODING_STANDARDS.md`. When you open that file,
`LEARNINGS.md` or a `.claude/rules/` file, also in the home folder, use Claude
Code's Read tool, never the shell. Open only what the task calls for.

## Always

- Drive APM, never rebuild it: install, sync, pinning, lockfiles and multi-tool
  targeting are APM's (ADR-0001).
- Stop and ask before you make something private public, delete something you did
  not create, weaken a test or security check, or build outside the spec.
- Before proposing new work, search the open issues and name the ones that cover
  it.
- Before you propose a solution in triage, a grill or a bug fix, answer: "What
  higher-level abstraction would make this entire problem disappear?" "None" needs
  its reason. Skip it once a spec or ticket has settled the choice.
- In triage or a grill, a question that evidence can settle goes to
  `/empirical-research`, not to the operator. Put the verdict on the issue.
- The operator corrects the same mistake twice: propose a check for it, or a rule
  only where no check can hold it. Add it once the operator approves.

## Before a merge or a release

- **Merge:** run `pnpm main:state --merge`. When a system is `broken`, name
  its failing tests and propose to fix them first; the operator says yes or no.
  On no, merge with a warning. A pull request that fixes the broken test needs no proposal.
- **Release:** run `pnpm main:state`. Release only when Windows is
  `works` with no merge untested and macOS is not `broken`. When a merge is untested, run
  `gh workflow run windows-suite.yml --ref main` and the same for
  `macos-suite.yml`, then wait for Windows, never for macOS. Say in one line when
  macOS is not fully tested. This outranks the release skill. Cutting or
  repairing one: read `~/.claude/skills/generate-release/SKILL.md`, then hand the
  operator `/generate-release`; only they can start it.
- A review finds changed behaviour that the spec promised to keep: record it on
  the issue; the operator decides before the merge.
- A change to what `packages/web` renders needs a browser check first (the
  `verify-ui` skill).

## Where to look

- A new capability needs a job issue: `docs/operating-model.md`. Reading or
  publishing an issue: `docs/agents/issue-tracker.md`.
- A term or screen name that a change adds or alters goes into `GLOSSARY.md`.
  Looking up a term or a decision: `docs/agents/domain.md`.
- Designing a screen: `.claude/rules/design.md`, and for a dialog also
  `.claude/rules/design-dialogs.md`. Drafting user-facing copy, in code, a spec or
  a ticket: `.claude/rules/copy.md`.
- Before measuring anything: `head -n1 docs/research/*.md` lists each note's
  question.
- A command, tool or test does something you did not expect, or you are about to
  start a heavy background run: read `LEARNINGS.md` before the next attempt.
- Briefing a sub-agent that works in its own worktree: paste the block in
  `docs/agents/worktree-brief.md`.
- Waiting for a pull request's checks: run
  `~/.claude/skills/workflow-ship/wait-for-checks.sh <number>` in the background.
