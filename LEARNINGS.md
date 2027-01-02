# LEARNINGS

Project-specific observations an agent discovered through doing in this repo.

**Filter:** *Would a future agent make the same mistake without this entry?*
Yes → write it where the agent meets it. A lesson tied to one kind of file or
task goes into its rule file, runbook or skill. Only a lesson about the tools
around the work belongs here. No → user preference goes to global memory,
intentional decisions go to `AGENTS.md` or `docs/adr/`.

**Entry format:**

```
- **YYYY-MM-DD · <area>** — <observation>. → <action>.
```

Retired entries are deleted, not archived.

## Active

Confirmed patterns. Apply as rules. Newest on top.

- **2027-01-01 · tooling/heavy-background-runs-need-free-memory** — On Windows, Claude Code stopped three background commands in two sessions because memory ran low: two build sessions run one after the other with 2.4 GB free, and a fault check over seven clones at once beside a git test run, with its CI wait. With three clones and about 3 GB free the same check finished (#2448). → Before a heavy background run, read the free memory (`Get-CimInstance Win32_OperatingSystem`). Start at most three clones, start no test run beside them, and save results per item so a stopped run can resume.
- **2026-10-14 · tooling/path-scoped-rules-load-on-touch** — A rule file with `paths:` loads the first time a Read or Write touches a matching file inside the session's own checkout. In the #1427 run (Claude Code 2.1.300), nine sub-agents editing their own worktrees loaded none. Codex loads none. Proof is the transcript's `nested_memory` attachments, not the agent's self-report. → Keep the line on rule files in `CODING_STANDARDS.md`.
- **2026-10-02 · tooling/bsd-sed-needs-empty-suffix** — macOS only, where `sed` is BSD: `sed -i 's/a/b/' file` takes the script as the backup suffix and the file name as the script, failing with `undefined label`, `extra characters at the end of d command` or `unterminated substitute pattern` (three times across the #792 and #1298 sessions). → On a Mac, write `sed -i '' 's/a/b/' file`; on Windows, Git Bash has GNU `sed` and takes `sed -i` without the suffix. For a multi-line edit use the Edit tool.
- **2026-08-09 · tooling/partial-commit-needs-add-first** — `git commit -- <paths>` on untracked paths fails `pathspec … did not match` (also on an unborn branch). → `git add -- <paths>`, then `git commit -- <paths>`; never fall back to a bare `git commit`, which sweeps up the user's staged work.

## Tentative

Single observations. Consider but do not auto-apply. Promote to Active on reconfirmation.

- **2027-01-01 · tooling/windows-shell-loop-per-file** — On Windows, a Bash loop that started `wc`, `cut` and `echo` for each of about 1,200 files passed the 120 s limit; one Node script did the count in 3 s (#2485). → Read many files in one Node script, or hand them all to one command.

- **2026-12-30 · tooling/windows-worktree-removal-stops-halfway** — On Windows, `git worktree remove --force` on three agent worktrees failed `Directory not empty` after more than two minutes. Git had already dropped them from `git worktree list`, but about 23,400 files stayed in each folder (#2278). → Run the removal in the background, check that the folder is gone, and clear what is left of that same folder with `rm -rf`.

- **2026-12-08 · tooling/pipe-hides-exit-code** — `pnpm lint 2>&1 | tail -15` reported exit 0 while lint failed, because a pipe returns the last command's code; the failure surfaced only when the commit gate blocked (#2171). → Read a check's exit code from an unpiped run, or start the command with `set -o pipefail;`.

- **2026-12-07 · tooling/repl-commit-reads-no-stdin** — In a REPL script, `git commit -F - < /dev/stdin` waited for input that never came: the commit hung for minutes with no output, and the next shell calls queued behind it (#2161). → Write the message to a scratch file, then run `git commit -F <file>`.

- **2026-11-29 · tooling/rtk-rewrites-pnpm-exec-biome** — The rtk hook rewrites `pnpm exec biome check --write` into its lint summary: it prints `Lint: No issues found`, exits 1 and writes no fix, so an `organizeImports` error stays (#1980, #1975). → Run `./node_modules/.bin/biome check --write <paths>`, then `pnpm lint`.

- **2026-11-20 · tooling/zsh-keeps-a-variable-whole** — macOS only: in a Bash call, `v="390 844"; agent-browser set viewport $v` failed `Missing arguments`: the shell is zsh, which passes `$v` as one argument. → Split it with `${=v}`, or write the arguments out.

- **2026-10-24 · tooling/commit-gate-blocks-the-whole-call** — The commit gate denies the whole Bash call, so a `git add … && git commit` that fails the gate never stages; the retry then failed `Exiting because of an unresolved conflict` while concluding a merge (#1663). → Stage in its own Bash call, then run `git commit` alone.
