# Coding standards

- **TDD (`/tdd`) is blocking for code changes:** no Edit or Write to code
  without RED first. Docs-only changes are exempt.
- **UI work is done after a browser check** (the `verify-ui` skill).
- **A red lint or type check is fixed at its cause:** a new `biome-ignore`,
  `@ts-expect-error`, `@ts-ignore` or `@ts-nocheck` needs the operator's yes,
  and the handoff names it.

## Rule files by task

The rule files are in `.claude/rules/`. When a rule file's text is not in your
context, read it before starting the task.

- Designing a module, port or interface → the `codebase-design` skill and
  Architecture below
- Writing or running tests, or `pnpm verify` → `testing.md`
- Writing code, or deleting old comments → `comments.md`; a sweep → `/delete-comment`
- Starting a process, using a path from input, parsing an external file or adding an HTTP endpoint → `security.md`
- React component or client-side data access → `frontend.md`
- Writing or changing a string the cockpit shows → `copy.md`
- Changing what `packages/web` renders → `design.md`, read whole, and for a dialog, its rows or its Report also `design-dialogs.md`; before calling it done, the `verify-ui` skill
- Driving `apm` or parsing its lockfile/output → `apm-driver.md`
- Driving `gh` or parsing its output → `gh-driver.md`
- Driving `git`, or building a git test remote → `git-driver.md`
- Writing a script in `scripts/` → `scripts.md`
- Testing a motion → `motion-testing.md`

**Reviewing a diff:** run `git fetch origin`, then diff against
`git merge-base origin/main HEAD`, working tree included, so the diff holds
only this branch's work. Review against this file and
every rule file whose `paths:` matches a changed file. Cite the file and the rule. A commit that
changes what `packages/web` renders is a finding when neither its body nor a
later commit's body on the branch lists a browser check (`verify-ui` skill).

**Reviewing a new refusal:** name the normal path that reaches it. A refusal
the usual flow hits is a finding.

**Reviewing approved copy:** a string the operator approved on its issue, and
that its copy catalogue lists, is settled. Put a doubt about it in
the report as a question for the operator, not as a finding.

**Reviewing a rule change:** when a diff changes `.claude/rules/**`,
`AGENTS.md` or this file, read every other rule file. A new rule that
contradicts one, and a `paths:` change that stops a rule loading for files its
text names, are findings.

## Architecture

### The three layers

- **`core` — the brains.** Domain model, drift, ports, and the adapters that implement them. Node built-ins (`node:fs`, `node:child_process`) only behind a port. No React, no Hono, no HTTP, no JSX. Product behavior lives here.
- **`server` — the plumbing.** Transport only: Hono routes, Zod at the edge, delegate to `core`. No domain logic, no drift math, no business rules.
- **`web` — the screen.** UI only: React, talks to `server` over HTTP. Never touches the filesystem, never shells out. Takes each status from one server answer and maps it to words; a status that needs two answers combined is core's to return.

Direction: `web` → HTTP → `server` → `core`. Never the reverse. `core` depends on nothing else in this repo.

**`web` imports `core` types; it never copies them.** A value comes from `server` over HTTP.

### Ports & adapters

- Outside-world access (filesystem, `apm` CLI, git) sits behind a **port** (an interface) in `core`.
- Pure logic depends on the port, not the concrete adapter.
- Adapters live in `core`, not `server`.

### Validation

- Validate where data crosses a trust boundary: HTTP requests in `server`, and any parse of external data (lockfiles, `apm.yml`, `apm` output).
- Order: normalize → validate with Zod → pass typed data inward.
- Inside `core`, data is trusted; the boundary already checked it.
- Derive a type from its source: a validated shape from its schema
  (`z.infer`; `z.input` or `z.output` when a transform changes the shape),
  a part of another type with `keyof`, `Pick` or `Extract`. Never keep a
  hand-written twin type.
- A cast on a copy table or a notice needs a test that renders its result.

### Function signatures

- Before you mirror a derivation, type or resolver, give the invariant one owner: a shared type, a deep module or a named seam.
- Scrutinise every optional parameter. A caller that omits it gets the default silently; prefer a required parameter over backwards compatibility.

## Checks

`pnpm lint`, `pnpm typecheck`, the tests and CI hold the mechanical rules. When a
check goes red, fix the cause. Adding, changing or removing a check, or
reviewing such a change → read `docs/agents/checks.md`, which lists each rule
with what enforces it.

Run from the repo root:

- `pnpm test:affected` while building. On a branch that merged no other
  branch, push after the last commit and read CI: the commit gate already ran
  the affected tests.
- Before pushing a branch that merged other branches, merge `origin/main`
  into it, then run `pnpm lint`, `pnpm typecheck` and
  `pnpm test:affected --since origin/main`.
- `pnpm test:affected` and the commit gate leave the git lane to CI. After a
  change to code that runs git or to a file in `tests/git/`, run the matching
  git test files by name.
- CI runs the full suite on the pull request, so skip `pnpm test` and
  `pnpm verify` locally unless asked, also when a change reaches every lane
  (`vitest.config.ts`, a test helper): push and read CI. A sub-agent brief
  repeats this line instead of naming its own test commands. An issue's
  acceptance criterion that names `pnpm test`, `pnpm test:web` or
  `pnpm verify` is met by green CI.

## Adding a rule

When the operator corrects the same mistake in code twice, propose its rule here
or in its rule file, and add it once the operator approves. For a rule a linter, a script or a test can check, propose that check
(`scripts/comment-guard.mjs` is the model), add it once the owner approves, and
list it in `docs/agents/checks.md`. A contract test that reads source files is such a check
when the rule binds source to rendered behaviour (`dialog-contract.test.tsx` is
the model); review it as a check, not a breach. A rule file holds only
judgement calls. Scope a new rule file with `paths:`.
