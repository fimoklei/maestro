---
paths:
  - "**/*.test.ts"
  - "**/*.test.tsx"
  - "tests/**"
  - "**/vitest.config.*"
---

# Testing principles

## Hard rules

- **Preserve behavioural claims.** When an existing test fails during a change,
  restore green without reducing the behaviour it proves. Remove or weaken a
  claim only when the user approves a requirement change, the issue or spec
  records it, or another test already proves it; name that in the handoff.
  Deleting assertions or loosening matchers never fixes production code.
- **Before removing a test as a duplicate,** break each claim it asserts with
  `node scripts/mutate.mjs <plan.json> --all`; a remaining test goes red for
  every one.
- **Layout is proven in a browser, not happy-dom.** Verify a CSS or layout
  change with an `agent-browser` measurement.
- Repeat the mutation audit only after a bug reaches `main` that the suite
  should have caught; `docs/research/739-mutation-audit.md` records how.

## Choosing a lane

- Pure (`pnpm test:core`): a sibling file, no fs, git or network. A test with
  no source sibling (a route, a script) goes in `tests/unit/`. Default; most
  tests live here.
- Web (`pnpm test:web`): a sibling `.test.tsx`; `fetch` stubbed.
- Integration (`tests/integration/`): a journey across modules with real I/O.
  Anything that drives APM or reads real lockfiles lands here.
- Git (`tests/git/`): the test creates a real repository. CI runs this lane; run
  a matching file by name after a change to code that runs git. After adding a git
  test file or making one much slower or faster, run `pnpm git-test-times <run>`
  with the number of the pull request's green CI run: it writes the measured
  seconds to `tests/git/file-times.json`.
- Storybook stories are documentation, not coverage.

## Running tests

- One file, for TDD red/green: `./node_modules/.bin/vitest run <path-from-repo-root>`,
  without `--root` (it breaks the root config's project globs).
- All worktrees on a computer share the test slots, one on Windows and two on a
  Mac: a full run, a lane, `pnpm test:affected` and the commit gate queue for
  one. An affected run first runs the tests that scan the source, outside the
  queue. A run whose every filter is an existing test file starts at once, so name
  each file by its path.
- `[test queue] Waiting for a test slot` means other runs use the memory: let
  the run wait, and never start a second one. `The queue stayed full` in a
  blocked commit means no test failed: retry the commit.
- Coverage: run `pnpm test:coverage` whole. With `--project` the report is empty
  (`Unknown% ( 0/0 )`) without a warning.
- `vitest run` hides the `console.log` of a passing test: add
  `--reporter=verbose` when the printed output is the point.
- Types: `pnpm typecheck`.
- `pnpm verify` fails on an export only tests use. Test through the real entry
  point, or remove the `export`.

## When to write which test

- New pure function or module → pure test, sibling.
- New multi-module behaviour → integration test.
- A job whose value is the chain (register then read it back) → one
  integration test carrying the whole chain.
- New test green before the fix → drop to the unit that owns the behaviour, and
  build a git fixture from `git init` plus `remote add`, since `git clone`
  already writes tracking config. Never bend the environment to force RED.
- Bug fix → reproduce first, in the layer where the bug lives. When in doubt: pure.

## What a test proves

- Test behaviour through the public interface. A test must survive a refactor
  that keeps behaviour.
- A test written to guard a refactor passes before it, so prove it RED another
  way: remove each line it guards, see it fail, restore the line.
  Prove several lines in one run with `node scripts/mutate.mjs <plan.json>`
  (plan shape: `scripts/mutate.d.mts`): each mutation runs in its own clone.
- A component's callback props are its public interface; asserting that
  `onClose` was called is fine.
- Never test a private function, assert call counts or order of internal
  calls, or verify through a side channel.
- Never test a trivial function whose test only restates the code, nor that a
  route delegates to `core`.
- Query a sentence that holds a name with `sentence("…")` from
  `packages/web/src/test-utils.tsx`, never `getByText` or a negative
  `queryByText` of the whole sentence.
- Outside a copy module's sibling test, take a sentence from the copy function;
  never retype it.

## Fakes

- Start a new test in the core composition (`composeUseCases`) over the
  in-memory adapters (`*.fake.ts`, `tests/helpers/in-memory-app.ts`,
  `tests/helpers/deploy-world.ts`). Use the real disk or git only through
  `tests/helpers/node-app.ts`. Fake outside-world ports only.
- Type every hand-built server response with `satisfies` and its
  `@maestro/core` type, or build it from a typed fixture.

## File size and naming

- Split when the tests fall into groups that do not share setup: one file per
  group, named for the group, never one file per `describe`.
- Before a third test builds the same fixture inline, extract one shared helper.
- Descriptions state behaviour without "should".
