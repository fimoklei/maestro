# apm fixture provenance

What produced each captured file, so a future reader can re-run it instead of
trusting it. The fixtures under **Command output** reflect the apm `ceiling`
in `apm-range.json`: `node scripts/capture-apm-fixtures.mjs` re-ran every one
on it.
Every other section names the version it was captured on. Each
Command-output fixture is in one of three states — the difference matters
when you audit one:

- **Re-captured** — the `ceiling`'s output or exit differed from the older
  capture and overwrote it, Exit cell included: every row without a mark below.

The capture script reads each command's expected exit from the Exit column.
- **New** (✚ below) — first captured on the `ceiling`.
- **Verified unchanged** (✓= below) — the `ceiling`'s output matched, so nothing
  was written and git still shows the older capture date.

The lockfiles and the `apm-spike-*` fixtures were not re-run: the
`apm-spike-833` repository is gone, and the root-package canary covers those
contracts on the `ceiling`. A 0.39.1 lockfile writes `lockfile_version: '4'` and
adds `manifest_targets` (`docs/apm-behavior.md` § Lockfile). An upgrade rewrites this header and the ✓= marks; it never appends a
version paragraph.

What the outputs *mean* lives in `docs/apm-behavior.md`; this file only
records how they were taken.

## Why provenance lives here and not in the files

`ApmCliDriver` greps this text after whitespace-normalizing and lowercasing it,
so a `#` comment inside a `.txt` fixture is classified as apm output, not as a
comment. A header reading "…unsafe skill destination" would make a fixture
match `LINKED_DESTINATION_PHRASES` on its own. The table-shaped fixtures have the
same problem with their row parsers. So provenance goes here, and the `.txt`
fixtures the driver or a parser reads stay byte-exact captures.

Phrases a fixture comment must never contain: `is a symlink`,
`installation failed`, `installed <n> apm dependenc`,
`authentication failed`, `no token available`, `uninstall complete`,
`not found in apm.yml`, `unsafe skill destination`, `refusing deployment
through a symlinked path component`, `uninstall stopped`.

## Capture conditions common to all

- Non-TTY (redirected to a file), so Rich renders without colour.
- `HOME` redirected to a throwaway sandbox for every run, **`realpath`ed**: a
  symlink component in `HOME` makes a 0.29.0 `-g` install deploy nothing
  (`docs/apm-behavior.md` § Global scope). No `-g` command ever ran against the
  real home (`LEARNINGS.md`).
- The operator's home is replaced by `/Users/dev` after capture, including its
  dash-encoded form in sandbox paths (`-Users-dev-`). Nothing else is edited.
- No credentials: the script unsets `GITHUB_APM_PAT`, `GITHUB_TOKEN` and
  `GH_TOKEN` and sets `GIT_TERMINAL_PROMPT=0` for every run; the `HOME` redirect
  strips the gh credential helper. Setup installs run auth-first
  (`APM_GITHUB_AUTH_FIRST=1`), captured commands default.
- `CI` unset: with it set, a bare `apm install` over an existing lockfile runs as
  `--frozen` (`docs/apm-behavior.md` § Deploy).
- The install pre-flight probe runs **anonymously** for a public repo. When the
  IP address's unauthenticated GitHub quota is spent, every install prints an
  `[i] GitHub API rate limit hit …` line and continues. Capture install fixtures
  only when that line is absent — it is an artefact of the capturing IP
  address, not of apm's install path.
- Skill under test (`<ref>` below): `github.com/fimoklei/maestro-test-harness/skills/tdd`
  at v0.5.0 / v0.5.1 — the public test Harness at its historic tags, so these
  captures carry the old root `skills/` subpath; it needs no token. The canonical shape is `.apm/skills/<name>`
  (ADR-0021) and is what the v0.6.0 captures name.

"Streams" records what the file holds, because the driver classifies
`stdout + "\n" + stderr` for `install` and `uninstall`, but reads stdout alone
for `view` and `outdated`.

## Command output

