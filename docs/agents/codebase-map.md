# Codebase map

Where to look first. Layer rules and package shape: `CODING_STANDARDS.md` → Architecture.

- **Packages**: one dir per domain feature under `packages/*/src/<feature>/`
  (deploy, drift, registry…). `tests/` holds the unit, integration and git-lane tests, fixtures and helpers.
- **Product docs**: `docs/brief.md` holds the thesis and the bet; `docs/research/`
  files are named by the issue that asked.
- **Harness repositories on GitHub**: `fimoklei/harness` is the operator's
  private, live Harness. `fimoklei/maestro-test-harness` is the public canary
  Harness: the real-apm canaries and the fixture captures install from it with
  no token. Its skills sit in `skills/` at `v0.5.x` and in `.apm/skills/` at
  `v0.6.0`. Plain `pnpm smoke` seeds its inventory from the local clone at
  `~/harness`; `MAESTRO_SMOKE_INVENTORY=<path>` names another.
- **The operator's running cockpit** comes from the main checkout, not this
  worktree: run `pnpm cockpit:url` there (`git worktree list` names it).
- **Adapter wiring** (which real class backs a port): `nodeUseCasePorts()` in
  `packages/core/src/node-use-case-ports.ts`. Routes: `packages/server/src/routes/<feature>-routes.ts`;
  the Harness reads, refresh and release in `harness-routes.ts`, every other
  Harness write (promote, delete, withdraw, proposal, import, prompt) in
  `harness-authoring-routes.ts`. Screen paths: `packages/web/src/shell/screens.tsx`.
- **Harness git**: the port in `packages/core/src/harness/read-harness-state.ts`,
  `HarnessGitAdapter` in `harness-git.ts` (no `-adapter` file), the git steps
  that differ by primitive type in `harness-primitive-git.ts`, and what differs
  by type (path, branch, listing) in `harness-primitive.ts`. `gh`:
  `gh-cli-adapter.ts` beside it.
- **Commits Maestro makes in the Harness**: `commitSubjectsOnto` in
  `packages/core/src/harness/harness-primitive-git.ts`; only the scaffold
  commits elsewhere, in `packages/core/src/inventory/harness-scaffold-git.ts`.
- **Deploy, update, remove, retry**: in `packages/core/src/deploy/`, one use
  case per file: `deploy-skill.ts`, `update-target.ts`,
  `remove-deployed-skill.ts`, `retry-target-operation.ts`. They write through
  `SelectionWriter` in `apply-selection.ts`; `apm-cli-driver.ts` runs apm.
  Routes: `packages/server/src/routes/deploy-routes.ts`. On screen:
  `update-target-action.tsx` and `remove-skill-flow.tsx` in
  `packages/web/src/deploy-state/`, `bulk-deploy-action.tsx` and
  `bulk-remove-skill-action.tsx` in `packages/web/src/skills/`.
- **Harness disk and release**: where a primitive sits on disk, and the link
  refusal, in `packages/core/src/harness/harness-primitive-dir.ts`
  (`inspectPrimitiveEntry`); the diff from the latest release in
  `release-delta.ts`; the released skills and prompts Inventory lists in
  `packages/core/src/inventory/released-primitives.ts`. The Prompts screen:
  `packages/web/src/prompts/`.
- **What counts as skill content** (bytecode, apm's pin marker, operating-system
  files and `.git` never do): `packages/core/src/skill-content/`. Every
  comparison of skill files takes its `SkillTree`. The line endings a copy gets
  in the Harness: `landing.ts` there.
- **Drift / Behind**: read in `packages/core/src/drift/` (from `apm outdated`);
  served by `/api/drift` in `deploy-routes.ts`, not a `drift-routes.ts`. The
  per-skill readings feed `packages/web/src/drift/drift-view-model.ts`; the
  target's Behind comes from the Deploy-state read, never the drift list, and
  lives in `packages/web/src/deploy-state/target-status.ts`.
