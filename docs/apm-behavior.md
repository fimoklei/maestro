# apm behavior — observed reference (Maestro)

How `apm` actually behaves, captured by running it or reading its source —
never guessed (the trap in `LEARNINGS.md`). The apm versions live in
`apm-range.json`, the only place they are written (issues #772–#775 for the
method):

- **Command-backed claims** were re-run on its `ceiling`.
- **Source-read claims** were read against its `sourceRead`. An automatic
  bump moves only the `ceiling`; `sourceRead` moves when a person or agent
  re-reads the named functions.
- Maestro supports apm from its `floor` to its `ceiling`; bootstrap warns
  outside that range.

On an apm upgrade it is re-verified and rewritten section by section per
`docs/agents/apm-upgrade.md` — sections are replaced, never appended to with
version deltas; `git log` on this file is the version history.

The last re-run (apm 0.40.3, by the apm agent): CI re-captured every fixture
captured by a single command, and the apm source was diffed from 0.40.0 to
0.40.3 for every "(source)" claim. The agent ran no command: no hand
measurement was re-run, and a claim dated on 0.39.1 or earlier with no fixture
still reads as that version's measurement. The sections that rest on the retired
`apm-spike-833` repository (mid-install failure) were **not** re-run byte for
byte; the root-package canary covers their contracts on the `ceiling`, and
their measurements still read as 0.29.0's.

Two grades of evidence back these claims, and they re-verify differently:

- **Re-run as a command** — backed by a fixture in `tests/fixtures/` (every
  capture command is in its `README.md`) and/or a real-apm test lane.
- **Read against the apm source** — no command proves them; marked
  "(source)" inline. Re-read the named functions instead of re-running an
  install.

What Maestro *decided* about any of this lives in ADRs (0001, 0003, 0011,
0013, 0014), not here. The imperatives an agent must follow when driving apm
live in `.claude/rules/apm-driver.md`. Measure against the public canary
Harness `fimoklei/maestro-test-harness`, which installs without a token;
`fimoklei/harness` is the operator's private, live one.

## Deploy — `apm install`

`apm install <REF> -t <tools>`, cwd = consuming repo, via `execFile` + args
array (`security.md`). apm auto-creates `apm.yml` + `apm.lock.yaml`,
materializes the skill into `.claude/skills/<name>/`, creates `apm_modules/`
and appends it to the cwd's `.gitignore`. No pre-init needed. Real git
installs need network (clone from GitHub ~3–4s; a failed partial clone
retries as a full bare clone) — keep real `apm` out of the fast test loop
(`testing.md`, canary lane only).

The first install in a consumer **persists `targets:` into `apm.yml`**
(`[i] Targets set: claude, codex (persisted to apm.yml)`). A later install
with a narrower `-t` leaves that list as it is — measured: `-g -t claude`
over a home created by `-g -t claude,codex` keeps `targets: [claude, codex]`
in `~/.apm/apm.yml`.

With `CI` set and a lockfile present, apm installs as `--frozen`
(`[i] CI is set and apm.lock.yaml exists: installing as --frozen`): a bare
`apm install -g` after a switch of `CLAUDE_CONFIG_DIR` then fails because the
lockfile does not record the new folder's files (measured on Ubuntu 24.04,
#1993). The fixture capture unsets `CI`.

### Reference grammar

The Maestro form is `github.com/<owner>/<repo>/.apm/skills/<name>#vX.Y.Z` — a
tag-pinned virtual package (owner/repo taken from the local clone's `origin`
remote, subpath `.apm/skills`, ADR-0021 §4). Most captures below were taken
against the retired root `skills/` shape at a historic tag and are left as
observed. It yields `resolved_ref` + `resolved_commit` + `content_hash` in
the lockfile. The alternatives are unusable or forbidden:

| Form | Result |
|---|---|
| Local path | `source: local`, no version, invisible to drift. Forbidden (ADR-0003). |
| Git, unpinned | `resolved_commit` only; apm warns "unpinned — add #tag". Not used. |
| `https://….git/subpath` | fails ("not accessible"). |

The shorthand's trailing `skills/<name>` is read as a virtual package only
on hosts apm knows — `github.com` (2 path segments) and `dev.azure.com` (3).
On any other host the subpath silently becomes part of the repo name, with
no error to catch:

| Ref | `virtual_path` | `repo_url` |
|---|---|---|
| `github.com/o/r/skills/tdd#v1` | `skills/tdd` | `o/r` |
| `dev.azure.com/org/proj/repo/skills/tdd#v1` | `skills/tdd` | `org/proj/repo` |
| `gitlab.com/o/r/skills/tdd#v1` | **None** | `o/r/skills/tdd` |

Re-read on 0.40.3 (source, `models/dependency/reference.py` and
`reference_support.py`, both touched by the 0.40.3 diff; `host_virtual.py`
untouched): the host gate is unchanged. apm lowercases the host and drops a
trailing dot before the gate (`dependency_host` / `bare_host`), so
`GitHub.com/o/r/skills/tdd` reads like `github.com/…`. Additions since 0.26.0
that do not reach Maestro's form:

- a GitLab heuristic that recognises `prompts/`, `instructions/`,
  `collections/` as a virtual root (never `skills/`);
- a parse-time rejection of a primitive directory (`skills`, `agents`, …)
  embedded in an explicit `ssh://` / `https://` URL, which the 0.26.0 table
  above already recorded as "cannot carry a subpath";
