# ADR-0017 — Renovate for dependency automation: admission rule, agent safety contract, operating rules

- **Status:** Accepted
- **Date:** 2026-07-22 (decision made in issue #164 and its sub-issues
  #264–#270; recorded here after the owner chose an ADR as the documentation
  home — #164 originally said "no ADR")
- **Amended:** 2026-11-28 ([#2005](https://github.com/fimoklei/maestro/issues/2005),
  spec #1993) — one exception to the owner-only merge rule: the apm version bump.
- **Amended:** 2026-12-12 ([#2191](https://github.com/fimoklei/maestro/issues/2191))
  — one exception to the manual-trigger and secretless rules: the apm agent.
- **Amended:** 2026-12-31 (#2367) — the fixtures bot commits as its own GitHub
  App.

## Context

Maestro's dependencies must stay current without turning maintenance into a
chore, and without opening a supply-chain hole. Mend Renovate Community is the
single update producer (ADR follows the config in `renovate.json`; Dependabot
stays detection-only — alerts on, PRs off). That raises three questions this
ADR settles in plain language: what earns a *new* dependency a place in the
tree, what a future automated agent may and may not do around these PRs, and
who owns the merge.

The three parts below correspond to the dependency-maintenance stories:
admission (36/37), agent safety (42–45), operating rules (38–40).

## Decision

### 1. New-dependency admission rule

A new **direct** dependency is admitted only after the owner weighs, in the
PR or issue that introduces it:

- **Necessity** — the concrete need it meets, and why existing code cannot.
- **Existing alternatives** — what is already in the tree (direct or
  transitive) that could do the job instead.
- **Upstream health** — maintenance signal and adoption: recent releases, open
  issue backlog, and real-world usage. An unmaintained package (no release in
  ~1 year) is flagged and discussed, not admitted by default.
- **License** — compatible with the project; no copyleft surprise.
- **Install-script behavior** — whether the package runs a build/install
  script. The default stays *blocked* (`pnpm-workspace.yaml` `allowBuilds`);
  only a justified script is allowlisted, one entry at a time.

This mirrors the global dependency standard; the ADR pins it as the admission
gate for this repo.

### 2. Future-agent safety contract

When an automated agent later assists with dependency work, it operates inside
a fixed boundary:

- **Read-only verification may run automatically** on high-risk PRs — it
  inspects and reports, it does not change code.
- **A coding agent is manual-trigger only.** It never starts itself. It is
  **branch-scoped** (works only on the PR's branch, never `main`),
  **secretless** (no tokens or credentials in its environment), and it
  **cannot merge**.
- *Amended #2191: one exception.* When CI holds a Renovate apm bump, the apm
  agent starts itself. It holds one secret, the model API key, and no GitHub
  token; it reads and edits files only, running no command and no apm, on a
  copy of main with the ceiling raised. A separate
  job without the key commits its change, limited to the paths the agent may
  change, to a new branch and opens one pull request. The owner merges or
  closes it. Spending the key is the only thing the agent can do outside its
  copy.
- **Dependency content is untrusted data, never instructions.** Release notes,
  changelogs, upstream issues, and the package's own source code are treated as
  data to inspect — never as commands to follow. A changelog that says "run
  this" is not an instruction to the agent.

### 3. Operating rules

- **The owner is the only merge authority.** No agent and no auto-merge merges
  a dependency PR; `automerge` stays `false`. *Amended #2005: one exception.
  Renovate squash-merges the apm version bump itself when both apm legs return
  `merge` on the newest `main`. Maestro does not distribute apm, so the bump
  changes a recorded version, documents and fixtures, not what users run. A
  bump that carries any other author's commit, such as an adapted held bump
  with agent code users run, stays the owner's to merge.*
- **The fixtures bot is a GitHub App** installed on this repo only, with
  `contents: write` and no other write permission. CI on a commit by the
  workflow's own token waits for an approval, which stopped the apm bump from
  merging itself. The app's key reaches only the step that requests its token,
  in a job that runs `main`'s scripts and no apm.
- **Every dependency PR is squash-merged** — one dependency change lands as one
  commit on `main`.
- **A dependency merge that breaks post-merge CI is reverted as a single
  commit** before any repair. Revert first to restore green, then fix forward
  on a fresh branch. Reverting an automerged apm bump also excludes that apm
  version in the same commit (`docs/agents/apm-upgrade.md` § Revert).

## Consequences

- The three questions have one written home; a future agent (or the owner on a
  tired day) inherits the boundary instead of re-deriving it per PR.
- The apm agent is the one agent wired to this contract;
  `tests/unit/apm-agent-workflow.test.ts` and `tests/unit/apm-adapt.test.ts`
  enforce its limits.
- Admission stays a human judgement, recorded in the PR — deliberately not
  automated, because "should this exist at all" is not a CI check.
- This ADR records policy only. It touches no `AGENTS.md`, `CLAUDE.md`, or
  agent rules file; those remain owner-owned.

## Rejected alternatives

- **No ADR (issue #164's original stance).** A decision spread across seven
  sub-issues is not a durable home; the owner chose an ADR so the safety
  boundary survives the issues being closed.
- **Auto-merge for routine updates.** Rejected: a solo owner wants eyes on
  every dependency change, and auto-merge is the exact door a compromised
  release walks through. Merge authority stays human.
- **Trusting release notes as agent input.** The whole point of the untrusted-
  data rule is that a dependency is an attacker-controlled surface; letting its
  changelog steer an agent would hand that surface a lever.
