# Coding standards

- **TDD (`/tdd`) is blocking for code changes:** no Edit or Write to code
  without RED first. Docs-only changes are exempt.
- **UI work is done after a browser check** (the `verify-ui` skill).
- **A red lint or type check is fixed at its cause:** a new `biome-ignore`,
  `@ts-expect-error`, `@ts-ignore` or `@ts-nocheck` needs the operator's yes,
  and the handoff names it.

## Rule files by task

When a rule file's text is not in your context, read it with the Read tool,
not the shell, before starting the task.

- Designing a module, port or interface → the `codebase-design` skill and
  Architecture below
- Writing or running tests, or `pnpm verify` → `testing.md`
- Writing code, or deleting old comments → `comments.md`; a sweep → `/delete-comment`
- Starting a process, using a path from input, parsing an external file or adding an HTTP endpoint → `security.md`
- React component or client-side data access → `frontend.md`
- Writing or changing a string the cockpit shows → `copy.md`
- Changing what `packages/web` renders → `design.md`, read whole, and for a dialog, its rows or its Report also `design-dialogs.md`; before calling it done, the `verify-ui` skill
- Driving `apm` or parsing its lockfile/output → `apm-driver.md`
- Driving `gh` or parsing its output → `gh-driver.md`
- Driving `git`, or building a git test remote → `git-driver.md`
- Writing a script in `scripts/` → `scripts.md`
- Testing a motion → `.claude/rules/motion-testing.md`

**Reviewing a diff:** run `git fetch origin`, then diff against
`git merge-base origin/main HEAD`, working tree included, so the diff holds
only this branch's work. Review against this file and
every rule file whose `paths:` matches a changed file. Cite the file and the rule. A commit that
changes what `packages/web` renders is a finding when neither its body nor a
later commit's body on the branch lists a browser check (`verify-ui` skill).

**Reviewing a new refusal:** name the normal path that reaches it. A refusal
the usual flow hits is a finding.

**Reviewing approved copy:** a string the operator approved on its issue, and
that its copy catalogue lists, is settled. Put a doubt about it in
the report as a question for the operator, not as a finding.

**Reviewing a rule change:** when a diff changes `.claude/rules/**`,
`AGENTS.md` or this file, read every other rule file. A new rule that
contradicts one, and a `paths:` change that stops a rule loading for files its
text names, are findings.

## Architecture

### The three layers

- **`core` — the brains.** Domain model, drift, ports, and the adapters that implement them. Node built-ins (`node:fs`, `node:child_process`) only behind a port. No React, no Hono, no HTTP, no JSX. Product behavior lives here.
- **`server` — the plumbing.** Transport only: Hono routes, Zod at the edge, delegate to `core`. No domain logic, no drift math, no business rules.
- **`web` — the screen.** UI only: React, talks to `server` over HTTP. Never touches the filesystem, never shells out. Takes each status from one server answer and maps it to words; a status that needs two answers combined is core's to return.

Direction: `web` → HTTP → `server` → `core`. Never the reverse. `core` depends on nothing else in this repo.

**`web` imports `core` types; it never copies them.** A value comes from `server` over HTTP.

### Ports & adapters

- Outside-world access (filesystem, `apm` CLI, git) sits behind a **port** (an interface) in `core`.
- Pure logic depends on the port, not the concrete adapter.
- Adapters live in `core`, not `server`.

### Validation

- Validate where data crosses a trust boundary: HTTP requests in `server`, and any parse of external data (lockfiles, `apm.yml`, `apm` output).
- Order: normalize → validate with Zod → pass typed data inward.
- Inside `core`, data is trusted; the boundary already checked it.
- Derive a type from its source: a validated shape from its schema
  (`z.infer`; `z.input` or `z.output` when a transform changes the shape),
  a part of another type with `keyof`, `Pick` or `Extract`. Never keep a
  hand-written twin type.
- A cast on a copy table or a notice needs a test that renders its result.

### Function signatures

- Scrutinise every optional parameter. A caller that omits it gets the default silently; prefer a required parameter over backwards compatibility.

## Checks

