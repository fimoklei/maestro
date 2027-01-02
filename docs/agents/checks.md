# Checks

Each mechanical code rule and what enforces it. A change that adds, changes or
removes a check updates its row here.

| Rule | Enforced by |
| --- | --- |
| Typecheck, lint and affected tests pass before a commit; staged contents that already passed are not checked again | commit gate (`~/.claude/hooks/commit-gate.py`); `verify` in CI |
| A commit that removes a test case says why (`Tests-removed:`) | commit gate |
| Code comments cite no ADR, story ID, home path or workshop document | `comment-guard` in `pnpm lint` |
| No file gains a comment line; a drop is locked into the baseline | `comment-ratchet` in `pnpm lint` |
| Shipped strings and copy catalogues use no retired screen word; the Harness and Deploy-state detail panes' paragraph never says `You can` (Skills and Prompts unchecked) | `copy-guard` in `pnpm lint` |
| Feature code takes status, colour, icon, toast and checkbox from `ui/` | `design-guard` in `pnpm lint` |
| Every tracked text file has LF, also in a default Windows clone | `.gitattributes`; the `lint-windows` job in CI |
| A lint script takes the source files it scans from git's list (`scripts/lib/source-files.mjs`), never from its own folder walk | `tests/unit/lint-file-list.test.ts` |
| Claude Code reads a rule file, `CODING_STANDARDS.md` and `LEARNINGS.md` with the Read tool, not the shell | `scripts/rule-read-guard.mjs`, a hook in `.claude/settings.json` |
| Every rule file has a `paths:` that matches a file | `rules-guard` in `pnpm lint` |
| Every repo path an agent doc names exists, and so does a heading it points at with `→` or `§` in a Markdown file | `doc-paths-guard` in `pnpm lint` |
| A web test types each hand-built server response with `satisfies`; the untyped count only shrinks | `typed-response-ratchet` in `pnpm lint` |
| No focused or skipped test; no test mocks a repo module | Biome `noFocusedTests`, `noSkippedTests`, `no-mock-of-own-module.grit` in `pnpm lint` |
| A test other than a copy module's sibling test spells out no catalogue sentence; the count per file only shrinks | `copy-catalogue-ratchet` in `pnpm lint` |
| Feature code takes each label, heading and text from a copy module; the count per file only shrinks | `copy-literal-ratchet` in `pnpm lint` |
| No text in `packages/web` joins words with a separator character (`·`, `\|`, `—`), the browser tab title excepted; the count per file only shrinks | `copy-separator-ratchet` in `pnpm lint` |
| Two copy modules never export the same text; the duplicate list only shrinks | `copy-duplicate-ratchet` in `pnpm lint` |
| Every copy module has a sibling test and a catalogue | `packages/web/src/copy-test-contract.test.ts` |
| Every element Geist Mono sets keeps page translation off (`translate="no"`), glyphs and text boxes excepted | `packages/web/src/machine-value-contract.test.ts` |
| A Harness detail sentence names only a control its row offers, a band control, or a control in another place | `packages/web/src/harness/stage-copy-controls.test.ts` |
| A source file stays under 800 lines | Biome in `pnpm lint` |
| A module in the type-aware override passes Biome's type-aware rules | Biome override in `pnpm lint`; `tests/integration/lint-rules.test.ts` |
| A failure on a dialog row is an inline Notice with a heading and a message, and no row contains a bar; a new dialog fails until it is listed | `packages/web/src/dialog-contract.test.tsx`; the `ReportGroup` and `GroupedListGroup` types in `pnpm typecheck` |
| A name in a sentence is a `phrase`, a server code has one approved reason, and only `shell/target-name.ts` shortens a target path | the contract tests in `packages/web/src/` |
| Only `ScrollRegion` makes an element scroll | style-rules contract test (`packages/web/src/styles/style-rules.test.ts` → scroll regions) |
| A table screen opens a row after a write only through the write (`opens`, `opensOnRefusal`), never from an effect or a write handler of its own | `packages/web/src/table-screen-open-contract.test.ts` |
| Web product code moves focus only through `placeFocus` | `packages/web/src/focus-contract.test.ts` |
| Anchored floats open below their control; tests reach a float through `test-utils` | `packages/web/src/float-contract.test.ts` |
| In `core`, only `process/run-process.ts` imports `node:child_process` | Biome `noRestrictedImports` override in `pnpm lint` |
| Product code in `packages/` imports Node's path module only in `packages/core/src/folder-chooser/windows-folder-chooser.ts` | Biome `noRestrictedImports` overrides in `pnpm lint`; `tests/integration/lint-rules.test.ts` |
| `knip` starts only through `scripts/knip.mjs` | `tests/unit/lint-memory.test.ts` |
| A script in `scripts/` starts `agent-browser` only through `scripts/lib/agent-browser.mjs` | `tests/unit/agent-browser-start.test.ts` |
| A script in `scripts/` starts PowerShell only through `scripts/lib/windows-processes.mjs` | `tests/unit/powershell-start.test.ts` |
| Only `packages/web/src/ui/search-rows.ts` imports `fuse.js` | Biome `noRestrictedImports` in `pnpm lint`; `tests/integration/lint-rules.test.ts` |
| Tests run in a sandbox home and change env only through `vi.stubEnv` | `tests/unit/test-isolation.test.ts` |
| A script in `scripts/` and an apm canary test give apm a sandbox home only through `sandboxHomeEnv` | `tests/unit/test-isolation.test.ts` |
| The core and integration lanes and every web test that reads files from disk pass on Windows before a merge | the `test-windows` jobs and, for the web tests, the `lint-windows` job in CI, which `verify` needs; `tests/unit/ci-workflow.test.ts`, `tests/integration/test-shards.test.ts` |
| The whole git lane passes on Windows before a merge, split by the times in `tests/git/file-times.json` | the `test-windows-git` jobs in CI, which `verify` needs; `tests/unit/ci-workflow.test.ts`, `tests/integration/test-shards.test.ts` |
| A Windows git job whose tests fail prints what the machine was doing during them; the samples never change the result | `scripts/with-machine-samples.mjs`; `tests/unit/machine-report.test.ts`, `tests/integration/machine-samples.test.ts`, `tests/unit/ci-workflow.test.ts` |
| Every Linux test job in CI reaches its temporary folder through a link, as on a Mac | `tests/unit/ci-workflow.test.ts` |
| Every job in every workflow stops at a time limit: 15 minutes, or the longer one that the test lists for that job | `tests/unit/ci-workflow.test.ts` |
| The same code is not tested twice: a merge starts no test suite. At night the watcher starts the web lane on Windows and the whole suite on macOS, each only when a merge is untested there; each has its own workflow with a read-only token and one run at a time | `.github/workflows/windows-suite.yml`, `.github/workflows/macos-suite.yml` and `.github/workflows/main-watch.yml`, not required checks; `tests/unit/main-suite-workflows.test.ts`, `tests/unit/main-watch.test.ts` |
| A failed test on `main` is reported in one open issue, and an unknown result is started again; the workflow that does so runs only `main`'s code | `.github/workflows/main-watch.yml`; `tests/unit/main-watch.test.ts`, `tests/unit/main-watch-issue.test.ts`, `tests/unit/main-watch-workflow.test.ts` |
| CI runs apm only in a job with no token; a job that writes runs only `main`'s scripts | `tests/unit/ci-workflow.test.ts` |
| A pull request that changes a file the apm driver, gate, capture script or a canary test imports by relative path runs the apm lane | `paths:` in `.claude/rules/apm-driver.md`; `tests/unit/ci-workflow.test.ts` |
| `README.md` names the apm range of `apm-range.json` | `tests/unit/apm-range.test.ts` |
| Only the apm bump automerges, through Renovate | `tests/unit/renovate-config.test.ts` |
| Renovate rebases a pull request only on a conflict, except the apm bump | `tests/unit/renovate-config.test.ts` |
| The apm agent holds only the model key and runs no apm; a job without the key commits only the paths it may change | `tests/unit/apm-agent-workflow.test.ts`, `tests/unit/apm-adapt.test.ts` |
| Every copy reading reads the same on a Repository and on Global | `packages/core/src/deploy-state/copy-reading-parity.test.ts` |
| In `web`, only the `api` module calls `fetch`, no query sets its own `retry`, no second state, router or component library is imported, and a story holds no query or `play` | `fetch-in-http-only`, `no-own-query-retry`, `no-second-library` and `stories-presentational` in `biome-plugins/` |
| Product code names no GitHub token variable | `no-github-token` in `biome-plugins/` |
| No test title says `should` | `no-should-in-test-title` in `biome-plugins/` |
| No `not.toHaveTextContent` takes a pattern that must match the whole text (`/^…$/`) | `no-whole-text-absence` in `biome-plugins/` |
| No file gains a lint or type suppression | `suppression-ratchet` in `pnpm lint` |
| Claude Code never runs a bare `apm uninstall -g`, nor `apm compile` outside a dry run | `scripts/apm-command-guard.mjs`, a hook in `.claude/settings.json` |
| In Claude Code's Bash calls, a failed command anywhere in a pipe sets the exit code; a script started with `bash` keeps its own setting | `scripts/session-pipefail.mjs`, a `SessionStart` hook in `.claude/settings.json` |
| A test, lint or typecheck that Claude Code runs in the background keeps its exit code: no command after it hides a failure | `scripts/background-check-guard.mjs`, a hook in `.claude/settings.json` |
