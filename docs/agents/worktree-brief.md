# Worktree sub-agent brief

Paste this block into the brief of every sub-agent that works in its own
worktree (`isolation: "worktree"`). Dispatch a fix of one or two files with
`model: "sonnet"`. For a browser check, the brief names the `verify-ui`
skill and the changed component; the skill sets the themes, widths and zooms.
In a spec run with several tickets, the implementers skip the browser check;
one agent runs it on the integration branch after the last merge, and its
commit body lists it for the whole branch.

The main agent merges the tickets into the integration branch one at a time,
with `git merge --no-ff --no-commit <branch>` and then `git commit`, so the
commit gate checks each merge once.

```
You work in an isolated git worktree. It has no node_modules and no
auto-loaded rule files, and it may not start on the branch you build on.
- First run `pnpm install --frozen-lockfile`. Then read CODING_STANDARDS.md
  and the files in .claude/rules/ whose paths: match your task. When a command, tool or test does
  something you did not expect, read LEARNINGS.md before the next attempt.
- To build on a branch, run `git reset --hard <branch>` as its own call.
- Build test-first: see each new test go red on its own assertion before you
  write the code that turns it green.
- While you work, run only the test files your change touches, by name. The commit
  gate runs lint, typecheck and `pnpm test:affected`. When you hand back work
  without a commit, run `pnpm verify --affected` once, as the whole command. Leave
  `pnpm test` and `pnpm verify` without `--affected` to CI.
- `pnpm test:affected` leaves out the git lane. After a change to code that runs
  git or to a file in `tests/git/`, run the matching git test files by name.
- Start a command that may take over 30 seconds with `run_in_background`, go on
  with other work, and end your turn when nothing is left: you are woken when it
  exits. Never wait in the foreground with `sleep` or an `until` loop.
- Calls in one message can run one after another: a slow call holds up those
  behind it.
- Run git only in your own worktree: the isolation guard refuses `git -C` on
  another one. Read another branch with `git show <branch>:<path>`.
- `cd` only to an absolute path.
- After a change in `packages/web`, run the contract tests; they never queue:
  `./node_modules/.bin/vitest run packages/web/src/*contract.test.*`
- Before you report, run `git merge-tree --write-tree HEAD <integration branch>`.
  On exit 0, report without merging. On a conflict, merge that branch into yours,
  resolve it and commit.
- Clear browser storage with `agent-browser --session <name> storage local clear`,
  then `agent-browser --session <name> reload`.
```
