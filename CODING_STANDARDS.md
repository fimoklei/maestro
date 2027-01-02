# Coding standards

- The files in `.claude/rules/` bind the code their `paths:` name. Read the one
  that fits when its text is not in your context.
- Write a failing test before the code it asks for, and see it go red.
- `core` decides: domain logic, and every access to files, `apm`, `git` and `gh`
  behind a port with its adapter. `server` only carries: routes, Zod at the edge,
  then a call to `core`. `web` only shows, and talks to `server` over HTTP. A status
  that needs two answers combined is core's to return.
- Validate external data with Zod where it enters: HTTP requests in `server`,
  lockfiles, `apm.yml` and tool output in `core`. Past that point it is trusted.
  Derive a type from its schema or source, never a hand-written twin.
- Before you mirror a derivation, type or resolver, give the invariant one owner:
  a shared type, a deep module or a named seam.
- Write no comments, in product code, tests and scripts alike: say it with a name,
  a type, a smaller function or a test name.

## Checks

`pnpm lint`, `pnpm typecheck`, the tests and CI hold the mechanical rules. When a
check goes red, fix the cause. Adding, changing or removing a check, or
reviewing such a change → read `docs/agents/checks.md`, which lists each rule
with what enforces it.

- While building, and just before a commit: run only the test files the change
  touches, by name. The commit gate runs lint, typecheck and `pnpm test:affected`;
  after the last commit push and read CI.
- Leave `pnpm test` and `pnpm verify` without `--affected` to CI unless the operator asks. Green CI
  meets an acceptance criterion that names them. Repeat this in a sub-agent brief.
- The git lane runs only in CI. After a change to code that runs git, run the
  matching files in `tests/git/` by name.
- A branch that merged other branches: merge `origin/main`, then run
  `pnpm verify --affected --since origin/main` before the push.

## Reviewing a diff

- Run `git fetch origin` and diff against `git merge-base origin/main HEAD`,
  working tree included. Review against this file and every rule file whose
  `paths:` matches a changed file. Cite the file and the rule.
- A diff of only agent documents (Markdown in `.claude/` or `docs/agents/`,
  `AGENTS.md`, `CLAUDE.md`, this file, `LEARNINGS.md`): `code-review` starts one
  sub-agent, which reviews both Standards and Spec and reports each under its own
  heading.
- A finding: a change to what `packages/web` renders with no browser check in a
  commit body on the branch.
- A finding: a new refusal that the usual flow hits. Name the normal path to it.
- Copy the operator approved on its issue is settled: a doubt is a question, not a
  finding.
- A changed rule: read every other rule file. A contradiction is a finding, and so
  is a `paths:` change that stops a rule loading for files its text names.
