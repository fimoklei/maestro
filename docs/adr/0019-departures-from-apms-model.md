# ADR-0019 — Where the authoring route departs from APM's model

- **Status:** Accepted
- **Date:** 2026-07-30 (issue #400, on the authoring-side map #343)
- **Amended in place.** This ADR is a register, not a snapshot — see
  *Consequences*.

## Context

Michiel's standing constraint, 2026-07-28: the producer side follows APM's
mental model (<https://microsoft.github.io/apm/quickstart/>), and **when
something deviates, the first move is to go back and read what APM says.**

That constraint had no home. Departures accumulated inside separate ADRs and
wayfinder tickets, where nobody read them as a set, and a session that met one
in isolation re-derived APM's model from the docs to judge it.

This file records what Maestro **decided**, not what apm *does* or what an
agent *must do* when driving apm.

## Decision

Nine entries. Each names what APM says, what this route does, and the verdict:
**deliberate**, **drift**, or **not a departure**.

### 1. The version lives on a git tag, not in the package manifest — deliberate

- **APM:** a package carries its version in `apm.yml`'s `version:`; a consumer
  installs the package at that version.
- **This route:** the git tag is the only version number. `apm.yml`'s
  `version:` is inert, and the scaffold writes `0.0.0` so the manifest claims
  nothing. A consumer pins the whole Harness at a tag, with a skill selection
  (ADR-0031; until then it pinned one skill by subpath at a tag).
- **Why:** the marketplace was ruled out 2026-07-27, so no package-install
  route exists to carry a manifest version. Maestro's consumer side deploys
  skills selectively. Banked in #350; ADR-0003, ADR-0014.
- **`apm pack --check-versions` is not the gate it looks like**, measured on
  0.26.0 by #354 and re-read on #635. It never reads a git tag
  (`marketplace/version_check.py`: "No git, no network") — a manifest at
  `7.7.7` on a repo tagged `v0.1.0`–`v0.4.0` passed, exit 0. Its precondition,
  an `apm.yml` per skill, flips the installed entry to `package_type: hybrid`,
  which Maestro's own lockfile reader drops. So the alignment it enforces is
  not the alignment this route needs, and buying it would break the cockpit.
- **`0.0.0`, not the scaffolded `1.0.0`** (#635, 2026-08-21). The value APM's
  `apm init -y` writes reads as a claim — version 1, stable — while the first
  Released harness is tagged `v0.1.0`. Maestro does not write the field on
  release either: no reader consumes it, so maintaining it buys nothing.
  Departing from a literal copy of apm's output is the cost, paid because that
  copy is what made the number look load-bearing.

### 2. The producer ladder is not APM's ladder — deliberate

- **APM:** author under `.apm/` → `apm compile` → `apm preview` / `apm view` →
  `apm pack` → `apm publish`. *"There is no separate build pipeline — the CLI
  is the build pipeline."*
- **This route:** author outside Maestro → **promote** (commit + push) → merge
  on GitHub → **release** (git tag). None of APM's five steps run. Maestro
  drives four subcommands only — `install`, `uninstall`, `outdated`, `view`
  (`packages/core/src/deploy/apm-cli-driver.ts`, read 2026-07-30).
- **Why `compile` is not run**, three reasons, any one sufficient:
  - It is not needed. A consumer's `apm install` reads the ref's subpath in
    the source tree; a ref's subpath is literal, with no discovery fallback.
    The operator's earlier Harness repository holds no compiled output at all — its Claude Code folder
    contains only `worktrees/` and `settings.local.json` (checked 2026-07-30) — and the consumer route
    installs from it.
  - It is destructive here. `apm compile` rewrites `AGENTS.md` and
    `CLAUDE.md`, both hand-owned in this repo (#346).
  - It would break #349's rule that Maestro commits only the diff its own
    operation caused: compile emits a generated tree that `promote` would then
    carry into a commit.
- **Why `pack` / `publish` are not run:** both lead to the marketplace, ruled
  out 2026-07-27. `pack`'s version gate is no reason to reconsider — §1.

### 3. A skill from outside is copied in, never depended on — deliberate

- **APM:** reuse is a dependency — declare it in `apm.yml`'s
  `dependencies.apm`, pin a version, update later.
- **This route:** import copies the folder into the working tree and the skill
  becomes the team's. `dependencies.apm` stays empty (that repository's `apm.yml`
  reads `apm: []`).
- **Why:** #351; Michiel, 2026-07-28. The dependency model is still alive
  downstream — a consuming repo depends on the harness. The harness itself
  depends on nothing.
- **Accepted cost:** when the original author improves the skill, nobody here
  hears about it. A provenance receipt was proposed against this cost and
  rejected on #351 — a receipt notifies nobody.

### 4. "Harness" means something else here than in APM — deliberate

- **APM:** a harness is the **agent platform** — Copilot, Claude, Cursor —
  detected from its config folder, such as `.github` or `.claude` (quickstart
  glossary). It is where
  primitives *arrive*.
- **This route:** "harness" is the central inventory repo — where primitives
  *depart from* — and #347 banked **Harness** as the authoring view's name.
- **Arrived as drift, kept on purpose.** Nobody chose to reuse APM's word for
  the opposite end of the pipe; it came with the name of the operator's earlier Harness repository and
  reached the screen from there. #352 settled it 2026-08-01: the word stays,
  because #347 put it on a screen and a glossary cannot outvote that. Renaming
  the view would re-open #347 and leave two sidebar entries reading "Inventory".
  `GLOSSARY.md` now carries **Harness** as a real term whose *Avoid* line names
  APM's meaning; ADR-0021 records the decision.
- **Consequence:** a newcomer who reads APM first learns *harness = my tool*,
  then opens a Harness view whose subject is the team's shared repo. The *Avoid*
  line is the whole mitigation.

### 5. `.apm/skills/` is APM's shape; root `skills/` is legacy — resolved drift

- **APM:** primitives live under `.apm/` of a package.
- **This route:** `.apm/skills/`, banked by #355 and measured in #344 — so the
  target shape is APM's, and only the legacy departs: the operator's earlier Harness repository holds
  root `skills/`.
- **Resolved by #360:** the operator's earlier Harness repository is retired rather than migrated, so no
  repo carries both shapes and the subpath stays a constant. A harness is
  recognised by `apm.yml` in the repo root — APM's own marker.
- Root `skills/` is still hard-coded in `core` (`deployed-ref.ts`,
  `inventory-git.ts`, `package-ref.ts`, the registry readers) and in two
  `packages/server/src/app.ts` messages. Those travel with the spec; no
  decision is left.

### 6. Review is Maestro's concept, not APM's — not a departure

- **APM:** says nothing at all about review, approval, or who may publish.
- **This route:** step 3 of the five is "committed and reviewed", and review
  means **merged on `main`** (#365; Michiel, 2026-07-28). Maestro gates
  nothing and reads no GitHub API.
- **A gap APM leaves open, filled deliberately** — not a deviation to correct.
  Recorded here so it is never mistaken for an APM rule.
- Noted, not reopened: the Harness view's middle table is named **Pending
  review** (#347) while review itself is dark to Maestro. What Maestro
  measures is *pushed, and the commit is not yet an ancestor of
  `origin/main`*. The name matches this team's definition of review; it is not
  a check.

### 7. Maestro writes the `skills:` list before every install — deliberate

- **APM:** a consumer narrows a root package's skill subset by editing
  `skills:` in its own `apm.yml` and running `apm install` again; `--skill`
  only unions with what is persisted, and a name a release dropped stays in
  the list (#928, #929, measured on 0.29.0).
- **This route:** before every install on a target (Deploy, Remove, Update)
  Maestro sets `skills:` under the one dependency on the connected Harness to
  the exact Selection, then passes the same list as `--skill` so a missing
  name fails closed. Any other manifest shape stops the install before it
  starts (**Manifest not recognised**). Maestro touches nothing else in the
  file (ADR-0031 rule 9; Michiel, 2026-09-11).
- **Why:** APM's own narrowing route, and the only way a dropped name leaves
  the list — otherwise a later release that reuses the name deploys it
  unasked. The alternative, uninstall of the whole Harness plus reinstall
  with the narrower list, leaves the target empty between two calls and
  needs GitHub for the second; one Remove could empty a forty-seven skill
  target (#833 review, 2026-09-11).
- **Accepted cost:** Maestro writes one list in a manifest APM owns
  (ADR-0001). Comments in `apm.yml` may not survive the write.

### 8. A prompt lives in the Harness but APM never delivers it — deliberate

- **APM:** a prompt is a `*.prompt.md` file at the package root or in
  `.apm/prompts/`. A root install delivers every one to every prompt-capable
  tool of the target; `--skill` does not narrow it.
- **This route:** a prompt is one `<name>.md` file directly in
  `.maestro/prompts/` of the Harness. No install delivers that folder and
  the lockfile never lists it (24 installs, project and user scope,
  research #1564). A prompt has no
  targets: the operator copies its latest released text from **Prompts**. It
  changes through the route a skill takes: proposal, review, merge, release
  (#1590).
- **Amended 2026-12-18 (#2247):** prompt text also travels inside the
  **Maestro skill** `maestro-suggest-prompt`, which Maestro writes into
  `.apm/skills/` at each release (ADR-0038) and APM delivers to a target that
  selects it. The files in `.maestro/prompts/` stay undelivered, a prompt
  still has no targets, and no prompt becomes a slash command.
- **Why:** the operator chooses where a prompt goes by pasting it. APM would
  deliver every prompt to every target, as a slash command (#1403, #1560). A prompt that must become a slash command becomes a skill.
- **Accepted cost:** Maestro keeps a folder APM knows nothing about. The
  folder stays undelivered only while the Harness root holds no `SKILL.md`
  (#1587).

### 9. A Remove from Global retries once per former Claude Code folder — deliberate

- **APM:** an uninstall acts on the profile that `CLAUDE_CONFIG_DIR` selects.
  When the lockfile also records the package under another Claude Code
  folder (the variable was set or unset after a deploy), it deletes the
  selected profile's copies, keeps the package in `apm.yml` and prints
  `from the selected profile only`; repeating it changes nothing (0.38.1,
  0.39.1, fixtures unchanged on 0.39.4; #1973).
- **This route:** on that signal the driver runs the same named uninstall
  once per former Claude Code folder: a `deployments[]` row with
  `target: claude` under a root other than the current one. For `.claude`
  it leaves `CLAUDE_CONFIG_DIR` out of apm's environment, for any other
  root it sets the variable to that root under `HOME`; a root outside
  `HOME` gets no retry. Deploy-state shows such a folder as a muted row
  on Global, and Remove of Global's last skill lists it under `Writes to`.
- **Why:** otherwise Remove of Global's last skill fails on every try until
  the user restores the old variable by hand. A Maestro-side `rm` would
  leave the package in `apm.yml` and the lockfile (#1973; Michiel,
  2026-11-27).
- **Accepted cost:** Maestro changes one variable in the environment it
  hands apm. It never adds a credential.

## Consequences

- **This register is amended in place**, never superseded by a later ADR. That
  breaks the usual one-decision-one-ADR shape on purpose: the value of this
  file is reading the departures as one set, and splitting them across
  ADR-0019 / 0023 / 0027 rebuilds the exact problem #400 was opened to fix.
- The repo's apm driver rules for agents point here, so an
  agent about to depart meets the accepted list before re-deriving APM's model
  from the docs.
- Nothing in this register is user-visible. The release dialog shows the delta
  since the last tag with the author per change (#347) — showing, not telling.

## Rejected alternatives

- **A section in the repo's apm behaviour notes.** Those notes record what apm
  *does*, state in their own header that decisions live in ADRs, and are rewritten
  section by section on every apm upgrade. Departures from APM's *model* do
  not change when apm bumps a version, so an upgrade would churn them for the
  wrong reason.
- **One ADR per departure.** Restores the scattering #400 exists to end.
- **Telling the user that Maestro checks nothing.** A warning that changes no
  behaviour is noise, and it makes the product sound defensive; the release
  dialog already shows what goes out and who wrote it. Michiel, 2026-07-30.