| Rule | Enforced by |
| --- | --- |
| Typecheck, lint and affected tests pass before a commit | commit gate (`~/.claude/hooks/commit-gate.py`); `verify` in CI |
| A commit that removes a test case says why (`Tests-removed:`) | commit gate |
| Code comments cite no ADR, story ID, home path or workshop document | `comment-guard` in `pnpm lint` |
| No file gains a comment line; a drop is locked into the baseline | `comment-ratchet` in `pnpm lint` |
| Shipped strings and copy catalogues use no retired screen word; the Harness and Deploy-state detail panes' paragraph never says `You can` (Skills and Prompts unchecked) | `copy-guard` in `pnpm lint` |
| Feature code takes status, colour, icon, toast and checkbox from `ui/` | `design-guard` in `pnpm lint` |
| Every tracked text file has LF, also in a default Windows clone | `.gitattributes`; the `lint-windows` job in CI |
| A lint script takes the source files it scans from git's list (`scripts/lib/source-files.mjs`), never from its own folder walk | `tests/unit/lint-file-list.test.ts` |
| Claude Code reads a rule file, `CODING_STANDARDS.md` and `LEARNINGS.md` with the Read tool, not the shell | `scripts/rule-read-guard.mjs`, a hook in `.claude/settings.json` |
| Every rule file has a `paths:` that matches a file | `rules-guard` in `pnpm lint` |
| Every repo path an agent doc names exists | `doc-paths-guard` in `pnpm lint` |
| A web test types each hand-built server response with `satisfies`; the untyped count only shrinks | `typed-response-ratchet` in `pnpm lint` |
| No focused or skipped test; no test mocks a repo module | Biome `noFocusedTests`, `noSkippedTests`, `no-mock-of-own-module.grit` in `pnpm lint` |
| A test other than a copy module's sibling test spells out no catalogue sentence; the count per file only shrinks | `copy-catalogue-ratchet` in `pnpm lint` |
| Feature code takes each label, heading and text from a copy module; the count per file only shrinks | `copy-literal-ratchet` in `pnpm lint` |
| No text in `packages/web` joins words with a separator character (`·`, `\|`, `—`), the browser tab title excepted; the count per file only shrinks | `copy-separator-ratchet` in `pnpm lint` |
| Two copy modules never export the same text; the duplicate list only shrinks | `copy-duplicate-ratchet` in `pnpm lint` |
| Every copy module has a sibling test and a catalogue; the unpinned list only shrinks | `packages/web/src/copy-test-contract.test.ts` |
| Every element Geist Mono sets keeps page translation off (`translate="no"`), glyphs and text boxes excepted | `packages/web/src/machine-value-contract.test.ts` |
| A Harness detail sentence names only a control its row offers, a band control, or a control in another place | `packages/web/src/harness/stage-copy-controls.test.ts` |
| A source file stays under 800 lines | Biome in `pnpm lint` |
| A module in the type-aware override passes Biome's type-aware rules | Biome override in `pnpm lint`; `tests/integration/lint-rules.test.ts` |
| A failure on a dialog row is an inline Notice with a heading and a message, and no row contains a bar; a new dialog fails until it is listed | `packages/web/src/dialog-contract.test.tsx`; the `ReportGroup` and `GroupedListGroup` types in `pnpm typecheck` |
| A name in a sentence is a `phrase`, a server code has one approved reason, and only `shell/target-name.ts` shortens a target path | the contract tests in `packages/web/src/`; `docs/agents/codebase-map.md` → Contract tests |
| Only `ScrollRegion` makes an element scroll | style-rules contract test (`packages/web/src/styles/style-rules.test.ts` → scroll regions) |
| A table screen opens a row after a write only through the write (`opens`, `opensOnRefusal`), never from an effect or a write handler of its own | `packages/web/src/table-screen-open-contract.test.ts` |
| Web product code moves focus only through `placeFocus` | `packages/web/src/focus-contract.test.ts` |
| Anchored floats open below their control; tests reach a float through `test-utils` | `packages/web/src/float-contract.test.ts` |
| In `core`, only `process/run-process.ts` imports `node:child_process` | Biome `noRestrictedImports` override in `pnpm lint` |
| Product code in `packages/` imports Node's path module only in `packages/core/src/folder-chooser/windows-folder-chooser.ts` | Biome `noRestrictedImports` overrides in `pnpm lint`; `tests/integration/lint-rules.test.ts` |
| `knip` starts only through `scripts/knip.mjs` | `tests/unit/lint-memory.test.ts` |
| A script in `scripts/` starts `agent-browser` only through `scripts/lib/agent-browser.mjs` | `tests/unit/agent-browser-start.test.ts` |
| Only `packages/web/src/ui/search-rows.ts` imports `fuse.js` | Biome `noRestrictedImports` in `pnpm lint`; `tests/integration/lint-rules.test.ts` |
| Tests run in a sandbox home and change env only through `vi.stubEnv` | `tests/unit/test-isolation.test.ts` |
| A script in `scripts/` and an apm canary test give apm a sandbox home only through `sandboxHomeEnv` | `tests/unit/test-isolation.test.ts` |
| The core and integration lanes and every web test that reads files from disk pass on Windows before a merge | the `test-windows` jobs and, for the web tests, the `lint-windows` job in CI, which `verify` needs; `tests/unit/ci-workflow.test.ts`, `tests/integration/test-shards.test.ts` |
| The whole git lane passes on Windows before a merge, split by the times in `tests/git/file-times.json` | the `test-windows-git` jobs in CI, which `verify` needs; `tests/unit/ci-workflow.test.ts`, `tests/integration/test-shards.test.ts` |
| Every Linux test job in CI reaches its temporary folder through a link, as on a Mac | `tests/unit/ci-workflow.test.ts` |
| The same code is not tested twice: a merge starts no test suite. At night the watcher starts the web lane on Windows and the whole suite on macOS, each only when a merge is untested there; each has its own workflow with a read-only token and one run at a time | `.github/workflows/windows-suite.yml`, `.github/workflows/macos-suite.yml` and `.github/workflows/main-watch.yml`, not required checks; `tests/unit/main-suite-workflows.test.ts`, `tests/unit/main-watch.test.ts` |
| A failed test on `main` is reported in one open issue, and an unknown result is started again; the workflow that does so runs only `main`'s code | `.github/workflows/main-watch.yml`; `tests/unit/main-watch.test.ts`, `tests/unit/main-watch-issue.test.ts`, `tests/unit/main-watch-workflow.test.ts` |
| CI runs apm only in a job with no token; a job that writes runs only `main`'s scripts | `tests/unit/ci-workflow.test.ts` |
| A pull request that changes a file the apm driver, gate, capture script or a canary test imports by relative path runs the apm lane | `paths:` in `.claude/rules/apm-driver.md`; `tests/unit/ci-workflow.test.ts` |
| `README.md` names the apm range of `apm-range.json` | `tests/unit/apm-range.test.ts` |
| Only the apm bump automerges, through Renovate | `tests/unit/renovate-config.test.ts` |
| The apm agent holds only the model key and runs no apm; a job without the key commits only the paths it may change | `tests/unit/apm-agent-workflow.test.ts`, `tests/unit/apm-adapt.test.ts` |
| Every copy reading reads the same on a Repository and on Global | `packages/core/src/deploy-state/copy-reading-parity.test.ts` |

