# LEARNINGS

Project-specific observations an agent discovered through doing in this repo.

**Filter:** *Would a future agent make the same mistake without this entry?*
Yes → it belongs here. No → user preference goes to global memory, intentional
decisions go to `AGENTS.md` or `docs/adr/`.

**Entry format:**

```
- **YYYY-MM-DD · <area>** — <observation>. → <action>.
```

Retired entries are deleted, not archived.

## Active

Confirmed patterns. Apply as rules. Newest on top.

- **2027-01-01 · tooling/heavy-background-runs-need-free-memory** — On Windows, Claude Code stopped three background commands in two sessions because memory ran low: two build sessions run one after the other with 2.4 GB free, and a fault check over seven clones at once beside a git test run, with its CI wait. With three clones and about 3 GB free the same check finished (#2448). → Before a heavy background run, read the free memory (`Get-CimInstance Win32_OperatingSystem`). Start at most three clones, start no test run beside them, and save results per item so a stopped run can resume.
- **2026-11-25 · apm-driver/symlink-skill-destination** — apm refuses a symlinked per-skill leaf (0.39.4 to 0.40.3: `… is a symlink -- refusing to deploy`; 0.38.1 and 0.39.1: `Unsafe skill destination`) and, in a repo, a symlinked `.claude/skills` folder. A symlinked `~/.claude/skills` at `-g` passed up to 0.32.0, was refused on 0.38.1 and 0.39.1, and passes again from 0.39.4 through 0.40.3, which write through a link the user owns (exit 0, success marker). So apm's answer flips between versions and its exit code cannot be the guard. → Keep every folder apm deploys into a real directory; a skill apm does not manage may still be a leaf symlink. Maestro refuses a linked tool folder itself before every write (#1972). Measurements: `docs/apm-behavior.md` § Install signals.
- **2026-10-24 · web/svg-use-needs-a-file-url** — Vite inlined the small logo SVG as a data URL; Chrome rendered `<use href="data:…#mark">` as an empty mark while component tests passed. → Import an external SVG referenced by `<use>` with `?no-inline` and verify the mark in a browser.
- **2026-10-14 · tooling/path-scoped-rules-load-on-touch** — A `.claude/rules` file with `paths:` loads the first time a Read *or* Write touches a matching file, with no read instruction (Claude Code 2.1.296): `app.tsx` → `comments`, `copy`, `frontend`, `design`; `app.test.tsx` adds `testing`; `deploy/apm-cli-driver.ts` → `comments`, `apm-driver`; `scripts/bootstrap.mjs` → `comments`, `scripts`. Proof is the transcript's `nested_memory` attachments, not the agent's self-report. Only files inside the session's own checkout count: in the #1427 `/implement-spec` run (2.1.300) the nine sub-agents editing their own worktrees, test files included, loaded zero rule files, while one in the parent checkout loaded five; a Read of a worktree file under the session root's `.claude/worktrees/` does load them. Codex loads none of them. → Keep the task pointers in `CODING_STANDARDS.md`; a worktree sub-agent or Codex reads the rule file whose text is missing from its context.
- **2026-10-02 · tooling/bsd-sed-needs-empty-suffix** — macOS only, where `sed` is BSD: `sed -i 's/a/b/' file` takes the script as the backup suffix and the file name as the script, failing with `undefined label`, `extra characters at the end of d command` or `unterminated substitute pattern` (three times across the #792 and #1298 sessions). → On a Mac, write `sed -i '' 's/a/b/' file`; on Windows, Git Bash has GNU `sed` and takes `sed -i` without the suffix. For a multi-line edit use the Edit tool.
- **2026-09-18 · tooling/gh-api-sends-ids-as-strings** — `gh api -f sub_issue_id=$ID` (and `…/dependencies/blocked_by`) posts a string; GitHub answers 422 `… is not of type integer`, which reads as a wrong id. → Pass ids with `-F`, taken from `gh api repos/<owner>/<repo>/issues/<n> --jq .id` (database id, never the issue number).
- **2026-09-09 · architecture/duplicated-invariant-drifts-across-sessions** — The J04 rule ("uncheckable is `unknown`, never `up-to-date`") was once authored three times in `packages/web/src/drift/`, before `drift-view-model.ts` became its one owner; stateless per-job sessions never consolidate. → Before mirroring a derivation, type or resolver, give the invariant one owner (shared type, deep module, named seam).
- **2026-09-03 · testing/coverage-project-flag-empties-the-report** — `vitest run --coverage --project <lane>` narrows the coverage root, so repo-root `coverage.include` globs match nothing: `Unknown% ( 0/0 )`, no warning (vitest 4.1.11, and still on 5.1.2). → Run `pnpm test:coverage` whole; for one lane, a throwaway root config with that single project. Capture: `docs/research/735-coverage-map.md`.
- **2026-09-01 · testing/red-needs-the-narrower-seam** — A journey test built on a real `git clone` went green before the fix (#668): git already writes the initial branch's tracking config, whatever `branch.autoSetupMerge` says (git 2.50.1). → When a new test passes before the fix, drop to the unit that owns the behaviour and build the fixture from `git init` + `remote add`; never bend the environment to force RED.
- **2026-08-09 · tooling/partial-commit-needs-add-first** — `git commit -- <paths>` on untracked paths fails `pathspec … did not match` (also on an unborn branch). → `git add -- <paths>`, then `git commit -- <paths>`; never fall back to a bare `git commit`, which sweeps up the user's staged work.
- **2026-07-28 · web/server-refusal-states-look-unreachable-in-smoke** — The remove dialog's refusal states look unverifiable without real apm. The deploy-state read is a plain lockfile parse, and `claudeSkillName` takes `virtual_path`'s basename unchecked while the removal rejects it. → Seed an entry with `virtual_path: skills/Not A Slug` for a real `invalid-name` 400; re-seed after every `pnpm smoke` start.

## Tentative

Single observations. Consider but do not auto-apply. Promote to Active on reconfirmation.

- **2027-01-01 · tooling/windows-shell-loop-per-file** — On Windows, a Bash loop that started `wc`, `cut` and `echo` for each of about 1,200 files passed the 120 s limit; one Node script did the count in 3 s (#2485). → Read many files in one Node script, or hand them all to one command.

- **2026-12-30 · tooling/windows-worktree-removal-stops-halfway** — On Windows, `git worktree remove --force` on three agent worktrees failed `Directory not empty` after more than two minutes. Git had already dropped them from `git worktree list`, but about 23,400 files stayed in each folder (#2278). → Run the removal in the background, check that the folder is gone, and clear what is left of that same folder with `rm -rf`.

- **2026-12-18 · web/write-before-its-read** — A write reaches its screen three ways: `onSuccess` returns the invalidation (the read is over before the write's own callback), fires it with `void` (the read starts after the callback), or sets the data itself (`setQueryData`, `isFetching` never turns true). Saying a landed write as soon as no read showed as running said it against the old rows and broke 20 tests (#2244). → Hold a landed write until the screen has rendered once since it landed with no read running.

- **2026-12-08 · tooling/pipe-hides-exit-code** — `pnpm lint 2>&1 | tail -15` reported exit 0 while lint failed, because a pipe returns the last command's code; the failure surfaced only when the commit gate blocked (#2171). → Read a check's exit code from an unpiped run, or start the command with `set -o pipefail;`.

- **2026-12-07 · tooling/repl-commit-reads-no-stdin** — In a REPL script, `git commit -F - < /dev/stdin` waited for input that never came: the commit hung for minutes with no output, and the next shell calls queued behind it (#2161). → Write the message to a scratch file, then run `git commit -F <file>`.

- **2026-12-06 · testing/vitest-hides-passing-test-logs** — `vitest run <file>` printed no `console.log` output from a passing test, so a measurement test showed only its pass count (vitest 5.1.1, #2065). → Add `--reporter=verbose` when a test's printed output is the point.

- **2026-11-29 · tooling/rtk-rewrites-pnpm-exec-biome** — The rtk hook rewrites `pnpm exec biome check --write` into its lint summary: it prints `Lint: No issues found`, exits 1 and writes no fix, so an `organizeImports` error stays (#1980, #1975). → Run `./node_modules/.bin/biome check --write <paths>`, then `pnpm lint`.

- **2026-11-20 · tooling/zsh-keeps-a-variable-whole** — macOS only: in a Bash call, `v="390 844"; agent-browser set viewport $v` failed `Missing arguments`: the shell is zsh, which passes `$v` as one argument. → Split it with `${=v}`, or write the arguments out.

- **2026-10-24 · tooling/commit-gate-blocks-the-whole-call** — The commit gate denies the whole Bash call, so a `git add … && git commit` that fails the gate never stages; the retry then failed `Exiting because of an unresolved conflict` while concluding a merge (#1663). → Stage in its own Bash call, then run `git commit` alone.