- since 0.40.3, `apm install <web URL>` reads the address a browser shows
  for a folder — GitHub `…/tree/<ref>/<path>`, GitLab `…/-/tree/<ref>/<path>`,
  Azure Repos `…/_git/<repo>?path=…&version=GB…` — splits it into repository,
  ref and subpath (listing the remote's refs when the split is ambiguous)
  and writes the apm.yml object form `git:` + `path:` + `ref:`
  (`reference_support.py::parse_web_source_url`,
  `install/package_resolution.py::resolve_tree_url_split`). That object
  form, the escape hatch for a host outside the gate, is now reachable from
  the CLI through such a URL. As a dependency string in `apm.yml` a web URL
  is refused, and so is a `github:` / `gitlab:` prefix. Maestro's refs never
  have `tree` or `blob` as their third path segment, so they never take
  this path;
- since 0.40.3, a ref git cannot name (`?`, a backslash, `@{`, `:`, a
  leading `+` or `-`, a trailing `.lock`) is refused before any network call
  (`reference_support.py::screen_ref`). A `vX.Y.Z` tag passes.

Maestro's response — GitHub-only origins, refused at parse time — is
ADR-0014.

### Install signals

The deploy path must not trust the exit code:

1. **Auth fails at `apm view … versions`** (the latest-tag step), exit 1 —
   never at `install`. The message goes to **stderr**, stdout stays empty.
   It carries apm's two fixed phrases, `Authentication failed` and `No token
   available`; only these classify auth-required. git's own passthrough line
   after `stderr:` varies with the machine's git credentials: on 0.40.3 with
   none it reads `fatal: could not read Username for 'https://github.com':
   terminal prompts disabled`, which carries no auth phrase (on 0.38.1 it read
   `fatal: Authentication failed for '<url>'`). Never match the passthrough or
   the env hints, and never echo the matched text (`security.md`). A nonexistent-but-authorized
   ref produces the same "all probes failed … verify the path and ref" text as
   a missing-auth install, so the install stage cannot distinguish auth from a
   typo'd ref — which is why auth is classified at `view`, where the signal
   is clean. Fixture: `apm-view-auth-failed.txt` (stderr).
2. **Success = a summary line, not the exit code.** The install summary
   (source, `core/command_logger.py`, re-read on 0.40.3) ends a run with
   exactly one of:
   `Installed <n> APM dependenc…`, `Cleaned <n> stale file(s)` (a narrowing
   that installed nothing new), `Retired <n> stale hook entr…` (new in
   0.40.3: a run whose only change was dropping hook entries a package no
   longer ships), `Updated apm.lock.yaml`, `Updated local content`, `Removed
   <n> stale MCP server(s)`, or `No changes -- install state already up to
   date`. Maestro's driver reads only the `Installed`, `Cleaned`, `Updated
   apm.lock.yaml` and `No changes` lines as success; the others, the
   hook line included, read as failure (fail-closed; Maestro drives no hook
   deploy, § Unobserved). A failed run ends with `Installation failed …` or
   `Install failed after <t>s.`; an `Installed …` line can still carry
   ` with <n> error(s)` or `; some requested packages were skipped`
   (source). Every observed failure exits 1 or prints no success line; an
   absent success line is failure, fail-closed, regardless of exit code. A
   same-ref re-deploy prints `(already in apm.yml)`, `[+] … (cached)`,
   `|-- (files unchanged)` and the `No changes` line. Since 0.40.3 an install
   may also print `[i] Cleaned <n> deployed file(s) no package in
   apm.lock.yaml claims:` (§ Lockfile, receipt cleanup); those files count
   toward the `Cleaned <n> stale file(s)` summary. Fixtures:
   `apm-install-ok.txt`, `apm-install-no-changes.txt`,
   `apm-install-narrowed.txt`, `apm-install-probes-failed.txt`,
   `apm-install-symlink-refused.txt`.

   Since 0.40.3 apm routes its own stdout and stderr through a masker that
   hides the value of each credential environment variable apm reads (eight
   characters or more) and any credential-shaped `key=value` ref
   (source, `utils/credential_rendering.py::mask_process_output`, called
   from `cli.py::main`). It cannot mask a value split across a line wrap or
   git's own output, so the driver still never echoes apm output
   (`security.md`).
3. **A linked destination: apm refuses it everywhere except a linked
   folder at `-g`.** The fixtures, all re-run on 0.40.3 (only the update
   banner, gone because no newer release existed, and the timings moved):
   - *Leaf link at `-g`* (`~/.claude/skills/<name>` → a real folder): exit 1,
     `Failed to integrate primitives from cached package: Skill destination
     <home>/.claude/skills/<name> is a symlink -- refusing to deploy` and
     `Installation failed with 1 error(s) … No install transaction changes
     were committed.` Nothing is written. Fixture:
     `apm-install-symlink-refused.txt`.
   - *Linked tool folder at `-g`* (`~/.claude/skills` → `~/real-skills`):
     **exit 0**, `1 skill(s) integrated -> .claude/skills/` and `Installed 1
     APM dependency`. apm writes the skill through the link into
     `~/real-skills`. Fixture: `apm-install-tool-folder-linked-global.txt`.
     The source (`utils/user_link_policy.py`,
     `integration/targets.py::user_scope_link_policy`, which delegates to
     `integration/user_scope_links.py::enter_user_scope_link_policy`; none
     of the three bodies touched by 0.40.3) says why: at `-g`, apm writes
     through a link the current user owns at or
     below a harness root (a dotfiles-managed `~/.claude`, or a link inside
     it), keeps the link, refuses a link someone else owns, and never
     deletes through a link. The lockfile records such a path as spelled
     (`.claude/skills/tdd/SKILL.md`), not as the link's target (source,
     `install/deployed_paths.py::user_link_relpath`); not measured.
   - *Linked tool folder in a consuming repo* (target inside or outside the
     repo): exit 1, `Refusing deployment through a symlinked path component:
     .claude/skills. Replace the symlink with a regular directory or remove
     it, then retry.`, nothing written. Project scope refuses every link.
     Fixture: `apm-install-tool-folder-linked-repo.txt`.
   - *Uninstall in a repo after `.claude/skills` became a link*: exit 1,
     `[x] Error uninstalling packages: Refusing deployment through a
     symlinked path component: .claude/skills. …`. Fixture:
     `apm-uninstall-tool-folder-linked.txt`.

   apm 0.39.1, the `floor`, refused the leaf and the `-g` tool-folder link
   with `Unsafe skill destination '<path>'; refusing deployment.` and `Install
   failed after <t>s.` (the quoted path the link's target), and stopped that
   uninstall with `Uninstall stopped: apm.lock.yaml records paths APM does
   not manage:`, one line per recorded path (2026-11-27). The driver reads
   every one of these phrases as a linked destination — `unsafe skill
   destination`, `is a symlink -- refusing to deploy` and `refusing
   deployment through a symlinked path component` on install; the last and
   `uninstall stopped: apm.lock.yaml records paths apm does not manage` on
   uninstall — and Deploy, Update and Remove name a link only when Maestro's
   own check finds one. The driver cannot see a `-g` install that went
   through a linked tool folder: it reads as success. Maestro's own check
   refuses a linked skills folder of each tool it writes to, and a linked
   skill folder, before every write (#1972), so a linked tool folder stays an
   unsupported layout. A link higher up (`~/.claude` itself) is not
   something that check looks for; apm 0.40.3 writes through it at `-g`
   (source, not measured).
   Two other linked shapes crash instead, with `Cannot translate
   PosixPath(…) to a lockfile path: path is outside the project tree … This
   is a bug -- please report it.`: a **dangling** leaf symlink, and a leaf
   symlink under a **per-repo root package**. Neither names the link; the
   driver reads them as a plain failure. Match every phrase on
   whitespace-normalized, lowercased output: Rich wraps mid-sentence and the
   wrap point moves between versions (`LEARNINGS.md` ·
   rich-wraps-phrases-mid-sentence).
4. **`-g` opens with `[i] Installing to user scope (<home>/.apm/)`**, the
   home written out in full, and no scope-support warning block.
   `[i] Skipped inactive experimental resolver for target '…'` lines may
   follow the deployed-file rows, and a per-repo uninstall outside a git
   remote prints `[!] Org policy not applied (outcome=no_git_remote, …)`.
   When a newer apm release exists, any command may open with `[!] A new
   version of APM is available: <new> (current: <installed>)` and `Run 'apm
   self-update' to update the APM CLI binary.` on stdout. The 0.40.3
   captures carry no such lines because 0.40.3 was the newest release when
   they were taken; the 0.40.0 captures opened with them. `apm list` and
   `apm discover` never run that check (source, `cli.py` `_OFFLINE_VERBS`,
   outside both 0.40.3 hunks of `cli.py`). All match none of the signal
   phrases — inert for classification.
5. **A throttled pre-flight probe prints an `[i]` line and continues.**
   The validation step probes a public repo **anonymously** before spending
   the token (source, `install/validation.py`, untouched between 0.39.4 and
   0.40.3; its throttle check also reads the response body), so an IP address whose
   unauthenticated GitHub quota is spent prints `[i] GitHub API rate limit
   hit while checking github.com; skipping the pre-flight accessibility
   probe …` on every default install and lets the download step verify
   access. The line matches no signal phrase. With no token at all, the failure then
   surfaces at the download step and carries `Authentication failed` / `No
   token available` in the *install* output — the one case where those
   phrases appear outside `view`; the driver never classifies them there.
   Measured 2026-11-27, sandbox `HOME`, token set, the anonymous quota read
   before and after each run: one default install of `skills/tdd#v0.5.0`
   spends **2** anonymous calls; the same install with
   `APM_GITHUB_AUTH_FIRST=1` spends **0** and adds one line,
   `[!] github-auth-first is enabled: git credentials will be forwarded on
   the first HTTPS attempt to github.com. …`. Each twice, same result. One
   run of `scripts/capture-apm-fixtures.mjs`, setup auth-first and captured
   commands default, spends **20** where the setup installs had a git
   credential to forward.
6. **A deployment receipt that no longer binds: the install is refused,
   exit 1.** apm keeps one receipt per target in `~/.apm/deployment-receipts`,
   for a project as well as for `-g`, named `<64 hex>.json`. Its
   `root_identity` holds the device and inode of the home or project folder.
   When that folder was recreated and a deployed file no longer holds the
   bytes apm wrote, the install ends with `Invalid local materialization
   evidence at <receipt>: the home directory|project root <path> appears to
   have been recreated (…)`, on stderr (measured 2027-01-02, 0.40.3; 0.42.0
   behaves the same, #2474). The deployed files, `apm.yml` and the lockfile
   stay as they were (measured by hash on 0.40.3).
   - *Folder recreated, every deployed file as apm wrote it*: apm repairs
     it itself. The install succeeds and rewrites the receipt for the new
     folder.
   - *The same two cases on 0.39.1*: refused with `installation binding does
     not match. Preserve local skill edits, then remove the invalid receipt
     file and retry.` (an edited file measured; source,
     `core/deployment_ledger.py::_load`: that version never repairs the
     receipt itself). From 0.40.3 the same words mean that the recorded
     path, scope or installation differs (source,
     `core/receipt_root.py::unbound_receipt_error`).
   - *Only the edited skill folder moved aside*: still refused.
   - *The receipt moved out of the folder as well*: the install succeeds and
     apm writes a new receipt. Moving the receipt is the repair; a retry
     alone never helps.
   - *`apm uninstall`* prints the same evidence as a warning, so the driver
     reads this refusal from install output only.

   The driver matches the evidence phrase together with `appears to have been
   recreated` or `installation binding does not match`, because moving the
   receipt repairs both; apm calls a receipt invalid for other reasons too, and those
   stay a plain failure. Only the file name crosses, as 64 hexadecimal
   characters and `.json`. Fixtures: `apm-install-receipt-refused-global.txt`,
   `apm-install-receipt-refused-repo.txt`, made by adding 1 to the recorded
   inode.
7. **`--trust-bin` / `--no-trust-bin` exist; nothing turns interactive.**
   No warning line appeared in any capture, because no skill under test
   carries a `bin/` payload — the warning is conditional on one
   ("Unobserved" below). Every capture ran non-TTY with no stdin and
   completed.
8. **An unknown `-t` token is an error, not a fallback** (source,
   `core/target_detection.py::_validate_canonical_v2` raises
   `UnknownTargetError`, also over target names read back from a lockfile;
   `core/target_detection.py` is untouched by 0.40.3). The known names come
   from one catalog, `core/target_catalog.py` (untouched by 0.40.3), which
   holds a stable `pi` target (Pi coding agent, included in `all`). In
   `apm.yml` `targets:`, an experimental target is accepted while its
   feature flag is on (`core/apm_yml.py::_validate_canonical`, untouched).
   Since 0.40.3 `apm targets` also lists an enabled experimental target the
   project resolves as active (`commands/targets.py`); the stable rows are
   unchanged.

### Root package and its Selection

Installing a repository *root* (`github.com/<owner>/<repo>#vX.Y.Z`, no
subpath) creates **one** dependency whose skills are chosen with `--skill
<name>`, repeated once per name. Measured 2026-09-12 and re-captured
2026-11-29 against `github.com/fimoklei/maestro-test-harness#v0.6.0`, per repo
and at `-g -t claude,codex`; `tests/integration/apm-root-package-canary.test.ts` re-runs the
whole sequence (issue #957). Captures: `apm-957-*.txt`,
`apm.lock.957-root-selection-project.yaml`,
`apm.yml.957-narrowed-with-foreign.yaml`.

- The first install persists the Selection into `apm.yml` under the one
  `git:` entry as `skills:` — **sorted**, not in the order passed — and into
  the lockfile as `skill_subset`. The entry carries `package_type:
  apm_package`, and `deployed_files` lists the selected skills only.
- **A `--skill` name is a folder name, a path, or a front-matter name
  (source, 0.40.3, `integration/skill_selection.py`, #5990).** A folder name
  or a path inside the package matches exactly and passes through. Any other
  name is matched against each skill's `SKILL.md` front-matter `name`
  (ASCII case ignored) and, when it names exactly one skill, replaced by that
  skill's folder, in what is deployed, in the lockfile and in `apm.yml`'s
  `skills:` (`install/package_resolution.py::persist_skill_selector_folders`).
  Maestro passes folder names, so its `skills:` stays as written; a name
  that matches nothing still fails the install (§ A batch install). Not
  measured.
- **Narrowing takes two steps:** write the shorter list to `skills:`, then
  install the same names as `--skill` flags (a `--skill` list alone unions
  with the persisted one, § Deploy / #929). The install lists each removed
  folder under `[i] Cleaned <n> stale deployed path(s) for <pkg>:` and ends
  with `Cleaned <n> stale file(s)` instead of the install marker; the
  dropped skill leaves disk, `deployed_files` and `skill_subset` in every
  tool root the package wrote. Fixture: `apm-install-narrowed.txt`.
- **`skills: []` is refused, not empty.** The manifest fails to parse before
  anything is touched: `Invalid APM dependency …: skills: must contain at
  least one name; remove the field to install all skills in the bundle.`,
  exit 1, no marker, files and lockfile unchanged; the CLI-ref path adds
  `apm.yml restored to its previous state`. Dropping the field instead
  installs the **whole** bundle (all four skills at that tag) and leaves no
  `skill_subset` in the lockfile. An empty Selection therefore has no
  expression: the last removal is an `apm uninstall` of the package.
- **A subpath package from the same repository is refused beside the root.**
  Installing `…/.apm/skills/tdd#v0.6.0` over the root package of the same
  repository exits 1 with `<repo> and its subdirectory package <repo>/<path>
  cannot both be declared in apm.yml … Keep only one of them.`, restores
  `apm.yml` and leaves the lockfile unchanged. A manifest that already
  holds both (a legacy per-skill entry beside the root) makes every install
  over it fail the same way: a bare `apm install -t claude` over such a
  manifest exits 1 with the same line (re-measured on 0.39.1, 2026-11-27).
- **A named uninstall of the root package is scoped.** Measured with a second
  dependency from *another* repository (`microsoft/apm-sample-package#v1.0.0`)
  and a hand-placed `.claude/skills/handmade/` beside it: the Harness entry,
  its files and its `apm_modules/` subtree go; the other dependency and the
  hand-placed directory stay — in `apm.yml`, in the lockfile and on disk, per
  repo and at `-g`. The lockfile is rewritten while another dependency
  remains; it is deleted only with the last one (§ Remove).
- **An edited copy refuses the removal before anything is deleted.** With one
  deployed file edited locally the uninstall exits 1 with no success marker;
  every file, `apm.yml` and the lockfile stay as they were (§ Remove).
- **An Unverified copy of a skill that stays fails the install once it
  differs from the release.** Measured on 0.39.1 (2026-12-02, #2041), global
  root package `v0.6.0` with `caveman` and `tdd`, `-g -t claude`,
  `caveman`'s hashes dropped from `deployed_file_hashes` (and its
  `deployments[]` `content_hash` set to null, or not: same outcome), then
  `skills:` rewritten and the same names installed. With `caveman`'s
  `SKILL.md` edited, narrowing to `caveman`, adding `prototype` and a
  same-Selection re-install all exit 1 with `Skipped
  .claude/skills/caveman/SKILL.md: no trustworthy local deployment baseline`
  and `No install transaction changes were committed.`: disk and lockfile
  stay, but the `apm.yml` already written keeps the new `skills:`. Unedited,
  the same installs succeed and record `caveman`'s hashes again. Maestro
  cannot tell the two apart, so an Unverified copy in the Selection blocks
  every write until consent sets it aside.
- **A skill the project ships itself keeps a dependency's skill of the same
  name out (source, 0.40.3, `install/deployable_source_plan.py`, #5962).**
  The local copy wins the collision and the dependency's skill is not
  deployed. For a consuming repo that is its own `.apm/skills/<name>`; at
  `-g`, `~/.apm/skills/<name>` (HOME's own top level is never local content,
  § Global scope). Maestro's read-back would then miss the skill under the
  Harness entry and report the write incomplete. Not measured.

### A batch install

One install carrying every staged name. Measured 2026-09-22 per repo against
`github.com/fimoklei/maestro-test-harness#v0.6.0` for a bulk deploy (issue #1039)
and re-measured on 0.39.1 (2026-11-27). Fixtures:
`apm-install-unknown-skill.txt`, `apm-install-unmanaged-conflict.txt`
(both re-captured on 0.40.3: only the update banner and the timing moved),
`apm-install-unmanaged-conflict-other-tool.txt`.

- **One failing name fails the whole install.** A `--skill` name the package
  does not carry: exit 1, no success line, `--skill did not match skills in
  '<repo>'. Requested: <name>. Available: …` and `Installation failed with 1
  error(s) … No install transaction changes were committed.` Nothing reaches
  disk or the lockfile, and a first install removes the `apm.yml` it created.
- **A hand-made folder with a selected name refuses the whole install.** With
  `.claude/skills/<name>/SKILL.md` present and not owned by apm, the install
  exits 1 with `Installation refused: skill '<name>' from '<repo>' … conflicts
  with unmanaged file '.claude/skills/<name>/SKILL.md'.` and writes nothing.
  apm decides per tool folder: a name recorded under `.claude/skills/` with a
  hand-made `.agents/skills/<name>/SKILL.md` refuses the same way, naming
  the `.agents` path (2026-11-28). Maestro reads a folder as hand-made when
  no lockfile entry lists a path in it under `deployed_files` and the
  pending operation did not set it aside, and refuses it before the install.
- **A symlinked leaf fails the whole install, and so does a linked tool
  folder in a repo**; at `-g` apm 0.40.3 writes through a linked tool folder
  the user owns (§ Install signals, item 3). Maestro refuses a linked
  destination before the install either way.

## Lockfile — `apm.lock.yaml`

Top level: `lockfile_version` (`'4'`), `apm_version`, `manifest_targets`
(the `targets:` list of `apm.yml`), `dependencies: []`, `deployments: []`.
A tag-pinned skill entry:

```yaml
- repo_url: fimoklei/maestro-test-harness
  name: tdd                     # the skill name
  host: github.com
  resolved_commit: <40-hex>
  resolved_ref: v0.5.1          # the human version shown in deploy-state
  version: unknown              # deliberate, path-independent (apm PR #2217)
  virtual_path: skills/tdd
  is_virtual: true
  package_type: claude_skill    # only type observed; hooks/MCP unobserved
  deployed_files:               # the dir AND every materialized file
  - .claude/skills/tdd
  - .claude/skills/tdd/SKILL.md
  deployed_file_hashes:         # per-file sha256 of content
    .claude/skills/tdd/SKILL.md: sha256:<hex>
  content_hash: sha256:<hex>
deployments:                    # one row per deployed file per deploy root
- kind: project-relative
  target: claude                # the DEPLOY ROOT (claude / agents), not a tool
  value: .claude/skills/tdd/SKILL.md   # the deployed path
  runtime: null                 # null in every observed row
  scope: project                # "user" for -g — see below
  owners:
  - fimoklei/maestro-test-harness/skills/tdd
  active_owner: fimoklei/maestro-test-harness/skills/tdd
  content_hash: sha256:<hex>
```

- Deploy-state reads `resolved_ref` (version), `virtual_path` (identity +
  name), `package_type` (primitive type) — nothing else. Its Zod schema
  ignores unknown keys, so additive shape changes are inert for the reader.
- **apm writes `lockfile_version: '4'` and adds `manifest_targets`**;
  `generated_at` stays absent (diffed against
  `apm.lock.tag-pinned-v0.5.1.yaml` and
  `apm.lock.global-claude-config-dir-inside-home.yaml`, 2026-11-25). The
  first install over an older lockfile prints `[i] Upgraded
  apm.lock.yaml to lockfile_version "4" (hash framing hardening); every
  package content_hash changes once.` and, with nothing else to do, ends
  with `Updated apm.lock.yaml` (on 0.39.1 over a 0.29.0 lockfile,
  2026-11-27). An uninstall reads an old lockfile directly. The parser reads
  none of these keys.
- **An edited copy under a version-1 lockfile fails the whole install.**
  Measured on 0.39.1 (2026-11-27), global root package installed with 0.29.0
  and with 0.32.0, one `SKILL.md` edited, then an install at a newer tag:
  exit 1, one `Skipped <file>: no trustworthy local deployment baseline.
  Move the conflicting file aside and retry. …` line per file of the
  skill, edited or not, and `Installation failed with <n> error(s) … No
  install transaction changes were committed.` `apm.yml` is restored and
  the edit stays. Without the edit the same install passes and upgrades the
  lockfile.
- **No new key for a skill install between 0.26.0 and 0.29.0.** The four
  lockfile fixtures re-captured on 0.29.0 carry the same key set as their
  0.26.0 captures (diffed 2026-09-04). apm's entry model (source,
  `deps/lockfile.py::LockedDependency`) declares optional fields a skill
  install leaves absent — `host_type`, `port`, `registry_prefix`,
  `resolved_tag`, `skill_subset`, marketplace provenance — all inert for the
  reader. Re-read on 0.40.3: helpers live in `deps/lockfile_support.py`
  (untouched) and the field registry in `deps/lockfile_fields.py`; keys apm
  does not know are carried through a rewrite, a `deployments[]` row with an
  unknown `kind` is refused, and the version written is still `'4'`. 0.40.3
  adds one optional entry key, `skill_paths` (`{skill name: folder in the
  package}`), written only when a skills repository's discovered skills
  differ from apm's older lookup (#5990); a malformed one makes the lockfile
  unreadable to apm. A row an apm before 0.40.2 keyed under a `GITHUB_HOST`
  fold (a GitHub Enterprise Server path) is re-keyed on read and written
  back once under the new key (`deps/lockfile_legacy_identity.py`, #5965);
  Maestro's Harness origin is `github.com`, so no row of its is re-keyed.
  No lockfile was re-captured. Maestro's parse needs no change: it ignores
  unknown keys.
- **A receipt cleanup removes files no entry claims (source, 0.40.3,
  `core/receipt_orphans.py`, #3188; not measured).** A complete, non-narrowed
  install deletes a file apm's own deployment receipt says it wrote here
  when no lockfile entry and no fresh deploy claims the path and the file
  still holds the bytes apm wrote; an edited one is kept and named. Only
  folders the run's targets deploy into are searched. A ghost row
  (§ Global scope) is still an entry, so its files stay claimed; a
  hand-made folder has no receipt, so it is never a candidate.
- The reader filters `package_type === "claude_skill"`; a two-tool entry
  holds multiple `deployed_files`, so a skill is surfaced once per entry,
  not once per file.
- **Four `package_type` values have been measured for a skill install**, all
  under the install command's success marker and exit 0 (2026-07-27/28,
  `docs/research/354-marketplace-as-release-gate.md`, `.../379-does-p3-exist.md`):
  `claude_skill` (a plain skill), `hybrid` (the subpath also holds an
  `apm.yml`), `marketplace_plugin` (it holds a `.claude-plugin/plugin.json`),
  and `invalid` (no `SKILL.md` — nothing is deployed and `deployments` is
  empty). Only the first is manageable as a skill. Re-measured on 0.29.0 for
  `claude_skill` only.
- `deployed_file_hashes` is a plain per-file sha256 of content — identical
  across the `.claude`/`.agents` copies, reproducible.
- `content_hash` is apm-internal and did not reproduce (eight hashing
  schemes tried, no match) — opaque, never recompute.
- **In `deployments[]`, `target` names the deploy root, not the tool.** A
  `-t claude,codex` install writes `target: claude` for the `.claude/…` rows
  and `target: agents` for the `.agents/…` rows (0.26.0 wrote `codex` there).
  `value` is the deployed path; `runtime` was `null` in every observed row.
  `target` therefore no longer says which tool asked for the shared copy —
  the per-tool grouping rework (#172) cannot read it as a tool name.
- **`scope` reads `user` for a `-g` install**; a lockfile last written by an
  older apm says `project` for both. Scope is known only from *which* lockfile you read
  (`~/.apm/apm.lock.yaml` vs the repo's), never from a field inside it.
- A two-tool install (`-t claude,codex`) writes **one** entry with deployed
  files under both `.claude/skills/<name>` and `.agents/skills/<name>` —
  codex uses the cross-client agent-skills dir; there is no `.codex/skills`.
- **`.agents/skills/` has eleven readers per repo and seven per home;
  `.claude/skills/` has one (source).** Read from
  `apm_cli/integration/targets.py` in 0.29.0 and re-read on 0.40.3: at
  project scope each target's skills primitive either overrides
  `deploy_root` to `.agents` — `copilot`, `cursor`, `opencode`, `gemini`,
  `codex`, `windsurf`, `pi` — or inherits a `root_dir` of `.agents` —
  `antigravity`, `agent-skills`, `openclaw`, `hermes`. `claude` (`.claude`),
  `kiro` (`.kiro`) and `grok-build` / `grok-cloud` (`.grok`) deploy skills
  elsewhere. At **user scope** `for_scope` swaps `root_dir` for
  `user_root_dir`, which moves four readers off `~/.agents/skills/`:
  `antigravity` → `~/.gemini/antigravity-cli/skills`, `openclaw` →
  `~/.openclaw/skills`, `hermes` → `~/.hermes/skills`, and, through a
  `user_primitive_overrides` entry, `pi` → `~/.pi/agent/skills` (moved by
  `PI_CODING_AGENT_DIR`, as `CLAUDE_CONFIG_DIR` moves `claude`'s). 0.40.3
  drops `opencode`'s user-scope skills override (#5831: OpenCode reads
  `~/.agents/skills`, so a second copy loaded twice): its skills now go to
  `~/.agents/skills` at both scopes, while its agents and commands stay under
  its user root, `$XDG_CONFIG_HOME/opencode` when that variable holds an
  absolute path, else `~/.config/opencode`. The seven that read
  `~/.agents/skills` — `copilot`, `cursor`, `gemini`, `codex`, `windsurf`,
  `opencode`, `agent-skills` — keep reconciliation from ever reclaiming it. Since ADR-0011's #1557
  amendment it never reclaims `.claude` either: Cursor, OpenCode and Devin
  Desktop read that folder too.
- **A repo's emptied `.agents/` folder goes with its last file (source, not
  measured).** apm's cleanup keeps a project target root only when a target
  is detected by that folder (`integration/base_integrator.py::_target_root_dirs`,
  filtered on `detect_by_dir` since 0.40.0; outside the 0.40.3 hunks). No target is detected by
  `.agents`, so a cleanup that removes the folder's last file now removes
  the folder too; `.claude/` stays. Install creates a target root up
  front only for a target detected by its folder that deploys more than
  skills (`TargetProfile.materializes_root`); others appear on first write.
- **`claude` honours `CLAUDE_CONFIG_DIR` at user scope (measured 2026-11-11,
  #1796; re-measured inside `HOME` on 0.38.1, 2026-11-25, outside `HOME`
  not re-run).** With it set, `-g` writes `$CLAUDE_CONFIG_DIR/skills/<name>`, not
  `~/.claude/skills`. apm trims the value (blank = unset), expands `~`,
  resolves a relative value against its cwd and resolves symlinks on both the
  value and `$HOME` (source; the resolver moved verbatim to
  `integration/user_root_paths.py::resolve_configured_root` in 0.40.3).
  `deployed_files` and `deployed_file_hashes` record the
  folder home-relative inside `$HOME` (`.claude-work/skills/tdd/SKILL.md`)
  and absolute outside it (`/Volumes/work/claude/skills/tdd/SKILL.md`); long
  absolute hash keys use YAML's `? ` key form. `.agents` never moves.
  Fixtures: `apm.lock.global-claude-config-dir-{inside,outside}-home.yaml`.
  Setting the variable on a deployment made without it **adds** copies: the
  next `install -g` writes the new folder, keeps the `.claude` copies, and
  the lockfile records both (measured 2026-11-25; #1872). An uninstall then
  removes only the folder the variable selects (§ Remove, item 4).
- **On Windows the lockfile has `/` in every path, absolute ones too
  (measured on 0.40.3, Windows 11, 2026-12-26).** With `CLAUDE_CONFIG_DIR`
  outside the home folder, `-g` records `C:/…/skills/tdd/SKILL.md` in
  `deployed_files`, `deployed_file_hashes` and `deployments[].value`, whether
  the variable is written with `\` or with `/`. The drive letter is upper-case
  and an existing folder gets its letter case on disk, however it was typed.
  Inside the home folder the path is home-relative, `~\.claude-work` included.
  Install and uninstall accept the variable in the `/` form, also over a
  deployment made with the `\` form. `CODEX_HOME` moves no skill: Codex's
  copy stays in `~/.agents/skills`.
- **On Windows apm takes the home folder from `USERPROFILE` and ignores
  `HOME` (measured, same run).** With the two set apart, `-g` writes
  `.apm`, `.agents` and `.claude` below `USERPROFILE` only. A sandbox that
  sets `HOME` alone writes into the real home folder there.

## Drift — `apm outdated`

No `--json` (`-v` lists available tags, `-j` sets the parallel-check count).
The output is a human table drawn in ASCII — `|` between cells, `+---+`
rules — never box-drawing characters (source, `utils/console.py::new_table`
refuses any other box; untouched between 0.39.1 and 0.40.3); the parser sits behind the driver port,
integration-tested against captured output. Rich truncates the Package
column to terminal width — capture and parse non-TTY with `COLUMNS=200`
(`WIDE_COLUMNS` in `apm-cli-driver.ts`, the width production sets); never
key the parser on the full package name surviving. Observed states:

- Tag-pinned, newer tag exists → row `Current v0.5.0 | Latest v0.6.0 |
  Status outdated | Source git tags`.
- Root package (repository-root ref) → one row for the whole package, named
  by the repository's last segment (`maestro-fixture-harness`); never a row
  per selected skill (measured on 0.32.0 via `pnpm smoke:ready --scenario
  behind`; not re-run on 0.38.1).
- Local-path dep → `No remote dependencies to check` (drift impossible —
  ADR-0003's reason to forbid local paths).
- Git unpinned → `All dependencies are up-to-date` (tracks the branch, not
  tags).
- Tag-pinned, remote unreachable (no auth/network) → a row with `Latest -`,
  `Status unknown`, an **empty Source cell**, summary `[i] Some dependencies
  could not be checked`, **exit 0**. Fixture:
  `apm-outdated-could-not-check.txt`. Parse rows with empty cells intact or
  Status shifts a column left. The parser reports `{ ok:false, reason:
  "unverified" }` and runs before row parsing, so a mix of outdated +
  uncheckable never collapses to a false up-to-date (J04). The cockpit shows
  `unverified` distinct from a bare `unknown` (a crashed/unreadable check),
  so it points at auth/network rather than a generic failure.

Two 0.40.3 changes (source, `commands/outdated.py`; not measured): the
Current cell masks the value of a credential-shaped `key=value` ref, so a
`vX.Y.Z` tag prints as before; and `apm outdated` now reads the transport
each dependency declares in `apm.yml`, exiting 1 with `[x] Failed to parse
apm.yml: …` when that file does not parse. The driver reads that run as a
failed check, never as up to date.

Maestro consumes this as **behind / up-to-date / unverified**. A cockpit
"unknown" that a manual `apm outdated` in the same repo contradicts is an
auth-context difference between shells, not a timing or parse bug
(`LEARNINGS.md` · outdated-auth). `apm outdated -g` prints the same table
scoped to user deps.

## Latest tag — `apm view`

`apm view <owner>/<repo> versions` queries the remote (network + auth for a
private repo) and prints every tag and branch with its short commit — no
`--json`, an ASCII table (`| v0.6.0 | tag | f8208f12 |`) that mixes
branches in. Maestro keeps only `tag` rows
shaped `vX.Y.Z` and semver-sorts them itself: apm's row order is not
contractual, and lexicographic sort gets `v0.10.0 > v0.9.0` wrong. The query
is repo-level — it lists the repo's tags, not those whose tree contains
`.apm/skills/<name>`. Fixture: `apm-view-versions.txt` (re-captured on
0.40.3: only the update banner went). Since 0.40.3 `apm view` also looks the
name up in the cwd's lockfile by exact key, else by a key ending in
`/<name>`, and stops with exit 1 (`… matches more than one dependency …`)
when two keys end that way (source, `commands/view.py::_find_locked_dependency`);
it no longer takes the first key that merely contains the name. Maestro
passes `<owner>/<repo>` with no cwd of its own, so the server process's
working directory decides; the refusal needs two keys there ending in
`/<owner>/<repo>` (the same repository under two hosts), and the driver
would read it as a plain failure, never as auth. Not measured.

**Canary:** `apm view fimoklei/maestro-test-harness versions` returning the
tag table is the real-apm canary; it needs no token. Without network it fails loudly instead
of resolving a tag — the intended stop-and-report, never a silent wrong
answer.

## Update — re-install, not `apm update`

`apm update` does not move an exact tag pin — its semantics are "refresh to
the latest *matching* ref", and an exact tag's only matching ref is itself.
On a `#v0.5.0` dep with `v0.5.1` available it prints `[+] All dependencies
already at their latest matching refs.` and leaves the `apm.yml` ref and the
lockfile's `resolved_ref` and `resolved_commit` unchanged. The output opens
with `[i] 'apm update' refreshes APM dependencies. Run 'apm self-update' to
update the APM CLI binary.`; on 0.40.3 a `[>] Resolving <package>...` line
(`[>] Resolving maestro-test-harness-tdd...` in the capture) now sits
between `Checking upstream for revision-pin freshness...` and the verdict.
It is the resolver's existing per-dependency progress line
(`core/command_logger.py`, `Resolving {dep_name}...`, unchanged), now
reached because 0.40.3 fetches a subpath package during resolution (#5895,
noted in `install/outcome.py`); the capture's dependency is the subpath ref
`…/skills/tdd#v0.5.0`. Progress only: the verdict line and the unchanged
pin are as before. Fixture: `apm-update-noop.txt`.

What bumps a pin: `apm install <ref>#<latest-tag> -t …`. It rewrites the
`apm.yml` dep and the lockfile (`resolved_ref` + `resolved_commit`), after
which `apm outdated` reads up-to-date. Maestro's update = resolve the latest
tag (`apm view`) + install at that tag; no other apm command is involved.

- `-t` is mandatory: a bare `install`/`update` with both harnesses present
  in the project cwd fails `Multiple harnesses detected: claude, codex`.
  `-t` takes one comma list; repeating the flag is unsupported (last wins).
- **An install keeps an edited copy and still succeeds.** Measured on
  0.38.1 and 0.39.1 (2026-11-27), global root package, one deployed
  `SKILL.md` edited, lockfile written by the same apm: a same-tag
  re-install and an install at a newer tag both exit 0 with the success
  marker (`No changes …` and `Installed 1 APM dependency`) and print
  `[!] Kept .claude/skills/<name>/SKILL.md: it was modified since APM
  deployed it. Move it aside, then run 'apm install -g' to restore it.` The
  edit stays on disk. Under a version-1 lockfile the same install fails
  (§ Lockfile). An untracked file added beside the deployed ones was last
  measured on 0.29.0, where the install deleted it silently.
- **A copy folder moved aside first is written fresh.** Measured on 0.39.1
  (2026-11-28, #1978), global root package `v0.6.0`, `-g -t claude`, one
  `SKILL.md` edited and `~/.claude/skills/<name>` renamed to a sibling of
  `~/.claude/skills`: the same-tag re-install exits 0, prints neither the
  `Kept` nor the `no trustworthy local deployment baseline` line, and writes
  the released copy, under the version-4 and the version-1 lockfile alike.
  `~/.claude/skills` then holds only the skill; apm does not read the
  sibling. Canary "real apm install over an edited copy".
- **An update never deletes a symlinked leaf.** Measured 2026-09-27 (#1217),
  global root package `fimoklei/harness` `v0.3.5` → `v0.4.1`,
  `-g -t claude,codex`, with `.claude/skills/<name>` a relative symlink into
  `.agents/skills/<name>`. Two cases, split by whether the old lockfile owns
  the Claude Code path:
  - *Owned* (`v0.3.5` deployed real folders, replaced by links afterwards):
    exit 1, `Failed to integrate primitives: Cannot call rmtree on a symbolic
    link`, `No install transaction changes were committed.` Links, `.agents`
    copies, `apm.yml` and lockfile all stay at `v0.3.5`.
  - *Not owned* (links in place before the first Claude Code deploy, so the
    lockfile has no `.claude/skills` rows): exit 0 with the success marker and
    `1 file skipped -- local files exist, not managed by APM`. `.agents` moves
    to `v0.4.1` and the link survives, so Claude Code reads the new content
    through it; the lockfile gets no `.claude/skills` row.

  So apm did not remove the links lost on 2026-09-27; that loss has another
  cause, not investigated here. The owned case still ends in a failed update,
  so refusing a linked destination before apm runs stays the right order.
  Captures: `apm-1217-*.txt`, `apm.lock.1217-*.yaml`, `links-1217-*.txt`.
  Both `apm-1217-*` outputs were last run on 0.29.0; the `-g` link policy
  apm has carried since 0.39.4 (follow a user-owned link, never delete
  through one) may change both cases and was not measured.

## Remove — `apm uninstall`

`apm uninstall <PACKAGES>… [--dry-run] [-v] [-g]`. Per-dependency removal is
scoped: it deletes the named package's deployed files, its `apm.yml` entry,
its `apm_modules/` subtree, and its lockfile entry — and nothing else. Other
dependencies and hand-placed skill dirs beside them survive, per-repo and
global alike — except beside a legacy per-skill entry (§ A legacy entry's
removal can take a root package's copies). No network and no credentials: every capture below ran with no
token in the environment.

There is **no `-t` flag** (`--dry-run`, `-v`, `-g` are the whole surface).
Removal spans every tool the package was deployed to.

### Argument grammar

`PACKAGES` is the same ref grammar as install, tag optional — the tag is
ignored for matching. `github.com/<owner>/<repo>/skills/<name>#vX.Y.Z`,
the host-less `<owner>/<repo>/skills/<name>`, and the ref without its tag all
match the same `apm.yml` entry. A bare skill name does not: `apm uninstall
tdd` prints `[x] Invalid package format: tdd` and removes nothing.

### Order of operations (measured)

Selection first, then a check of every tracked file against its recorded
hash, then deployed files, `apm.yml`, `apm_modules/`, the lockfile. A
selection failure and an edited file both stop the run before anything is
deleted.

### Uninstall signals

Exit codes carry meaning — success 0, every abort below 1 — but the driver
still classifies on markers, because a marker is what proves the lockfile
entry went.

1. **Success = `Uninstall complete: removed <n> package(s)`**, optionally
   followed by ` and <n> orphaned transitive dependenc…`. Absent marker is
   failure, fail-closed. The run opens with `Uninstalling 1 package...` and
   lists the deleted folders under `[i] Cleaned <n> stale deployed path(s)
   for <pkg>:`. Fixtures: `apm-uninstall-ok.txt`,
   `apm-uninstall-global-ok.txt`.
2. **Selection is all-or-nothing.** A package that is not in `apm.yml`
   prints `[x] <ref> was not found in apm.yml. Run 'apm deps list' …` and
   `[x] Uninstall aborted: <n> requested package could not be selected.
   Resolve the errors above and retry; no changes were made.`, exit 1. One
   absent package among several aborts the whole run before anything is
   touched, so the success marker and a not-found line never appear
   together; the driver's not-found signal stays as a fail-closed guard.
   Fixture: `apm-uninstall-not-found.txt`.
3. **An edited file refuses the removal before anything is deleted.** With
   one deployed file edited locally:

   ```
   [x] Uninstall refused: deleting these tracked files needs deployment evidence that APM wrote them. Nothing was removed; apm.yml and apm.lock.yaml were not changed.
   [x]   - .claude/skills/tdd/SKILL.md: edited since APM deployed it; kept even with --trust-lockfile
   [x] Move aside any listed file that holds your edits, then run 'apm install' to re-establish deployment evidence (once, with access to the package source), then rerun 'apm uninstall'.
   [x] If the source is unreachable, move each listed file aside or delete it, then run 'apm uninstall' to finish the uninstall.
   ```

   Exit 1, no success marker, every file and record unchanged. Moving the
   edited file aside and running the same uninstall again completes. An
   **untracked file** added inside the deployed folder does not block: the
   run completes with the marker, deletes the tracked files and keeps the
   folder with `[!] … Kept skill directory .claude/skills/<name> for 1
   file(s) not owned by APM`. A **missing** deployed file does not block
   either. Fixture: `apm-uninstall-retained.txt`. Maestro's removal guard
   refuses a diverged copy in front of this (`apm-driver.md` § Remove, #775).
4. **`CLAUDE_CONFIG_DIR` scopes an uninstall to one folder** (measured
   2026-11-25, #1947; all five fixtures unchanged on 0.40.3). With the copies only under `$CLAUDE_CONFIG_DIR` the
   uninstall completes like item 1 and removes that folder's copies. After a
   switch of folder (§ Lockfile: copies under both `.claude` and
   `$CLAUDE_CONFIG_DIR`), an uninstall with the variable set removes only
   `$CLAUDE_CONFIG_DIR`'s copies, keeps the package in `apm.yml` and its
   `.claude` rows in the lockfile, and prints `Removed <pkg> from the
   selected profile; kept in apm.yml because another profile still uses it`
   and `Uninstall complete: removed 1 package from the selected profile
   only`, exit 0. Running it again prints the same and changes nothing; with
   the variable unset the next uninstall removes the rest and the package:
   it deletes the package's and its orphaned transitive dependency's
   `~/.claude` files, drops the `apm.yml` entry and prints `Uninstall
   complete: removed 1 package`. A hand-placed skill dir and an unrelated
   dependency survive in both folders (measured 2026-11-27, #1973). The
   driver reads `from the selected profile only` as failure and retries once
   with the variable unset. The reverse switch (deployed with the variable
   set, then unset) behaves the same way round: the uninstall deletes the
   `~/.claude` copies and stops at `from the selected profile only`; one with
   the variable set to the old folder removes the rest. The lockfile's
   `deployments[]` rows name each folder with `target: claude`. Fixtures: `apm-uninstall-claude-config-dir.txt`,
   `apm-uninstall-selected-profile-only.txt`,
   `apm-uninstall-selected-profile-retry.txt`,
   `apm-uninstall-selected-profile-only-reverse.txt`,
   `apm-uninstall-selected-profile-retry-reverse.txt`.
5. **A linked tool folder stops the uninstall in a repo** before anything
   is deleted: `[x] Error uninstalling packages: Refusing deployment through
   a symlinked path component: .claude/skills. …`, exit 1 (§ Install
   signals, item 3; fixture `apm-uninstall-tool-folder-linked.txt`). At `-g`
   the 0.40.3 source (`_pin_recorded_links` untouched; the one
   `integration/cleanup.py` hunk only prints an absolute recorded path as
   written) pins every user-owned link on the paths it removes
   before any change, deletes apm's files below a user-owned linked folder
   and keeps the link (`commands/uninstall/engine.py::_pin_recorded_links`,
   `integration/cleanup.py`); a link it may not follow fails the run with
   `Refusing to remove through a symlinked path component: <path>.` Neither
   `-g` case was measured.
6. **The cleaned-paths count is what it deleted this run**, so it moves with
   the state it found. Never parse it. Since 0.40.3 a removed `.git` folder
   is listed once as that folder rather than file by file
   (`core/command_logger.py::_removed_paths`).
   A `-g` uninstall whose recorded OpenCode files sit under an earlier
   `$XDG_CONFIG_HOME/opencode` stops with `Uninstall stopped: Files deployed
   under <old root> are no longer managed: …` and `No APM writes were made.`
   (source, 0.40.3, `commands/uninstall/cli.py::_refuse_moved_user_root`).
   Maestro deploys to `claude` and `codex` only, so its records never hold
   such a path.
7. Match every phrase whitespace-normalized and lowercased — the output is
   Rich-rendered like install's (`LEARNINGS.md` ·
   rich-wraps-phrases-mid-sentence).

### What it does not tell you

- **`--dry-run` understates the blast radius.** It previews only the
  `apm.yml` and `apm_modules/` removals — never the deployed files it is
  about to delete, even with `-v`. Fixture: `apm-uninstall-dry-run.txt`.
- **The lockfile is emptied, not deleted, when the last dependency goes
  (0.40.3, `commands/uninstall/cli.py::_persist_uninstall_lockfile`, #3188;
  measured 2026-12-21, repo and `-g`, also over a 0.39.1 or 0.40.0
  install).** Up to 0.40.0 `apm.lock.yaml` disappeared. 0.40.3
  writes it with no dependency instead, so an interrupted cleanup can retry
  and a teammate's pull keeps a baseline for the receipt cleanup
  (§ Lockfile). The writer always emits the `dependencies` and
  `deployments` lists (`deps/lockfile.py::LockFile._document`), so the file
  holds `dependencies: []`. `apm.yml` keeps `apm: []`. Maestro reads
  `dependencies: []` and an absent lockfile alike as nothing deployed. The
  uninstall canary "removes the Harness from the folder CLAUDE_CONFIG_DIR
  names" accepts both, because CI also runs it on the floor. With `CI`
  set, the emptied lockfile makes a bare `apm install` run `--frozen` (§ Deploy), but an install that names
  a package, as each of Maestro's does, never runs frozen (source,
  `install/service.py`, the frozen decision).

### A legacy entry's removal can take a root package's copies

Observed once, on a real global install (#958, 2026-09-13), not reproduced in
a sandbox, backed by no fixture and not re-measured on 0.38.1. The lockfile was last written by apm
0.20.0 and held two entries: a legacy `claude_skill` row
(the operator's Harness repository, `virtual_path: skills/47`, no `deployed_files`)
and a root package from another repository (`fimoklei/harness`, three
selected skills, deployed `-t claude,codex`). From a neutral cwd:

```
HOME=$(realpath ~) apm uninstall -g "<owner>/<legacy-repo>/skills/47#v0.5.1"
```

```
[!] Best-effort re-integration skipped for fimoklei/harness. Run 'apm install' to rebuild integrated files.
  [!] 1 skill replaced by a different package (last installed wins)
[+] Cleaned up 7 integrated skills
[*] Uninstall complete: Removed 1 package(s) from apm.yml, Removed 1 package(s) from apm_modules/
```

Exit 0 with the success marker, and the removal reached past the named
package:

- The root package's `.claude/skills/<name>/` copies were deleted; its
  `.agents/skills/<name>/` copies survived.
- Its lockfile entry kept every `.claude` path in `deployed_files`, so the
  record claimed files that were gone.
- The legacy entry's own `.claude/skills/47/` and `.agents/skills/47/` stayed
  on disk, now owned by no entry.
- It printed 0.26.0's `Cleaned up N integrated skills` line, not
  `Cleaned N stale files`.

A same-ref install of the root package with its Selection
(`apm install github.com/fimoklei/harness#v0.3.4 --skill … -g -t claude,codex`)
restored the copies with their recorded hashes. The cause is not read from
source.

### Narrowed `targets:` no longer scopes anything

On 0.26.0, editing `apm.yml`'s `targets:` down to `claude` before an
uninstall deleted only the `.claude` copy and orphaned `.agents`. On 0.29.0
the cleanup removes every file the lockfile entry owns regardless of
`targets:` — measured per-repo: `targets: [claude]` over a `-t claude,codex`
install deleted `.claude/skills/<name>` and `.agents/skills/<name>` alike
and dropped the entry. So `targets:` is neither an orphaning trap nor a
per-tool remove lever; per-tool cleanup stays the scoped `rm` behind
`DeployedCleanupPort` (ADR-0013). Global not re-measured (same code path).

## Prompts and undelivered paths

Measured 2026-10-16 and 2026-10-18 in sandbox spikes against a local
fixture Harness (single-file refs against the public
`microsoft/apm-sample-package#v1.0.0`), project scope and `-g`. The captures were not committed;
re-verify by re-running the method in `docs/research/1559-apm-prompts.md`
and `docs/research/1564-apm-ignored-paths.md`, which hold the full tables.

### What an install delivers

- **The deploy plan is a closed allowlist** (source,
  `install/deployable_source_plan.py`, re-read on 0.40.3; every integrator
  drops a file the plan lacks, `integration/base_integrator.py`, that check
  outside the 0.40.3 hunks). Prompts come only from root `*.prompt.md` and
  `.apm/prompts/*.prompt.md`: the plan admits `.apm/prompts/**`, but the
  integrators glob without recursion (`integration/prompt_integrator.py:35`,
  `command_integrator.py:191-195`; both files untouched by 0.40.3). 0.40.3
  moves the root patterns into `DIRECT_SOURCE_PATTERNS` unchanged, drops
  version-control metadata (`.git` in any spelling a file system opens as
  `.git`) at any depth, and refuses a member of a sealed package image that
  changed after the seal (#5838).
  Measured: 14 other candidate paths, among them
  `.maestro/prompts/<name>.md`, `prompts/`, `library/`, root `commands/`
  and `.apm/prompts/sub/`, reached no tool folder and no `deployed_files`
  in 24 installs (Deploy, a second Deploy, Update, Remove; two tools, eight
  tools, auto-detect).
- **`--skill` scopes skills only.** A root install delivers every prompt in
  the Harness to every prompt-capable tool of the target. A single-file ref
  (`…/.apm/prompts/<name>.prompt.md#vX.Y.Z`, or `git` + `path` + `ref`) is
  its own package beside the root one, not a filter: both write the same
  file, the last install owns it, and removing either leaves the file. A
  single-file ref needs the GitHub API, so the `pnpm smoke` redirect cannot
  serve it.
- **`includes: auto` has no effect on delivery**; install reads it only for
  the consumer's policy check (source, `install/phases/policy_gate.py`
  `run`; the 0.40.3 hunks add a `require` check after that read and leave it
  as it was).
  The recursive `**/*.prompt.md` globs belong to `apm compile`, `apm run`
  and link resolution, none of which writes a deployed file during install.
- **A `SKILL.md` at the Harness root ships the whole repo except `.apm/`**
  as one skill named after the package (source, `deployable_source_plan.py`;
  since 0.40.3 not when the consuming project ships a skill of that name
  itself, § Root package). Every path above stays undelivered
  only while the root has no `SKILL.md`. A file inside `.apm/skills/<name>/`
  ships with that skill. Measured 2026-10-24 (#1587), a project-scope root
  install with `--skill`: the entry reads `package_type: hybrid`, and
  `.claude/skills/<package>/` receives `SKILL.md`, `README.md`, `apm.yml`
  and `.maestro/prompts/*` beside the selected skills. apm prints `--skill
  filter ignored`, yet honours the Selection; a later install and a named
  uninstall succeed.
- **The Harness's own `targets:` narrows delivery.** apm intersects the
  consumer's `-t` with the package's declared targets (source,
  `install/target_filter.py`; its 0.40.3 hunk only reports retired hook
  entries, past the intersection; measured with
  `targets: [claude, codex]`). The scaffold leaves `targets:` commented out.
- `apm_modules/` (and `~/.apm/apm_modules/` at `-g`) holds the full
  checkout, every undelivered file included. No tool reads it.

### Where a prompt lands

| Tool | Project | `-g` | Copy |
|---|---|---|---|
| claude | `.claude/commands/<name>.md` | `~/.claude/commands/<name>.md` | command transform |
| copilot | `.github/prompts/<name>.prompt.md` | `~/.copilot/prompts/<name>.prompt.md` | byte-identical |
| cursor, opencode, windsurf, grok-build | own `commands/` or `workflows/` folder | own user folder | command transform |
| gemini | `.gemini/commands/<name>.toml` | `~/.gemini/commands/<name>.toml` | TOML; `$ARGUMENTS` → `{{args}}` |
| pi | `.pi/prompts/<name>.md` | `~/.pi/agent/prompts/<name>.md` | command transform (source, `integration/targets.py`; not measured) |
| codex | — | — | no prompt primitive |

With an explicit `-t`, apm creates any missing tool folder.

**The command transform** rebuilds the front matter from `description`,
`allowed-tools`, `model`, `argument-hint` and `input`, and drops any other
key with a warning. `input:` becomes `arguments:` plus `argument-hint`, and
`${input:x}` becomes `$x` only for declared names. Keys are sorted, quoting
is normalised, the final newline is dropped, and a prompt without front
matter gets a `---\n{}\n---\n\n` header. `$ARGUMENTS` and `$1` pass through.
Compare a transformed copy with its `deployed_file_hashes` entry, never with
its source. A link in a deployed prompt or skill to a file that a skill of
the same install deploys points at that deployed copy rather than into
`apm_modules/` (source, `integration/base_integrator.py::init_target_link_resolver`,
apm #5733; since 0.40.0 the prompt integrator sets the resolver up only when
it has a prompt to deploy; the 0.40.3 hunks there only stop a second warning
for an undecodable file and skip HOME's own top level at `-g`); not measured.

### Lockfile, drift and edits

- A prompt has no lockfile entry of its own: its copies are paths and
  hashes under the Harness entry, one `deployments` row per file, whose
  `target` is the tool's own name (`claude`, `copilot`, …), unlike the
  `agents` target of a skill's shared copy.
- `apm outdated` reports the Harness tag only: never which prompt changed,
  and never content. A locally edited prompt copy still reads up to date.
- An upgrade or same-ref install **silently overwrites** an edited copy of
  a prompt still in the release. A prompt the release drops is cleaned
  from every tool unless its copy was edited; an edited copy is kept, and it
  then blocks `apm uninstall` (exit 1, the rest
  already deleted), as an edited skill copy does (§ Uninstall signals).

## Skill body budget — stated in the docs, checked nowhere

apm's producer guide ("Author a skill", read 2026-07-28) says *"Keep
`SKILL.md` under **500 lines and 5000 tokens**"* and disclaims it in the next
sentence: *"This is the agent-skills convention, not an APM check."* Matching
the code on 0.29.0: `grep -rn "5000"` and
`grep -rniE "max_lines|token_budget|max_tokens|line_limit"` over `apm_cli`
each find nothing, and no line the 0.39.4, 0.40.0 or 0.40.3 diff adds
matches either. No
source names a tokenizer, so the token half is
uncheckable offline — measurements and the reasoning are in
`docs/research/356-skill-md-token-budget.md`.

## Content drift — apm never reports it as a state

`apm outdated` reports version drift only. `install` keeps an edited
deployed file, warns with a `Kept …` line and still prints its success
marker (§ Update). `uninstall` compares deployed files against
`deployed_file_hashes` and uses the answer to *refuse* the removal
(§ Remove).
Maestro's own detection:

- **Destination drift:** compare `deployed_file_hashes` against a live
  sha256 of each deployed file — a mismatch, a missing file, or a live file
  with no entry means diverged (`deployed-diverged-from-lock`). A copy with
  no recorded hashes at all cannot be verified and is refused as its own
  state, `deployed-unverifiable` — a copy predating content tracking, with a
  known false-positive mode (a stale smoke sandbox; see the
  `verify-in-smoke` skill). Verified end-to-end per-repo (#56) and
  global (#61): the global lockfile (`~/.apm/apm.lock.yaml`) keys its hashes
  HOME-relative, the same form as per-repo, so the identical compare applies
  with deployed root = `HOME`.
- **Source drift:** tree-diff the local `.apm/skills/<name>` subtree against the
  freshly resolved **latest** tag (`local-diverged-from-tag`, via
  `InventoryGitAdapter`) — never recompute `content_hash`.
- **Paths apm never deploys** (source-read, 0.40.3): a skill copy skips every
  `__pycache__/` folder, every `.pyc` or `.pyo` file, the `.apm-pin` cache
  marker and, since 0.40.3, version-control metadata — `.git` and every
  spelling some file system opens as `.git` (any case, trailing dots or
  spaces, `git~N`, HFS+-ignorable characters) — and lists none of them in
  `deployed_files`. Source: `security/gate.py` `is_generated_python_artifact`,
  `is_vcs_metadata_name` and `ignore_non_content`, called from
  `integration/skill_support.py:84` and `install/deployed_paths.py` (both
  untouched by 0.40.3); the marker name is `install/cache_pin.py:49`
  (untouched). Maestro's `skill-content` drops `.git` itself; the other
  spellings cannot sit in a git tree, so a release never holds one. Install
  and update also delete a `__pycache__` folder that a skill script left
  inside a deployed skill folder, unless it holds a link or a file that is
  not bytecode (source, `integration/skill_bytecode.py`, new in 0.40.0; not
  measured). A release that tracks such a file therefore holds a file no
  copy can hold; `skill-content` drops them from every tree before a
  comparison.

## Global scope — `-g`

`-g` derives everything from `Path.home()` — metadata (`~/.apm/` holding
`apm.yml`, `apm.lock.yaml`, `apm_modules/`) and deployed primitives
(source: `core/scope.py`, re-read on 0.40.3: `get_source_root` and
`get_deploy_root` still return `Path.home()` at `-g`). The code
names the metadata folder `$APM_HOME` (`get_apm_home`, whose body no
diff so far shows, so whether an environment variable moves it was not re-read);
the deploy root stays `Path.home()`. When `HOME` also holds a project
`apm.yml` distinct from the user manifest, a `-g` command leaves the
primitives in `~/.apm/` to that project (`home_project_owns_root_local`).
Since 0.40.3 HOME's own top level is never local content at `-g`: a
`*.prompt.md` or `*.agent.md` loose in `~` is not deployed; only the
source folders under `~/.apm/` are (`is_user_scope_source_root`, #830). A
missing global lockfile means nothing deployed (empty, not an error); since
0.40.3 the last uninstall leaves an emptied one (§ Remove). A global
install still appends `apm_modules/` to the **cwd's** `.gitignore` — run
global deploys from a neutral cwd.

- **A symlink component in `HOME` no longer empties a global install.**
  With `HOME` under `/tmp` (a symlink to `/private/tmp`) a 0.38.1 `-g`
  install deploys every file and records its hashes (measured 2026-11-25;
  the older failure: `docs/research/772-apm-0.29.0-findings.md` § F1).
  Every test sandbox still `realpath`s its home, so recorded paths
  and the reader's `HOME` agree.
- **`-t` is honoured literally; apm never checks tool presence** (source:
  `core/target_detection.py::resolve_effective_target_decision` returns an
  explicit `-t` first, before the manifest and the filesystem scan; each
  token is validated against the known target names; the file is untouched
  by 0.40.3). `-t claude,codex` on a machine without Codex writes both
  subtrees, exit 0, no warning. Auto-detect, used only without `-t`, reads
  its folder list from `core/target_catalog.py` (`AUTO_DETECT_ORDER`),
  which includes `.pi/`. With no `-t`, no `targets:` and no harness detected
  (source, `resolve_targets`),
  install falls back to the targets the project lockfile records and prints
  `No harness detected; using targets recorded in apm.lock.yaml: …` to
  stderr; Maestro always passes `-t`.
- **No apm command lists globally-installed tools.** `apm targets --json` is
  project-scoped — it scans the cwd for markers; in a repo holding only
  `.claude/` it lists ten rows, `claude` alone `active` and the rest
  `inactive` with a project-relative `deploy_dir` (0.40.0 added `pi`, `.pi/`;
  `grok-cloud` is not a project target; unchanged on 0.40.3). Fixture:
  `apm-targets-claude.json`, read by `tests/unit/apm-behavior-claims.test.ts`.
  `apm list` (rewritten in 0.40.0; source, `commands/list_cmd.py`, `lens/`;
  0.40.3 only masks credential-shaped refs and reads a relative folder
  argument as a folder) is a read-only,
  offline inventory of skills, agents, instructions, MCP servers, hooks and
  plugins in the project and the user folders, each with a status
  (`locked`, `modified`, `missing`, `untracked`, `edits not tracked`). It
  reports copies on disk, not which tools are installed; how it marks a
  harness "detected" was not read. Maestro does not call it, and it was not
  measured. Its old job, listing `apm.yml` scripts, moved to `apm run
  --list`.
  A bare `apm install <ref> -g` with no `-t` falls back to the cross-client
  `agent-skills` target: measured on 0.29.0 it wrote `~/.agents/skills/<name>`
  only, no `~/.claude`, and left `~/.copilot`, `~/.cache` and `~/Library`
  behind off-lockfile. apm's auto-detect reads the project cwd, never
  `Path.home()` — also why `Multiple harnesses detected` fires only on a
  project cwd, never on a global install. Whoever drives apm must detect
  tool presence itself — Maestro's answer is ADR-0011. The durable markers
  are the config files (`~/.claude.json`, `~/.codex/config.toml`), which a
  deploy never creates; the directories (`~/.claude/`, `~/.codex/`,
  `~/.agents/`) can all be created *by* a deploy and would read a past
  deploy back as "tool installed".
- **Ghost entries survive a narrowing `-t` (source + command).** `apm
  install -g -t claude` over a lockfile written by `-t claude,codex` keeps
  the `.agents` `deployed_file_hashes` and leaves the `.agents/skills/<name>`
  files on disk — re-measured on 0.38.1 (all six `.agents` files and their
  hashes survived, `targets:` kept both tools). Source, re-read on 0.40.3
  (its one `install/phases/targets.py` hunk only routes the user-scope
  warning through a notice helper; `core/deployment_state.py` and
  `install/helpers/reconciliation_scope.py` are untouched):
  `install/phases/targets.py::_read_yaml_targets` and
  `declared_target_profiles` source the declared target universe from the
  consumer's `apm.yml`, and `core/deployment_state.py::_is_stale` keeps
  every row unless `intent.authoritative_targets` is set (false on the
  uninstall path); an owner's own rows an older apm wrote under the
  `legacy` target are re-attributed to it (since 0.39.4). Pruning
  fires on the install's own active targets or on a row for a known target
  the manifest does not declare — never on `-t`. A target counts as
  declarable when it is stable or, since 0.40.0, an experimental target
  whose flag is on (`install/helpers/reconciliation_scope.py`,
  `core/apm_yml.py::is_manifest_target`); `claude` and `codex` are stable,
  so nothing changes for them. Because the first install
  persists `targets:` and a narrower `-t` does not rewrite it, the declared
  universe stays wide. The 0.40.3 receipt cleanup (§ Lockfile) deletes
  only files no entry claims, so a ghost row keeps its files on disk too.
  Maestro's reconciliation is ADR-0013, and since #1557
  it reclaims nothing: the `.agents` and `.claude` ghost files are left on
  disk deliberately.
- **The 2026-07-17 mass-deletion cannot recur on 0.29.0.** A bare `apm
  uninstall -g` — the command that wiped 19 pre-existing skill dirs from a
  real `~/.claude/skills/` while the global lockfile read `dependencies:
  []` — is rejected by the argument parser (`Error: Missing argument
  'PACKAGES...'`, exit 2, nothing touched; re-measured on 0.38.1). A *named* `-g` uninstall
  removes only its own package (§ Remove; `apm-uninstall-global-ok.txt`,
  re-captured beside an unrelated skill that survived). The apm version
  behind the incident was not recorded. The rule stands regardless: never
  point a spike `-g` command at the real home (`LEARNINGS.md` ·
  spike-isolation). Test lane: sandbox `HOME`, auth via
  `GITHUB_TOKEN`/`GITHUB_APM_PAT` from `gh auth token`.

## Producer — authoring, tagging, and `compile`

Facts the authoring-side wayfinder map (issue #343) rests on. Captured
against apm 0.26.0 and re-checked on 0.29.0 as noted per bullet.

- **apm scaffolds `apm.yml` and nothing else.** `apm init -y` writes one
  file — no `README.md`, no `.apm/`, no `.gitkeep` (re-run on 0.29.0).
  `plugin.json` comes only from `apm plugin init`, the plugin-author
  workflow whose next step is `apm pack`, so it has no place in a Harness
  consumed per skill by tag-pinned ref. `README.md` is read, never written:
  the registry publish archive bundles root docs when present. →
  `docs/research/552-empty-repo-and-scaffold-shape.md`
- **apm never creates a git tag.** Tagging is the human's act; the release
  gates apm offers are `apm pack --check-versions` and `--check-clean`, both
  reading local `apm.yml`/artifact state, never git (source,
  `marketplace/version_check.py`: "No git, no network", re-read on 0.29.0,
  untouched through 0.40.3). →
  `docs/research/354-marketplace-as-release-gate.md`
- **`apm compile --validate` cannot fail on a skill content defect.**
  `validate_primitives` routes every primitive and link error into a
  warnings list that `_run_validation_mode` never prints; the
  `All primitives validated successfully!` marker fires over a file that
  failed to parse (source, `compilation/agents_compiler.py`, re-read on
  0.29.0: `errors = []` still returned empty; the one 0.39.4 hunk there is
  in the write path, not validation, and 0.40.0 and 0.40.3 leave the file untouched). Exit 1 only for a missing
  `apm.yml`, no APM content, or a discovery exception. "No APM content"
  includes the canonical Harness — a skill at `.apm/skills/<name>/SKILL.md`
  exits 1 exactly like an empty repo (0.26.0 measurement). →
  `docs/research/346-apm-proof-owner.md`,
  `docs/research/552-empty-repo-and-scaffold-shape.md`
- **Plain `apm compile` overwrites a hand-authored root context file.**
  `--target codex` rewrites `AGENTS.md`; `--target claude` rewrites
  `CLAUDE.md`; both replace existing content with a generated build. Only
  `--validate` and `--dry-run` are safe in a repo whose `AGENTS.md`/`CLAUDE.md`
  are owned (source, `commands/compile/cli.py`, re-read on 0.29.0,
  untouched through 0.40.3). A compile refuses before its first write when a
  root context file is not a regular file, a symlink say
  (`agents_compiler.py`, `refuse_unsafe_output`, since 0.39.4); a regular
  hand-authored file is still overwritten. →
  `docs/research/346-apm-proof-owner.md`
- **A ref's subpath is literal, with no discovery fallback**, and is baked
  into an immutable tag — a renamed or moved skill breaks every pin to its
  old subpath. The break is **loud**: `Failed to download dependency
  <owner>/<repo>: Subdirectory '<path>' not found in repository`, then
  `Installation failed with 1 error(s)`, exit 1, and `Removed apm.yml created
  by the failed install` — a clean rollback, no partial state (0.26.0
  measurement; the 0.29.0 captures install root `skills/` at v0.5.x and
  `.apm/skills/` at v0.6.0 by naming each shape literally). Distinct from
  the silent `package_type: invalid` case, which needs the directory to
  exist without a `SKILL.md`. → `docs/research/344-repo-shape.md`
- **The 500-line / 5000-token `SKILL.md` rule is agentskills.io's convention,
  not apm's.** No such constant in the 0.29.0 code, nor added by 0.39.4, 0.40.0 or 0.40.3; `core` enforces the
  500-line proxy only, the token half is uncheckable offline. →
  `docs/research/356-skill-md-token-budget.md` (full detail already at
  "Skill body budget" above)

## Unobserved — spike before relying

- An install that lands a skill in one tool folder and not the other, and
  what the lockfile then records. `tests/helpers/deploy-world.ts` fakes it
  (`lands`), and Retry's set-aside handling rests on it (#1975).
- Hook and MCP deploys (`apm mcp` is a separate command surface). No
  `package_type` other than the four above has been observed.
- Custom ports in git refs after apm PRs #2210/#2211 (see Reference
  grammar).
- The `--trust-bin` warning and whether it prompts: no skill under test
  carries a `bin/` payload.
- Uninstall over a copy with no `deployed_file_hashes` (a pre-tracking
  lockfile): whether apm retains or deletes an edited file there.
- Prompts on the copilot-app (SQLite) and copilot-cowork targets (source:
  cowork has no prompt primitive).
- Whether a single-file prompt ref reads `outdated` at a newer tag that
  leaves its prompt unchanged: source says it does; unmeasured.
- Project auto-detect with only `.github/` present: one run failed with
  `No harness detected`, exit 2; not investigated. A project whose lockfile
  records targets falls back to those (§ Global scope).
- `-g` through a link above the skills folder (a dotfiles-managed
  `~/.claude`), a `-g` uninstall through a linked tool folder, and what the
  lockfile records for either: source-read on 0.40.3 only (§ Install
  signals, item 3; § Uninstall signals, item 5).
- The `pi` target's folders, the emptied-`.agents/` removal, the
  `__pycache__` prune and `apm list`: source-read on 0.40.3 only (§ Lockfile,
  § Content drift, § Global scope).
- Source-read on 0.40.3 only: the receipt cleanup (§ Lockfile); a project's own
  skill keeping a dependency's skill of the same name out, and `--skill`
  front-matter names (§ Root package); OpenCode's skills back in
  `~/.agents/skills` at `-g` (§ Lockfile); the `Retired <n> stale hook
  entr…` summary (§ Install signals, item 2).
