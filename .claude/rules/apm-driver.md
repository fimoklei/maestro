---
paths:
  - "packages/core/src/deploy/**"
  - "packages/core/src/deploy-state/**"
  - "packages/core/src/lockfile/**"
  - "packages/core/src/inventory/**"
  - "packages/core/src/drift/**"
  - "packages/core/src/filesystem/lenient-realpath.ts"
  - "packages/core/src/filesystem/path-form.ts"
  - "packages/core/src/normalize-command-output.ts"
  - "packages/core/src/process/run-process.ts"
  - "tests/integration/apm-*"
  - "tests/fixtures/apm*"
  - "tests/helpers/node-app.ts"
  - "scripts/capture-apm-fixtures.mjs"
  - "scripts/apm-*.mjs"
  - "scripts/github-quota.mjs"
  - "scripts/lib/sandbox-home-env.mjs"
  - "scripts/run-apm-canary.sh"
  - "apm-range.json"
  - "docs/apm-behavior.md"
---

# APM driver rules

Imperatives for driving `apm` or parsing its lockfile/output — rules only.
The observed behavior behind every rule lives in `docs/apm-behavior.md`
(the apm versions it covers are in `apm-range.json`).

## Grounding

- Never guess apm behavior — read `docs/apm-behavior.md`, or measure it and
  record it there. If the installed apm version is newer than the `ceiling` in
  `apm-range.json`, run `docs/agents/apm-upgrade.md` before relying on either.
- Read `docs/apm-behavior.md` by section: `grep -n '^## ' docs/apm-behavior.md`
  lists them.
- Build fixtures from real captures, never retyped; every capture command is
  recorded in `tests/fixtures/README.md`. Capture an install fixture only
  when no `GitHub API rate limit hit` line appears — that line belongs to
  the capturing IP address's spent anonymous quota, not to apm.
- Run an install whose output nobody reads (a setup step) auth-first:
  `APM_GITHUB_AUTH_FIRST=1`. Run default every command whose output is
  evidence — a fixture capture, the measured command of a bug measurement —
  and the canaries.
- Before departing from APM's model, read ADR-0019 — the accepted departures.
  A new departure is amended into it, never given its own ADR.

## Invocation

- Deploy the root package by its tag-pinned ref,
  `github.com/<owner>/<repo>#vX.Y.Z`, built with `buildHarnessPackageRef`.
  Never deploy a new skill by a subpath ref.
- Only a legacy per-skill entry carries a subpath. Build it with
  `harnessSkillSubpath`: apm reads a ref's subpath literally, so a
  hand-written `skills/<name>` fails `Subdirectory … not found`.
- Keep every folder apm deploys into a real directory. apm's answer to a
  symlinked tool or skill folder flips between versions, so refuse a linked tool
  folder before every write and never rely on apm's exit code for it
  (`docs/apm-behavior.md` § Install signals). A skill apm does not manage may
  still be a leaf symlink.
- Run global (`-g`) installs from a neutral cwd — apm edits the cwd's
  `.gitignore`.

## Root package and its Selection

- Write the exact Selection to `skills:` in `apm.yml` before every install,
  and pass those same names as `--skill`; the flag alone only adds.
- Never write `skills: []` and never drop the `skills:` key: an empty list is
  refused, and a missing key installs the whole bundle. Remove the last
  selected skill by naming the package in `apm uninstall`.
- Remove the Harness by naming its root ref. Never uninstall a neighbouring
  dependency to reach it, and never widen the removal — a named uninstall
  already spares every other dependency.
- Never install a subpath ref of the Harness repository beside its root
  package; apm refuses the pair. Refuse a manifest that already holds such a
  pair before anything is written, and leave the cleanup to the operator.
- Expect an uninstall of a legacy per-skill entry to delete a root package's
  copies. Verify every remaining entry's `deployed_files` exist afterwards,
  and re-install a root package at its same ref when they do not
  (`docs/apm-behavior.md` § A legacy entry's removal).
- Read what is deployed from `deployed_files` plus the file's existence,
  never from `skill_subset` or `skills:`; both keep names apm has already
  dropped.
- Read the Selection back after every install. apm sorts `skills:`, so the
  written order is never the order you passed.
- Edit `skills:` only under exactly one dependency on the connected Harness
  carrying an explicit list. Refuse every other shape — two such dependencies,
  a bare root-ref string, a missing or non-list `skills:` — before anything is
  written, and leave an absent dependency for apm to create on a first Deploy.
- Record the operation, its release and its desired Selection before the first
  mutation, and clear the record only once disk, `skills:` and the deployment
  record all agree with that Selection. A matching tag clears nothing.
- Guard every copy in the desired Selection, never only the named skill: one
  install rewrites the whole Selection.

## Classifying output

- Check structural skill rules in `core`. `apm compile --validate` never reads
  `skills/*/SKILL.md`, and `apm install` normalizes a bad name and exits 0. For
  hidden Unicode, read `passed` from `apm audit --file <path> -f json`, never
  the exit code.

## Lockfile

- Ignore unknown keys.
- Never recompute `content_hash` (opaque); `deployed_file_hashes` is the
  content baseline.
- Scope (global vs per-repo) is known only from *which* lockfile you read,
  never from a field inside it.
- Never read `deployments[].target` as a tool name — it names the deploy
  root (`agents` for the shared `.agents/` copy).

## Update

- Never install over a dirty subtree; the deploy use-case's guards stay in
  front of every install. Never read a success marker as proof that an
  edited copy was reset.
- Move each copy folder a consent receipt names aside, one level above its
  skills folder, before the install. Delete it only when the read-back finds
  the copy at the release; otherwise put it back. Name it in the operation
  record, and settle it on Retry by the same rule. On Retry, guard a folder
  the record set aside as unverified, never as a hand-made skill folder.

## Remove

- Never parse the cleaned-paths count — it counts what that run deleted.
- Name the package with the same tag-pinned ref the install used; a bare
  skill name is rejected.
- **Refuse a diverged deployed copy before the uninstall call**, as install
  and update do: apm refuses an edited file and keeps an added one. The
  recovery the notice names is `Deploy again`, which resets the copy, then
  remove. An unverifiable copy (no recorded hashes) still warns and goes on
  consent.
- Never narrow `targets:` in `apm.yml` to scope a removal — it scopes
  nothing: the cleanup deletes every tracked file whatever `targets:` says.
  Per-tool cleanup is the scoped `rm` behind `DeployedCleanupPort`.
- Expect either an absent lockfile or one with `dependencies: []` when the
  last dependency goes: the supported apm versions differ. Both mean nothing
  deployed, never an error.

## Danger

- Never run a bare `apm uninstall -g`; always name the package.
- Never point a spike `-g` command at the real home; sandbox `HOME` and
  `USERPROFILE` always, with `GITHUB_TOKEN=$(gh auth token)` and
  `GITHUB_APM_PAT` set.
- Run `apm compile` only with `--validate` or `--dry-run`. Plain `compile`
  overwrites `AGENTS.md`/`CLAUDE.md` in `$PWD`; `--user-scope` overwrites
  `~/.claude/CLAUDE.md`.
- Move a pin in `apm.yml` by editing the git entry's `ref:`, then check it with
  `grep -n ref:` before installing. apm writes a git dependency as an object
  (`git:`, `ref:`, `skills:`), so a `sed` on a `#tag` string matches nothing.

## Unobserved

- Do not drive hook or MCP deploys until spiked the way skills were
  (`docs/apm-behavior.md` → "Unobserved").