Run from the repo root:

- `pnpm test:affected` while building. On a branch that merged no other
  branch, push after the last commit and read CI: the commit gate already ran
  the affected tests.
- Before pushing a branch that merged other branches, merge `origin/main`
  into it, then run `pnpm lint`, `pnpm typecheck` and
  `pnpm test:affected --since origin/main`.
- `pnpm test:affected` and the commit gate leave the git lane to CI. After a
  change to code that runs git or to a file in `tests/git/`, run the matching
  git test files by name.
- CI runs the full suite on the pull request, so skip `pnpm test` and
  `pnpm verify` locally unless asked, also when a change reaches every lane
  (`vitest.config.ts`, a test helper): push and read CI. A sub-agent brief
  repeats this line instead of naming its own test commands. An issue's
  acceptance criterion that names `pnpm test`, `pnpm test:web` or
  `pnpm verify` is met by green CI.

## Adding a rule

When the operator corrects the same mistake in code twice, propose its rule here
or in its rule file, and add it once the operator approves. For a rule a linter, a script or a test can check, propose that check
(`scripts/comment-guard.mjs` is the model), add it once the owner approves, and
list it under Checks. A contract test that reads source files is such a check
when the rule binds source to rendered behaviour (`dialog-contract.test.tsx` is
the model); review it as a check, not a breach. A rule file holds only
judgement calls. Scope a new rule file with `paths:`.