- **Shared building blocks** (components, hooks, status tokens):
  `packages/web/src/ui/`; its stories show each state.
- **What a screen's status region says** (busy label, done sentence, loaded
  sentence, the toast a write becomes): `packages/web/src/ui/screen-status-model.ts`,
  fed by `useScreenStatus` in `screen-status.tsx`.
- **Visible sentences**: `packages/web/src/<feature>/*-copy.ts` (`busy-copy.ts` in `ui/`).
  Grep those modules first.
- **Harness strip status text**: `packages/web/src/harness/harness-view-model.ts`;
  `harness-view.tsx` only renders it.
- **Harness row and pane actions**, in `packages/web/src/`: a row menu's
  actions in `harness/row-actions.ts` (labels in `ui/control-labels.ts`), the
  presses in `harness/use-harness-presses.ts` (writes through
  `ui/use-write-action.ts`), the dialogs in `harness/harness-dialogs.ts` (words
  in `harness/dialog-copy.ts`, `ui/busy-copy.ts`, `harness/notice-copy.ts`),
  the pane buttons in `ui/foot-actions.tsx` and `ui/gated-button.tsx`. Flow
  tests build on `harness/harness-flow-fixture.tsx`.
- **A runtime value from `core` in `web`**: export it on a `core` subpath
  (`packages/core/package.json` → `exports`) and add that subpath to
  `RUNTIME_CORE_SUBPATHS` in `tests/integration/web-core-import-boundary.ts`.
- **Contract tests** in `packages/web/src/` check every feature module at once.
  They list source files only through `source-file-names.ts`.
  A new dialog, table screen, named sentence or server code can fail one you
  did not touch:
  - `dialog-contract.test.tsx`: every dialog runs on `Dialog`; it reads each
    dialog's source.
  - `table-screen-contract.test.tsx`: every table screen runs on `TableScreen`,
    with the shared Status card, name cell and row actions.
  - `name-contract.test.tsx`: a template with a name in it is a `phrase`, or
    stays plain text with its reason in `PLAIN`, keyed by file.
  - `reason-contract.test.ts`: one approved reason per server code.
  - `target-name-contract.test.ts`: only `shell/target-name.ts` shortens a
    target path.
- **Paths**: join, compare and split a path only through
  `packages/core/src/filesystem/path-form.ts` (`@maestro/core/path-form` in
  `web`); where a path is converted: ADR-0041.
- **Error code** → status: `packages/server/src/error-responses.ts`; → sentence:
  a table keyed by the same code, in several copy modules per feature. Find
  them by the error type or the code: `git grep -n "<code>" -- packages/web/src`.

## Start from

Copy the nearest example below; the contract tests above check the result.

| To add | Start from |
| --- | --- |
| A confirm dialog | `packages/web/src/registry/unregister-dialog.tsx`, its story `packages/web/src/registry/unregister-dialog.stories.tsx` and its opener `packages/web/src/registry/unregister-repository-action.tsx` |
| A dialog with a field | `packages/web/src/settings/add-category-dialog.tsx` and its opener `packages/web/src/settings/add-category-action.tsx` |
| A table screen | `packages/web/src/registry/repositories-view.tsx` with `packages/web/src/registry/repositories-columns.tsx` |
| A copy module | `packages/web/src/inventory/waiting-change-copy.ts`, its sibling test `packages/web/src/inventory/waiting-change-copy.test.ts` and its catalogue `packages/web/src/inventory/waiting-change-copy.copy.md` |
| A read route | `packages/server/src/routes/inventory-routes.ts` |
| A write route with refusals | `packages/server/src/routes/category-routes.ts` |
| A server error code | the error type in `packages/core/src/`, then `pnpm typecheck`: it names each status, sentence and fixture table that lacks the code |
| A smoke scenario | the `SCENARIOS` list in `scripts/smoke-scenarios.mjs` |
| A guard or a contract test | `CODING_STANDARDS.md` → Adding a rule names the models |
