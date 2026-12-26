# 2302 — How do you develop and test one Node codebase on macOS and Windows?

Researched 2026-12-26 for [#2302](https://github.com/fimoklei/maestro/issues/2302),
at `3b22b399`. Sources read that day. "Measured" means on the operator's
Windows 11 PC: Ryzen 7 2700X (8 cores, 16 threads), git 2.53.0, Vitest 5.1.2,
other programs using up to 100% of the CPU. Read those times as sizes, not
benchmarks.

## Answer

The spec's core holds: one internal path form with `/`, LF everywhere, and a
fast Windows job per pull request. TypeScript and Vite do the same.

Its git plan aims too low. Git tests are slow on Windows mainly because Maestro
starts git very often: 164 times in one test, 102 of them exact repeats.
Fewer starts help the operator's PC, CI and Windows users alike. Defender and
Dev Drive advice mostly does not apply here: this PC runs Bitdefender, and
GitHub's image already turns Defender off.

## Recommendations

| # | What | Why | Expected effect | Effort |
|---|---|---|---|---|
| 1 | Start git less: reuse answers about a fixed commit or tree within one request, then consider `git cat-file --batch-command` | 102 of 164 starts in one test repeat an earlier command | Up to 60% fewer starts in that test; also a faster product | Medium |
| 2 | Give the git lane its own `sequence.groupOrder`, and cap its workers at 8 on this PC | Above 8 parallel gits, throughput stayed level and the slowest calls took longer | Fewer time limits hit, about the same total time | Small |
| 3 | Run the full Windows suite after each merge to `main`, not weekly. Add one macOS job there | Runners are free for public repositories; a weekly red covers a week of merges | A break points to one or a few merges | Small |
| 4 | Resolve real paths with the native `realpath` at the edges, and add drive-relative, short-name and mapped-drive cases to the path tests | Changing separators does not fix letter case or `RUNNER~1` | No duplicate repositories; no failures that only CI shows | Small |
| 5 | Pin Node on both machines with one version manager, and replace Corepack before Node 26 | `.nvmrc` alone enforces nothing on Windows; Node 25 and later ship without Corepack | Same versions; no surprise at the next upgrade | Small |

Try a Dev Drive or a Bitdefender exception only after 1 and 2, with a timing
before and after.

## Evidence

### 1. Paths

- Node accepts `/` and `\` on Windows, but its `path` methods
  [only add `\`](https://nodejs.org/docs/latest-v24.x/api/path.html#pathsep).
  Windows itself [converts `/` to `\`](https://learn.microsoft.com/en-us/windows/win32/fileio/maximum-file-path-limitation),
  except after the `\\?\` prefix.
- `path.posix` cannot replace the module. Measured: `posix.isAbsolute("C:/x")`
  is false, and `posix.normalize("//srv/s/x")` loses a slash, which breaks a
  network path. Vite's
  [`normalizePath`](https://github.com/vitejs/vite/blob/main/packages/vite/src/node/utils.ts)
  uses that function, so do not copy it for network paths.
- `C:foo` is [relative to the current folder of drive C](https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#fully-qualified-vs-relative-paths).
  The spec does not say what `fromSystem` does with `C:foo`, `\foo` or `\\?\C:\…`.
- Long paths: Node wrote a 441-character path; `git init` there failed with
  "Filename too long" (measured). Git's
  [`core.longpaths`](https://github.com/git-for-windows/git/blob/main/Documentation/config/core.adoc)
  is off by default.

How other tools do it:

| Tool | Form | Source |
|---|---|---|
| TypeScript | `/` internally; the host converts for system calls | [`tspath/path.go`](https://github.com/microsoft/typescript-go/blob/main/internal/tspath/path.go) |
| Vite | `/` through `slash` and `normalizePath` | [`shared/utils.ts`](https://github.com/vitejs/vite/blob/main/packages/vite/src/shared/utils.ts), [`node/utils.ts`](https://github.com/vitejs/vite/blob/main/packages/vite/src/node/utils.ts) |
| pnpm | `/` in lockfile specifiers | [`local-spec/src/lib.rs`](https://github.com/pnpm/pnpm/blob/main/pnpm/crates/local-spec/src/lib.rs) |
| Biome | `normalize_path` only resolves `.` and `..`; no `/` form found | [`biome_fs/src/utils.rs`](https://github.com/biomejs/biome/blob/main/crates/biome_fs/src/utils.rs) |

**Letter case and short names.** For a lower-case path, `fs.realpathSync` kept
the lower case; `fs.realpathSync.native` and `fs/promises` `realpath` returned
the case on disk (measured). Maestro's `lenient-realpath.ts` already uses the
native form. On a mapped network drive the native form returns the network
path, which Vite maps back (`windowsMappedRealpathSync` in `node/utils.ts`).
On GitHub's runners the temp folder has been
[`C:\Users\RUNNER~1\…`](https://github.com/actions/runner-images/issues/712),
called "by design" in 2020, so text comparison with a resolved path fails.

### 2. Git-heavy tests

**Starts, not work.** `server-harness-discard.test.ts` ran 932 git commands
before it was cut off at 99 s; 547 were `ls-tree` or `rev-parse`, at about
44 ms each. Its first test alone ran 164 commands, 62 of them different. The
same three reads of one fixed commit ran seven times each. This does not prove
that every repeat can go: a read of a branch may need to be fresh, a read of a
commit ID does not. [`cat-file --batch-command`](https://git-scm.com/docs/git-cat-file)
answers many object reads from one process.

**A push is the dearest command.** Ten pushes took 8.3 s, about 825 ms each.
Git starts the receiving side
[through a shell](https://github.com/git/git/blob/master/run-command.c), and
one local push started at least six more processes (traced). Reusing a prepared
repository may save more here than on the Mac, where
[1093](1093-git-lane-cost.md) left it out.

**Launcher.** `cmd\git.exe` is a
[small program that starts the real git](https://github.com/git-for-windows/MINGW-packages/blob/main/mingw-w64-git/git-wrapper.c).
Measured: 68–78 ms through it, 49–59 ms without. The git lane already skips it
through the exec-path of 1093. The product runs whichever git `PATH` finds first.

**Workers.** Vitest defaults to
[all threads minus one](https://vitest.dev/config/maxworkers), so 15 here.
Four rounds of `git rev-parse`:

| Parallel gits | Starts per second | Slowest 5% |
|---|---|---|
| 8 | 37–91 | 100–298 ms |
| 15 | 35–86 | 267–637 ms |

[1095](1095-vitest-worker-cap.md) found that a cap costs time on the Mac, so cap
only on Windows. Lanes may differ in `maxWorkers` when each has its own
[`sequence.groupOrder`](https://vitest.dev/config/sequence#sequence-grouporder).
That also stops the git lane competing with the others.

| Remedy | Developer PC | GitHub runner |
|---|---|---|
| Fewer git starts | Yes | Yes |
| Worker cap | Yes, with 16 threads | Little: 4 CPUs give 3 workers |
| Split over jobs | No | Yes; git itself uses [10 Windows jobs](https://github.com/git/git/blob/master/.github/workflows/main.yml) |
| Defender settings | No: Bitdefender is active, Defender is stopped (measured) | No: [the image turns off real-time scanning](https://github.com/actions/runner-images/blob/main/images/windows/scripts/build/Configure-WindowsDefender.ps1) |
| Dev Drive performance mode | No: it [needs Defender as the main antivirus](https://learn.microsoft.com/en-us/defender-endpoint/microsoft-defender-endpoint-antivirus-performance-mode) | No |
| Dev Drive itself | Unknown. Microsoft claims [up to 30% on builds](https://blogs.windows.com/windowsdeveloper/2023/06/01/dev-drive-performance-security-and-control-for-developers/), most for heavy file work | Tried and [reverted by 2 December 2026](https://github.com/actions/runner-images/issues/15315) |
| Temp folder on `D:` | No | Worth one test: maintainers said in 2023 that [`C:` cannot match `D:`](https://github.com/actions/runner-images/issues/8755) |
| `core.fscache` | Already on (measured) | Not checked |
| `core.fsmonitor`, untracked cache | Only for `git status` in [folders with many files](https://git-scm.com/docs/git-config#Documentation/git-config.txt-corefsmonitor) | No: `fsmonitor` would start a daemon per small test repository |

A [Bitdefender exception](https://www.bitdefender.com/consumer/support/answer/125476/)
for a test folder lowers protection, so that is the operator's choice.

### 3. CI

- Public repositories get [4 CPUs and 16 GB on Windows and Linux, and 3 CPUs (M1)
  and 7 GB on `macos-latest`](https://docs.github.com/en/actions/reference/runners/github-hosted-runners),
  free and unlimited. The Free plan runs [20 jobs at once, 5 of them on
  macOS](https://docs.github.com/en/actions/reference/limits).
- **A merge queue is not available.** A public repository needs to be
  [owned by an organization](https://github.com/github/docs/blob/main/data/reusables/gated-features/merge-queue.md);
  this one belongs to a personal account (`gh api`).
- **Schedules are weak.** They can be delayed or dropped, mostly at the start of
  an hour, and [stop after 60 days without activity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
  in a public repository.
- **What others run on each pull request:** all systems on one Node version and
  the rest on Linux ([Vite](https://github.com/vitejs/vite/blob/main/.github/workflows/ci.yml));
  the main suites on Windows and one smoke job on macOS
  ([Vitest](https://github.com/vitest-dev/vitest/blob/main/.github/workflows/ci.yml)).
  npm's CI also has [a weekly run](https://github.com/npm/cli/blob/latest/.github/workflows/ci.yml).
- **Budget.** In five green runs all of CI took 87–111 s. `lint-windows` spent
  21–25 s on setup and 6–8 s on checkout in two of them; core plus integration
  tests took 24–39 s on Linux. Two minutes on Windows is plausible, not proven.
- **macOS** is not worth a place on each pull request: the operator's Mac covers
  it. It is worth one job after each merge, because work done only on Windows
  otherwise reaches `main` without a Mac run.

### 4. Two machines

- **Node.** [mise](https://github.com/jdx/mise/blob/main/docs/lang/node.md)
  runs on Windows and macOS and reads `.nvmrc` once that is switched on;
  [fnm](https://github.com/Schniz/fnm) also reads it. mise is installed here,
  but `node` comes from the plain installer (measured). pnpm can instead pin
  Node through [`devEngines.runtime`](https://pnpm.io/package_json#devenginesruntime);
  before pnpm 12 that covers scripts, not a bare `node`.
- **pnpm** already follows `packageManager` and
  [downloads that version](https://pnpm.io/settings/cli#pmonfail).
  [Corepack ships only below Node 25](https://github.com/nodejs/corepack#default-installs),
  and the CI setup action calls it. Vite uses `pnpm/setup`.
- **Scripts.** The repo's Node scripts are the right form. Node cannot
  [`execFile` a `.cmd` file](https://nodejs.org/docs/latest-v24.x/api/child_process.html#spawning-bat-and-cmd-files-on-windows)
  without a shell.
- **Links.** pnpm [falls back to junctions](https://pnpm.io/faq#does-it-work-on-windows)
  without Developer Mode. Keep its store
  [on the project's drive](https://pnpm.io/settings/store#storedir), or it copies
  instead of links.
- **Unfinished work.** Push a WIP branch: `ci.yml` starts on a pull request, not
  on a push. [Git 2.51](https://github.com/git/git/blob/master/Documentation/RelNotes/2.51.0.adoc)
  can export a stash, but the Mac had 2.50.1 in 1093.
- **WSL2 and dev containers** test Linux. Dev containers
  [do not support Windows images](https://code.visualstudio.com/docs/devcontainers/containers),
  and Microsoft [advises against mixing file systems](https://learn.microsoft.com/en-us/windows/wsl/filesystems).
  Use them at most to reproduce a Linux CI failure.

### 5. What one system lacks

The shared pattern is to test the ability, not the system name, and give the
skip a reason:

- **git** names abilities (`SYMLINKS`, `POSIXPERM`, `PIPE`)
  ([`test-lib.sh`](https://github.com/git/git/blob/master/t/test-lib.sh)). Its
  [guide](https://github.com/git/git/blob/master/t/README) says to split a test, so
  only the part that needs the ability is skipped.
- **Cargo** tries a symlink, names Developer Mode when that fails, and
  [never skips in CI](https://github.com/rust-lang/cargo/blob/master/crates/cargo-test-support/src/lib.rs).
- **Node** checks the privilege with
  [`canCreateSymLink`](https://github.com/nodejs/node/blob/main/test/common/index.js);
  **CPython** has [`skip_unless_symlink`](https://github.com/python/cpython/blob/main/Lib/test/support/os_helper.py).

Vitest offers [`test.runIf`](https://vitest.dev/api/test#test-runif). On
Windows Node can change
[only the write permission](https://nodejs.org/docs/latest-v24.x/api/fs.html#file-modes).

## What should change in spec #2302

1. **Weekly full run → after each merge.** The slow part does not block a pull
   request either way.
2. **Time limits.** The spec already prefers fewer git starts; name the repeats
   as the first target. Its 60–80 ms per start matches the launcher, which the
   git lane skips.
3. **Edges.** "Repository appears once, however its path was typed" needs the
   native `realpath`, not only `fromSystem`. So does the temp folder. File names
   that differ only in case can stay out of scope; a repository path typed in
   another case cannot.
4. **Path module.** Define drive-relative, root-relative and `\\?\` input.
5. **Developer Mode is not enough.** It is on now and Node can create a file
   symlink (measured), so count the 38 `EPERM` failures again. This PC's git has
   `core.symlinks=false`: a clone wrote a tracked symlink as a text file until
   `core.symlinks=true` was set (measured). GitHub's image
   [enables it](https://github.com/actions/runner-images/blob/main/images/windows/scripts/build/Install-Git.ps1).
6. **Early stop without symlinks.** Cargo skips locally with a message and is
   strict only in CI. The spec's stop is stricter; keep it if a complete local
   run matters more than a partial one.

Confirmed: `/` as the one form, no plain POSIX swap, LF
([pnpm does the same](https://github.com/pnpm/pnpm/blob/main/.gitattributes)),
and no development in WSL.

## Still unknown

- How long the git lane takes on a Windows runner. Run it once, split in four;
  if each part stays under two minutes, it can join the pull request.
- How much Bitdefender adds per git start, and whether a Dev Drive helps here.
- Whether tests pass with fewer repeated reads, and which reads must stay fresh.
- How the suite runs with a git lane cap: only git starts were timed.
- The cost of process creation itself. No Microsoft figure was found; Git for
  Windows explains only the
  [slow `fork` emulation](https://gitforwindows.org/windows-vs-linux-fork-and-exec-semantics)
  in its shell tools.
