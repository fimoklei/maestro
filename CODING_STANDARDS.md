# Coding standards

- The files in `.claude/rules/` bind the code their `paths:` name. Read the one
  that fits when its text is not in your context.
- Before you mirror a derivation, type or resolver, give the invariant one owner:
  a shared type, a deep module or a named seam.
- Write no comments, in product code, tests and scripts alike: say it with a name,
  a type, a smaller function or a test name.

## Checks

`pnpm lint`, `pnpm typecheck`, the tests and CI hold the mechanical rules. When a
check goes red, fix the cause. Adding, changing or removing a check, or
reviewing such a change → read `docs/agents/checks.md`, which lists each rule
with what enforces it.

- While building: `pnpm test:affected`. The commit gate runs the same tests, so
  after the last commit push and read CI.
- Leave `pnpm test` and `pnpm verify` to CI unless the operator asks. Green CI
  meets an acceptance criterion that names them. Repeat this in a sub-agent brief.
- The git lane runs only in CI. After a change to code that runs git, run the
  matching files in `tests/git/` by name.
- A branch that merged other branches: merge `origin/main`, then run `pnpm lint`,
  `pnpm typecheck` and `pnpm test:affected --since origin/main` before the push.

## Reviewing a diff

- Run `git fetch origin` and diff against `git merge-base origin/main HEAD`,
  working tree included. Review against this file and every rule file whose
  `paths:` matches a changed file. Cite the file and the rule.
- A finding: a change to what `packages/web` renders with no browser check in a
  commit body on the branch.
- A finding: a new refusal that the usual flow hits. Name the normal path to it.
- Copy the operator approved on its issue is settled: a doubt is a question, not a
  finding.
- A changed rule: read every other rule file. A contradiction is a finding, and so
  is a `paths:` change that stops a rule loading for files its text names.