`node scripts/capture-apm-fixtures.mjs` re-runs every row below except the
`apm-spike-941-*` ones (their repository is gone) under these conditions, and
reports per fixture whether the output is the same, differs, exits otherwise,
or was throttled. It writes to `.logs/apm-captures/`; with `--write` it also
copies each capture that differs or is new over its fixture and sets each
row's mark below. `--only <fixture>…` re-runs just the named rows.

| Fixture | Command | Conditions | Exit | Streams |
|---|---|---|---|---|
| `apm-install-ok.txt` ✓= | `apm install <ref>#v0.5.0 -t claude` | fresh `git init` repo | 0 | out+err |
| `apm-install-no-changes.txt` ✓= | `apm install github.com/fimoklei/maestro-test-harness/.apm/skills/47#v0.6.0 -t claude,codex` | `COLUMNS=200`, same ref already installed and unchanged | 0 | out+err |
| `apm-install-probes-failed.txt` ✓= | `apm install github.com/fimoklei/maestro-test-harness-missing/skills/tdd#v0.5.0 -t claude` | the repository does not exist | 1 | out+err |
| `apm-install-symlink-refused.txt` ✓= | `apm install <ref>#v0.5.1 -g -t claude` | sandbox `~/.claude/skills/tdd` pre-created as a symlink to a real folder | 1 | out+err |
| `apm-install-tool-folder-linked-global.txt` ✓= | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill tdd -g -t claude` | `COLUMNS=200`, neutral cwd, sandbox `~/.claude/skills` a symlink to `~/real-skills` | 0 | out+err |
| `apm-install-tool-folder-linked-repo.txt` ✓= | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill tdd -t claude,codex` | `COLUMNS=200`, repo `.claude/skills` a symlink to `~/real-skills` outside the repo | 1 | out+err |
| `apm-uninstall-tool-folder-linked.txt` ✓= | `apm uninstall github.com/fimoklei/maestro-test-harness#v0.6.0` | `COLUMNS=200`, after installing `--skill tdd -t claude,codex` and moving `.claude/skills` to `~/real-skills` behind a symlink | 1 | out+err |
| `apm-install-narrowed.txt` ✓= | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill 47 -t claude,codex` | `COLUMNS=200`, after installing `--skill 47 --skill tdd` and deleting `- tdd` from `skills:` | 0 | out+err |
| `apm-install-unknown-skill.txt` ✓= | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill 47 --skill no-such-skill -t claude,codex` | `COLUMNS=200`, fresh `git init` repo | 1 | out+err |
| `apm-install-unmanaged-conflict.txt` ✓= | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill 47 --skill caveman -t claude,codex` | `COLUMNS=200`, hand-made `.claude/skills/caveman/SKILL.md` | 1 | out+err |
| `apm-install-unmanaged-conflict-other-tool.txt` ✓= | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill 47 --skill caveman -t claude,codex` | `COLUMNS=200`, after installing `--skill 47 --skill caveman -t claude` and hand-making `.agents/skills/caveman/SKILL.md` | 1 | out+err |
| `apm-view-versions.txt` ✓= | `apm view fimoklei/maestro-test-harness versions` | no credentials | 0 | out |
| `apm-view-auth-failed.txt` ✓= | `apm view fimoklei/maestro-test-harness-missing versions` | the repository does not exist, which apm reports as an authentication failure | 1 | err |
| `apm-outdated-could-not-check.txt` ✓= | `apm outdated` | `COLUMNS=200`, after installing `github.com/fimoklei/maestro-test-harness/skills/tdd#v0.5.0` and renaming the repository to `fimoklei/maestro-test-harness-missing` in `apm.yml` and `apm.lock.yaml` | 0 | out |
| `apm-outdated-global.txt` ✓= | `apm outdated -g` | `COLUMNS=200`, global install pinned at v0.5.0 | 0 | out |
| `apm-outdated-global-uptodate.txt` ✓= | `apm outdated -g` | `COLUMNS=200`, global install of `.apm/skills/tdd` at the latest tag (v0.6.0) | 0 | out |
| `apm-update-noop.txt` ✓= | `apm update -y -t claude,codex` | `COLUMNS=120`, repo pinned at v0.5.0 while v0.5.1 exists | 0 | out+err |
| `apm-targets-claude.json` ✓= | `apm targets --json` | repo containing `.claude/` only | 0 | out |
| `apm-uninstall-dry-run.txt` ✓= | `apm uninstall --dry-run -v <ref>#v0.5.1` | repo holding two deps at `-t claude,codex` | 0 | out+err |
| `apm-uninstall-ok.txt` ✓= | `apm uninstall -v <ref>#v0.5.1` | same repo, removes one of the two deps | 0 | out+err |
| `apm-uninstall-not-found.txt` ✓= | `apm uninstall <ref>#v0.5.1` | same repo, package already gone | 1 | out+err |
| `apm-spike-941-step1-project.txt` | `apm install github.com/fimoklei/apm-spike-833#v2.0.0 --skill alpha --skill beta --skill gamma --skill delta --skill zeta -t claude,codex` | fresh `git init` repo, no credentials (#941) | 0 | out+err |
| `apm-spike-941-step1-global.txt` | same, `-g`, from a neutral cwd | sandbox `HOME` | 0 | out+err |
| `apm-spike-941-step2-narrow-project.txt` | `skills:` written to four, then `apm install <ref>#v2.0.0 --skill alpha --skill beta --skill gamma --skill zeta -t claude,codex` | five installed before | 0 | out+err |
| `apm-spike-941-step2-narrow-global.txt` | same, `-g` | five installed before | 0 | out+err |
| `apm-spike-941-step3-edited-drop-project.txt` | as step 2 | `.claude/skills/delta/SKILL.md` edited before the narrow | 0 | out+err |
| `apm-spike-941-step3-edited-drop-global.txt` | as step 2, `-g` | same edit under `HOME` | 0 | out+err |
| `apm-spike-941-step3b-second-install.txt` | as step 2, again | edited `delta` copy still on disk | 0 | out+err |
| `apm-spike-941-step3c-after-manual-delete.txt` | as step 2, again | edited `delta` copy deleted by hand | 0 | out+err |
| `apm-spike-941-step3d-narrow-again.txt` | as step 2 | after: kept-edited narrow, manual delete, reinstall of five | 0 | out+err |
| `apm-spike-941-step4-fail-project.txt` | as step 2 | `.claude/skills/gamma` 555, its `SKILL.md` 444 | 0 | out+err |
| `apm-spike-941-step4b-fail-project.txt` | as step 2 | `.claude/skills` 555 | 0 | out+err |
| `apm-spike-941-step4b-retry-project.txt` | as step 2 | after `chmod 755 .claude/skills` | 0 | out+err |
| `apm-spike-941-step4b-fail-global.txt` | as step 2, `-g` | `~/.claude/skills` 555 | 0 | out+err |
| `apm-spike-941-step4b-retry-global.txt` | as step 2, `-g` | after `chmod 755` | 0 | out+err |
| `apm-spike-941-step5-exact-list-v3.txt` | `skills:` written to `alpha beta gamma delta`, then `apm install <ref>#v3.0.0 --skill alpha --skill beta --skill gamma --skill delta -t claude,codex` | four at v2.0.0 before | 0 | out+err |
| `apm-spike-941-step5-control-v3-bare.txt` | `ref:` edited to `v3.0.0`, `apm install -t claude,codex` | `skills:` still names `epsilon` from a v1.0.0 install | 0 | out+err |
| `apm-spike-941-step5-control-v3-cli-stale.txt` | `apm install <ref>#v3.0.0 --skill alpha --skill beta --skill gamma --skill delta -t claude,codex` | `skills:` still names `epsilon` | 0 | out+err |
| `apm-spike-941-step6-install-cli.txt` | `apm install <ref>#v2.0.0 --skill alpha --skill beta --skill gamma -t claude,codex` | `apm.yml` = `apm.yml.spike-941-step6-after-writer.yaml` | 0 | out+err |
| `apm-spike-941-step6-install-bare.txt` | `apm install -t claude,codex` | same manifest, second (local-path) dependency present | 0 | out+err |
| `apm-uninstall-retained.txt` ✓= | `apm uninstall -v <ref>#v0.5.1` | same repo, `.claude/skills/tdd/SKILL.md` edited before the call | 1 | out+err |
| `apm-uninstall-global-ok.txt` ✓= | `apm uninstall -g -v <ref>#v0.5.1` | neutral cwd, global install at `-t claude,codex` beside an unrelated skill | 0 | out+err |
| `apm-uninstall-claude-config-dir.txt` ✓= | `apm uninstall microsoft/apm-sample-package#v1.0.0 -g` | neutral cwd, `CLAUDE_CONFIG_DIR=$HOME/.claude-work` for the install and the uninstall (#1947) | 0 | out+err |
| `apm-uninstall-selected-profile-only.txt` ✓= | `apm uninstall microsoft/apm-sample-package#v1.0.0 -g` | neutral cwd, installed once without and once with `CLAUDE_CONFIG_DIR=$HOME/.claude-work`; the uninstall with it set | 0 | out+err |
| `apm-uninstall-selected-profile-retry.txt` ✓= | `apm uninstall microsoft/apm-sample-package#v1.0.0 -g` | same sandbox, right after the row above, with `CLAUDE_CONFIG_DIR` unset (#1973) | 0 | out+err |
| `apm-uninstall-selected-profile-only-reverse.txt` ✓= | `apm uninstall microsoft/apm-sample-package#v1.0.0 -g` | neutral cwd, installed once with and once without `CLAUDE_CONFIG_DIR=$HOME/.claude-work`; the uninstall with it unset (#1973) | 0 | out+err |
| `apm-uninstall-selected-profile-retry-reverse.txt` ✓= | `apm uninstall microsoft/apm-sample-package#v1.0.0 -g` | same sandbox, right after the row above, with `CLAUDE_CONFIG_DIR=$HOME/.claude-work` (#1973) | 0 | out+err |
| `apm-install-receipt-refused-global.txt` ✚ | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill 47 --skill tdd -g -t claude,codex` | `COLUMNS=200`, neutral cwd, the same install run first, one line added to `.claude/skills/tdd/SKILL.md` and 1 added to the second number of `root_identity` in the deployment receipt (#2474) | 1 | out+err |
| `apm-install-receipt-refused-repo.txt` ✚ | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill 47 --skill tdd -t claude,codex` | `COLUMNS=200`, the same install run first, one line added to `.claude/skills/tdd/SKILL.md` and 1 added to the second number of `root_identity` in the deployment receipt (#2474) | 1 | out+err |
| `apm-install-lockfile-upgraded.txt` ✓= | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill 47 -g -t claude,codex` | by hand, not in the script: neutral cwd, `COLUMNS=200`, the same install run first with apm 0.32.0 | 0 | out+err |

The five uninstall fixtures came from one scripted run against a throwaway
sandbox, `COLUMNS=200`, no token in the environment — uninstall needs neither
network nor credentials. Two lines in them are **not** stable across a
re-capture and nothing may key on them: `[*] Updated … apm.yml` may carry the
capture sandbox's path, and `[i] Cleaned <n> stale deployed paths` counts what
that run deleted (`docs/apm-behavior.md` § Remove).

✓= marks a **verified unchanged** fixture (see the top of this file): re-run on
the `ceiling`, output identical, file untouched.

`COLUMNS=200` matches `WIDE_COLUMNS` in `apm-cli-driver.ts` — the width
production actually sets, so the fixture wraps the way the parser will see it.

## Lockfiles

Each is the `apm.lock.yaml` written by the install named below — copied
verbatim (the two `tag-pinned` files and `global-single-tool` 2026-11-29, apm
0.29.0 via `uvx --from apm-cli==0.29.0`, anonymous); the YAML body is never hand-edited. Per-repo lockfiles come from the
repo root; global ones from `<sandbox HOME>/.apm/`. One,
`apm.lock.global-single-tool.yaml`, carries an added `#` comment header, because
it is otherwise indistinguishable from its per-repo twin (below). That is safe
where it would not be in a `.txt` fixture: a lockfile is read by a YAML parser,
which drops comments, not by the raw-text greps the section above is about.
`server-global-deploy-state.test.ts` parses this file and is unaffected.

| Fixture | Install |
|---|---|
| `apm.lock.tag-pinned.yaml` | `apm install <ref>#v0.5.0 -t claude` (per-repo) |
| `apm.lock.tag-pinned-v0.5.1.yaml` | `apm install <ref>#v0.5.1 -t claude` (per-repo) |
| `apm.lock.global-two-tool.yaml` | `apm install <ref>#v0.5.1 -g -t claude,codex` |
| `apm.lock.global-single-tool.yaml` | `apm install <ref>#v0.5.1 -g -t claude` |
| `apm.lock.global-claude-config-dir-inside-home.yaml` | `CLAUDE_CONFIG_DIR=$HOME/.claude-work apm install github.com/fimoklei/maestro-test-harness/.apm/skills/tdd#v0.6.0 -g -t claude,codex` (apm 0.32.0) |
| `apm.lock.global-claude-config-dir-outside-home.yaml` | the same with `CLAUDE_CONFIG_DIR` outside `$HOME`; the captured folder is replaced by `/claude-config-dir` |
| `apm.lock.spike-941-step3-kept-edited.yaml` | step 3 narrow over an edited `delta` copy (per-repo) — the kept file stays owned |
| `apm.lock.spike-941-step3d-phantom.yaml` | step 3d narrow (per-repo) — `.agents/skills/delta` rows with no file on disk |
| `apm.lock.spike-941-step4b-fail.yaml` | step 4b narrow with `.claude/skills` read-only (per-repo) — the dir row retained |
| `apm.lock.0.32.0-global-tdd.yaml` | `apm install github.com/fimoklei/maestro-test-harness#v0.6.0 --skill tdd -g -t claude` (apm 0.32.0 via `uvx --from apm-cli==0.32.0`, sandbox `HOME`, neutral cwd, `lockfile_version: '1'`); `apm-edited-copy-canary.test.ts` seeds it beside `apm.yml.0.32.0-global-tdd.yaml`, the manifest of the same install with its sandbox name replaced by `dev` |

Two manifests sit beside them for #941 step 6: `apm.yml.spike-941-step6-before.yaml`
(hand-edited: a `#` line above the Harness entry, an inline comment on a list
item, a second local-path dependency) and `apm.yml.spike-941-step6-after-writer.yaml`
(the same file after the `skills:` writer prototype ran; see
`docs/research/941-narrowing-spike.md`).

Three facts worth knowing before reading them, all written up in
`docs/apm-behavior.md` § Lockfile: the `deployments:` rows record
`scope: project` even for a `-g` install, so `scope` does not distinguish global
from per-repo; `apm.lock.global-single-tool.yaml` carries the same payload as
`apm.lock.tag-pinned-v0.5.1.yaml` — identical apart from `generated_at` and the
comment header noted above — because a single-tool global install and a
single-tool per-repo install produce the same relative paths; and on 0.29.0 the
`.agents/…` rows carry `target: agents`, the deploy root, where 0.26.0 wrote the
tool name `codex`.

## Native-model spike (#929)

Captured 2026-09-11 on apm 0.29.0 by `docs/research/929-native-model-spike.md`
against the throwaway root package `github.com/fimoklei/apm-spike-833`
(`apm.yml` + `includes: auto` + six skills under `.apm/skills/`, tags
`v1.0.0` and `v2.0.0`; v2 changes `beta` and `gamma`, adds `eta`, deletes
`epsilon`). Conditions common to all: `COLUMNS=200`, `NO_COLOR=1`, sandbox
`HOME` (`realpath`ed), **no credentials at all** (`GITHUB_TOKEN`, `GH_TOKEN`,
`GITHUB_APM_PAT` unset; the repository is public), no rate-limit line in any
capture. `FIVE` below is `--skill alpha --skill beta --skill gamma --skill
delta --skill epsilon`; `FOUR` drops `epsilon`. "ref edit" means the
`ref: v1.0.0` line in the manifest was changed to `v2.0.0` by hand before a
bare install. Global runs used `-t claude,codex` from a neutral cwd.

The two `apm-0.39.1-install-receipt-refused-*` files are the captures of the two
`apm-install-receipt-refused-*` rows that CI's gate took on apm 0.39.1 on Linux
(run 53317215007, 2027-01-02). That version words the refusal differently. The
capture script does not re-run them under these names.

`apm-spike-833-view-versions.txt` opens with the two-line
`A new version of APM is available` banner: the update check prints it to
**stdout** on the first apm command of a sandbox and caches the check in
`~/.cache/apm/last_version_check`. It is a true capture, kept so the versions
parser is exercised against it.

| Fixture | Command | Conditions | Exit | Streams |
|---|---|---|---|---|
| `apm-spike-833-view-versions.txt` ✓= | `apm view fimoklei/apm-spike-833 versions` | first command in a fresh sandbox | 0 | out |
| `apm-spike-833-step1-project.txt` ✓= | `apm install <ref>#v1.0.0 FIVE -t claude` | fresh `git init` repo | 0 | out+err |
| `apm-spike-833-step1-global.txt` ✓= | `apm install <ref>#v1.0.0 FIVE -g -t claude,codex` | empty sandbox home | 0 | out+err |
| `apm-spike-833-step2-project-cli.txt` ✓= | `apm install <ref>#v2.0.0 FIVE -t claude` | after step 1 project | 1 | out+err |
| `apm-spike-833-step2-project-bare.txt` ✓= | `apm install -t claude` | after step 1 project, ref edit, `epsilon` still in `skills:` | 0 | out+err |
| `apm-spike-833-step2c-cli-four.txt` ✓= | `apm install <ref>#v2.0.0 FOUR -t claude` | fresh repo after a v1 `FIVE` install | 0 | out+err |
| `apm-spike-833-step2-global-cli.txt` ✓= | `apm install <ref>#v2.0.0 FIVE -g -t claude,codex` | after step 1 global | 1 | out+err |
| `apm-spike-833-step2-global-bare.txt` ✓= | `apm install -g -t claude,codex` | after step 1 global, ref edit | 0 | out+err |
| `apm-spike-833-step2-global-bare-verbose.txt` ✓= | `apm install -g -t claude,codex --verbose` | same state, second sandbox | 0 | out+err |
| `apm-spike-833-step3-narrow.txt` ✓= | `apm install -t claude` | after step 2 project bare, `- delta` removed from `skills:` | 0 | out+err |
| `apm-spike-833-step3-narrow-global.txt` ✓= | `apm install -g -t claude,codex` | after step 2 global bare, `- delta` removed | 0 | out+err |
| `apm-spike-833-step4-bare.txt` ✓= | `apm install -t claude` | v1 `FOUR` install, `beta`/`gamma` copies overwritten with v2 content, ref edit | 0 | out+err |
| `apm-spike-833-step4c-same-ref.txt` ✓= | `apm install -t claude` | v1 `FOUR` install, `beta` copy overwritten, ref unchanged | 0 | out+err |
| `apm-spike-833-same-ref-clean-reinstall.txt` ✓= | `apm install -t claude` | v1 `FIVE` install, nothing touched | 0 | out+err |
| `apm-spike-833-step5-fail.txt` ✓= | `apm install -t claude` | v1 `FOUR` install, `.claude/skills/gamma` `chmod 555` and its `SKILL.md` `chmod 444`, ref edit | 1 | out+err |
| `apm-spike-833-step5-retry.txt` ✓= | `apm install -t claude` | same repo, permissions restored | 0 | out+err |
| `apm-spike-833-step6-outdated-project.txt` ✓= | `apm outdated` | after step 1 project (v1 pinned, v2 exists) | 0 | out |
| `apm-spike-833-step6-outdated-global.txt` ✓= | `apm outdated -g` | after step 1 global | 0 | out |
| `apm-spike-833-step6-outdated-project-v2.txt` ✓= | `apm outdated` | after step 3 (v2 pinned) | 0 | out |
| `apm-spike-833-step6-uninstall-project.txt` ✓= | `apm uninstall <ref>#v2.0.0` | after step 3 project | 0 | out+err |
| `apm-spike-833-step6-uninstall-global.txt` ✓= | `apm uninstall -g <ref>#v2.0.0` | after step 3 global, neutral cwd | 0 | out+err |

Lockfiles from the same run, copied verbatim:

| Fixture | Install |
|---|---|
| `apm.lock.spike-833-v1-global-two-tool.yaml` | step 1 global — five skills, `skill_subset`, `.agents/…` rows carry `target: codex` |
| `apm.lock.spike-833-v2-project.yaml` | step 2 project bare — four skills on disk while `skill_subset` still lists `epsilon` |

## Root-package canary (#957)

Captured 2026-11-29 on apm 0.29.0 via `uvx --from apm-cli==0.29.0`, against
`github.com/fimoklei/maestro-test-harness` at `v0.6.0`. Sandbox `HOME`
(`realpath`ed), anonymous, no rate-limit line in any capture, no `COLUMNS`.
`<root>` = `github.com/fimoklei/maestro-test-harness#v0.6.0`, `<foreign>` =
`github.com/fimoklei/maestro-test-harness/.apm/skills/tdd#v0.6.0`. Project runs
used a fresh `git init` repo with a hand-placed `.claude/skills/handmade/SKILL.md`;
`apm-957-uninstall-root-retained.txt` and `apm-957-no-skills-field.txt` each
had their own repo after a two-skill install. Global runs used
`-g -t claude,codex` from a scratch cwd inside the sandbox.
`tests/integration/apm-root-package-canary.test.ts` re-runs the same sequence.

| Fixture | Command | Conditions | Exit | Streams |
|---|---|---|---|---|
| `apm-957-root-install-project.txt` | `apm install <root> --skill prototype --skill caveman -t claude` | fresh repo | 0 | out+err |
| `apm-957-narrow-project.txt` | `apm install <root> --skill prototype -t claude` | `skills:` written down to `prototype`, `<foreign>` installed beside it | 0 | out+err |
| `apm-957-empty-skills-bare.txt` | `apm install -t claude` | `skills: []` written under the root entry | 1 | out+err |
| `apm-957-empty-skills-cli.txt` | `apm install <root> -t claude` | same manifest | 1 | out+err |
| `apm-957-no-skills-field.txt` | `apm install -t claude` | `skills:` key deleted — the whole bundle installs | 0 | out+err |
| `apm-957-uninstall-root-project.txt` | `apm uninstall <root>` | after the narrow, `<foreign>` and the hand-placed skill present | 0 | out+err |
| `apm-957-uninstall-root-retained.txt` | `apm uninstall <root>` | two-skill Selection, `.claude/skills/caveman/SKILL.md` edited | 1 | out+err |
| `apm-957-root-install-global.txt` | `apm install <root> --skill prototype --skill caveman -g -t claude,codex` | empty sandbox home | 0 | out+err |
| `apm-957-narrow-global.txt` | `apm install <root> --skill prototype -g -t claude,codex` | as the project narrow, at `-g` | 0 | out+err |
| `apm-957-empty-skills-global.txt` | `apm install -g -t claude,codex` | `skills: []` in `~/.apm/apm.yml` | 1 | out+err |
| `apm-957-uninstall-root-global.txt` | `apm uninstall -g <root>` | after the global narrow | 0 | out+err |

Two files from the same run, copied verbatim:

| Fixture | State |
|---|---|
| `apm.lock.957-root-selection-project.yaml` | the first project install — one `package_type: apm_package` entry, `skill_subset` holding the exact Selection sorted |
| `apm.yml.957-narrowed-with-foreign.yaml` | after the project narrow — the root entry with a one-name `skills:` list beside the bare-string foreign dependency |

## One install carrying a bulk deploy (#1039)

Captured 2026-11-29 on apm 0.29.0 via `uvx --from apm-cli==0.29.0`, per repo,
each run in a fresh `git init` folder under a sandbox `HOME` (`realpath`ed),
anonymous, no rate-limit line in any capture, no `COLUMNS`. `<ref>` is
`github.com/fimoklei/maestro-test-harness#v0.6.0`. What they
mean is in `docs/apm-behavior.md` § A batch install.
`apm-1039-batch-symlink-skipped.txt` opens with the update banner described
above.

| Fixture | Command | Conditions | Exit | Streams |
|---|---|---|---|---|
| `apm-1039-batch-ok.txt` | `apm install <ref> --skill 47 --skill tdd --skill caveman -t claude,codex` | empty repo | 0 | out+err |
| `apm-1039-batch-symlink-skipped.txt` | same | `.claude/skills/caveman` pre-created as a symlink to an empty folder | 0 | out+err |
| `apm-1039-batch-unknown-skill.txt` | `apm install <ref> --skill 47 --skill tdd --skill no-such-skill -t claude,codex` | empty repo | 1 | out+err |
| `apm-1039-batch-unknown-skill-over-selection.txt` | same | `47` installed first; `skills:` then written to all three names, sorted | 1 | out+err |

`apm.lock.1039-batch-symlink-skipped.yaml` is the lockfile the symlink run
wrote: `skill_subset` names `caveman`, `deployed_files` holds no
`.claude/skills/caveman` row. `apm.yml.1039-failed-batch-kept.yaml` is the
manifest after the failed run over a Selection: the three names written before
the install are still there.

## A global update over a symlinked leaf (#1217)

Captured 2026-09-27 on apm 0.29.0, global, each case in its own sandbox
`HOME` (`realpath`ed) with cwd `$HOME/work`, `GITHUB_TOKEN` and
`GITHUB_APM_PAT` from `gh auth token`, no rate-limit line in either update
capture, no `COLUMNS`. `<root>` is `github.com/fimoklei/harness`, `<sel>` is
`--skill workflow-commit --skill workflow-ship`. Each link is
`.claude/skills/<name>` → `../../.agents/skills/<name>`, made with `ln -s`.
What they mean is in `docs/apm-behavior.md` § Update.

| Fixture | Command | Conditions | Exit | Streams |
|---|---|---|---|---|
| `apm-1217-update-over-owned-link.txt` ✓= | `apm install <root>#v0.4.1 <sel> -g -t claude,codex` | `apm install <root>#v0.3.5 <sel> -g -t claude,codex`, then both `.claude/skills` folders replaced by links | 1 | out+err |
| `apm-1217-update-over-unowned-link.txt` ✓= | same | `apm install <root>#v0.3.5 <sel> -g -t codex`, links created, then the same install with `-t claude,codex` | 0 | out+err |

`links-1217-*.txt` are assembled, not verbatim, and
have no reader: `## before` / `## after` headings over, per case, `stat -f '%HT %N%SY'` of every entry under
`.claude/skills` and `.agents/skills` plus `shasum -a 256` of each `SKILL.md`,
taken from `$HOME` before and after the update (`stat`, not `ls -la`, so no
owner or date lands in the file). `apm.lock.1217-owned-link.yaml`
is the lockfile before the owned update; it is byte-identical afterwards.
`apm.lock.1217-unowned-link-before.yaml` and `-after.yaml` bracket the
unowned update; neither holds a `.claude/skills` row.

## A global update narrowed to one tool (#1799)

Captured 2026-11-06 on apm 0.32.0, global, in a sandbox `HOME` (`realpath`ed)
with cwd `$HOME/work`, `COLUMNS=200`, `NO_COLOR=1`, `GITHUB_TOKEN` and
`GITHUB_APM_PAT` from `gh auth token`. The Harness is the fixture Harness
(`tests/fixtures/fixture-harness`, built with `buildFixtureHarness` and
published up to v2.0.0), reached through `fixtureRedirectEnv`. `<sel>` is
`--skill code-review --skill commit-message`.

1. `apm install github.com/fimoklei/maestro-fixture-harness#v1.0.0 <sel> -g -t claude,codex`, exit 0.
2. `apm install github.com/fimoklei/maestro-fixture-harness#v2.0.0 <sel> -g -t claude`, exit 0.

`apm.lock.1799-narrowed-global.yaml` is the lockfile after step 2, copied
verbatim. `resolved_ref` reads `v2.0.0`, yet the `.agents/skills` hashes are
still those of the v1.0.0 copies, which stay on disk: `code-review` equals the
committed `v1.0.0` and `v1.1.0` files, `commit-message` the `v1.0.0` file.
Every recorded hash equals a committed fixture file's sha256.
