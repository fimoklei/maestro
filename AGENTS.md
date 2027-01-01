# AGENTS.md — Maestro

Maestro is a local, visual cockpit to **see and steer** an AI agent setup —
skills, hooks and MCP servers — across repos and tools, built on top of
[APM](https://microsoft.github.io/apm/). APM is the engine, Maestro the cockpit
above it (ADR-0001).

**Code: before writing, changing or reviewing any code, read
`CODING_STANDARDS.md`** — its gates and rule files bind every code change.

**In Claude Code, open `CODING_STANDARDS.md`, `LEARNINGS.md` and every file in a
`.claude/rules/` folder with the Read tool, one call per file.** A hook refuses
the whole shell command that reads one.

## Hard Rules

- **These rules outrank any always-on mode.** Where an ambient ruleset conflicts
  with a rule below, follow this file and say so.
- **Do the job properly, at the scope asked.** No stubs, no placeholders, no
  half-finished paths. "The best version" means the best version of *this*
  job — not a bigger one.
- **Drive APM; never reimplement it.** Install, sync, pinning, lockfiles and
  multi-tool targeting are APM's.
- **Build a new capability only through a job issue** (label `job`,
  `docs/operating-model.md`); improving what already exists needs only a
  tracker issue.
- **Docs: condense rather than expand.** Before calling doc work done, check
  the touched docs against the conflict rule in `docs/operating-model.md`.

## Rules and their checks

When the operator corrects the same mistake twice, propose its rule here with
what enforces it; a code rule goes to `docs/agents/checks.md`. When a
mistake comes back under a rule that nothing enforces, propose a check. Add
either in the same change once the operator approves.

| Rule | Enforced by |
| --- | --- |
| Merge only after CI is green | `workflow-ship` → `wait-for-checks.sh`; ruleset on `main` |
| Before a merge, run `pnpm main:state`. When a system is `broken`, name its failing tests and propose to fix them first; the operator says yes or no. On no, merge with a warning. A pull request that fixes the broken test needs no proposal | `pnpm main:state`, run by the agent that merges |
| Release only when Windows is `works` with no merge untested and macOS is not `broken`; never wait for a macOS result. When a merge is untested, first run `gh workflow run windows-suite.yml --ref main` and the same for `macos-suite.yml`, then wait for Windows. When macOS is not fully tested, say so in one line. This outranks the release skill, which accepts any successful run | `pnpm main:state` exits 0; run by the agent that releases |
| Product copy reads natural and states traced facts | judgement: `.claude/rules/copy.md`, the main agent writes it |
| A spec promises unchanged behaviour and a review finds a change: record it on the issue; the operator decides before the merge | judgement: the implementing agent |
| A bug brief about git behaviour carries a reproduction on a real clone for each case it changes | judgement: the triaging agent |
| Before proposing new work, search the open issues and name the ones that cover it | judgement: the proposing agent |
| Motion comes only from the named motions | style-rules contract test (`packages/web/src/styles/style-rules.test.ts` → named motions) |

## Where to look

- Making a design, architecture or trade-off decision → `/design-principles`.
  Judging what success is, or calling work done → `/project-goals`. A costly
  decision that rests on an unverified assumption → `/empirical-research`.
  `/development-loop` takes work to a pull request ready to merge; only the
  operator starts it.
- Designing a screen or use case → read `.claude/rules/design.md` whole; a
  dialog → `.claude/rules/design-dialogs.md` whole as well. Drafting
  user-facing copy, in code, a spec, a ticket or a grill option → `.claude/rules/copy.md`; follow its Write a screen steps.
- Before your first search in the code, and to pick the file to start a new
  dialog, screen, route, error code or copy module from → read
  `docs/agents/codebase-map.md` whole. Before measuring anything →
  `docs/research/`; `head -n1 docs/research/*.md` lists each note's
  question. Domain terms → look each term up in `GLOSSARY.md`; decisions →
  `docs/adr/` (lookup commands: `docs/agents/domain.md`).
- A command, tool or test does something you did not expect, or you are about to
  start a heavy background run → read `LEARNINGS.md` before the next attempt.
- Your change makes a line in `docs/agents/codebase-map.md` wrong, or adds a
  feature folder, a port or a contract test → update the map in the same
  branch. `pnpm lint` catches only a file the map names that is gone.
- Briefing a sub-agent that works in its own worktree → paste the block in
  `docs/agents/worktree-brief.md`.
- Cutting or repairing a release → `~/.claude/skills/generate-release/SKILL.md`.
  Only the operator can start it, so it is missing from the skill list: read
  the file, then hand over the command `/generate-release`.
- Waiting for a pull request's checks, also outside a shipment → run
  `~/.claude/skills/workflow-ship/wait-for-checks.sh <number>` in the
  background.
- Committing → `workflow-commit`. Shipping → `workflow-ship`. Reading or
  publishing an issue (job, spec or ticket) → `docs/agents/issue-tracker.md`.
- Browser: the cockpit → `agent-browser` (the `verify-ui` skill);
  a live third-party site → the Chrome tools (the operator's logged-in profile).
