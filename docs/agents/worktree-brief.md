# Worktree sub-agent brief

Paste this block into the brief of every sub-agent that works in its own
worktree (`isolation: "worktree"`). Dispatch a fix of one or two files with
`model: "sonnet"`. For a browser check, the brief names the `verify-ui`
skill and the changed component; the skill sets the themes, widths and zooms.
In a spec run with several tickets, the implementers skip the browser check;
one agent runs it on the integration branch after the last merge, and its
commit body lists it for the whole branch.

```
You work in an isolated git worktree. It has no node_modules and no
auto-loaded rule files, and it may not start on the branch you build on.
- First run `pnpm install --frozen-lockfile`. Then read CODING_STANDARDS.md,
  the rule files it names for your task, and LEARNINGS.md → Active.
- To build on a branch, run `git reset --hard <branch>` as its own call.
- Build test-first: see each new test go red on its own assertion before you
  write the code that turns it green.
- While you work, run `pnpm test:affected`. Skip `pnpm test` and
  `pnpm verify`: CI runs the full suite on the pull request.
- `pnpm test:affected` leaves out the git lane. After a change to code that runs
  git or to a file in `tests/git/`, run the matching git test files by name.
- Start a command that may take over 30 seconds with `run_in_background`, go on
  with other work, and end your turn when nothing is left: you are woken when it
  exits. Never wait in the foreground with `sleep` or an `until` loop.
- Calls in one message can run one after another: a slow call holds up those
  behind it.
- Run one plain command per call. The isolation guard refuses `&&` and `;`
  chains, `$VAR`, `eval`, heredocs and `python3 -`.
- `cd` only to an absolute path.
- Edit files with Edit or Write.
- Clear browser storage with `agent-browser --session <name> storage local clear`,
  then `agent-browser --session <name> reload`.
```
