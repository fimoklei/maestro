---
name: verify-ui
description: Browser check of a cockpit change in `pnpm smoke` and Storybook — screenshots per state and theme, narrow width, 200% zoom, the primary flow. Use before calling any change to what `packages/web` renders done, or before committing it.
---

# Verify a cockpit change

Run every step for a change that alters what `packages/web` renders. The check
is done when step 8's commit-body list names every screen, state, theme, width
and zoom the change touches, and each state you could not reach.

1. Start `pnpm smoke` in the background: this worktree's own ports, sandbox
   config, connect gate. Then bring the cockpit to the state the change shows
   (**Reach a state**).
2. Screenshot the changed UI with `agent-browser --session maestro-<worktree folder>`,
   in each theme (**Drive the browser**). Take a state screenshot after its
   motion's duration has passed, or with reduced motion emulated
   (`ab set media <theme> reduced-motion`), so a half-faded element is never
   read as a bug.
3. Screenshot every state the change touches (loading, empty, failure,
   disabled, selected, the longest realistic name) in the changed component's
   stories, in each theme. Add a missing state as a story. A state only the data-fetching screen shows: screenshot it in
   smoke, or name it as not reached. Start Storybook in the background with
   `pnpm --filter @maestro/web storybook --ci --no-open --exact-port`: it
   serves `http://127.0.0.1:6006`, or exits when that port is taken (then add
   `-p 6007`). Open
   `<url>/iframe.html?id=<story id>&viewMode=story&globals=theme:dark` (story
   ids: `<url>/index.json`).
4. Read changed copy at a narrow width (`ab set viewport 390 844`) and at 200%
   zoom (`ab set viewport 720 450 2`: a 1440×900 window at 200%), in one theme.
   At 390px on the real screen, also give each changed row its longest realistic
   value, such as a name or the folder path
   `~/Library/Application Support/claude-work/skills`. Every other text in that
   row stays readable. Where no scenario seeds a long value, stub the read
   (**Reach a state**).
5. Compare against the design source (`design.md` → Sources), run its four
   tests, then judge density, alignment and consistency. Fix each mismatch
   and screenshot again; done
   when a fresh screenshot shows none. Name in chat, as you see it, every
   defect a screenshot shows outside the change, with its screenshot and an
   offer to open an issue.
6. Click through the screen's primary flow once in smoke.
7. Run the `verify-in-smoke` checks before treating the screenshot as proof.
8. Save each screenshot under `~/Pictures/maestro/<branch>/`. In chat, give each as
   a full `file:///Users/…` link (Windows: `file:///C:/Users/…`) on its own line, without backticks. In the commit
   body, list what the check covered: each screen, state, theme, width and zoom.
   Name each state you could not reach. List a screenshot as checked only after
   you opened it. Put many on one HTML page and open a screenshot of that page.
9. Stop the run with `pnpm smoke:stop`, stop Storybook, then close this
   worktree's browser: `agent-browser --session maestro-<worktree folder> close`.

## Reach a state

| The change shows | After `pnpm smoke`, run |
| --- | --- |
| A first-run screen | Nothing more: stop here. |
| A connected screen | `pnpm smoke:ready` |
| A deploy, Harness, Prompts or category state | `pnpm smoke:ready --scenario <name>[,<name>]` (each scenario and what it seeds: `pnpm smoke:ready --list`) |
| A newer or older release after seeding | `pnpm smoke:release <tag>` |
| A dialog change | `pnpm smoke:dialogs`: it seeds, opens and screenshots every dialog's first state in both themes; `--only "update target"` tours only the dialogs whose tour name contains it. A busy state or a Report still takes step 6's click-through. |
| A state no scenario seeds, or a write's answer the dialog never asks for | A stubbed route (below). Name the state as stubbed in step 8. |
| A refused action, or a screen still waiting for an answer | `stub-fetch.js` (below). Name the state as stubbed in step 8. |

- `smoke:ready` waits up to 60 s for the cockpit and prints its URL: run it
  straight after `pnpm smoke`, with no wait loop.
- Stub the route before the action, its body always read from a file:
  `ab network route "<route glob>" --body "$(cat <file>.json)"`;
  `ab network unroute` ends it. A write's real answer comes from the API:
  after `--scenario global-folders`, `curl` a `POST /api/deploy/bulk` of
  `code-review` to Global (headers `content-type: application/json` and
  `origin: <cockpit URL>`) into the file, then route
  `"**/api/deploy/bulk"`: code-review comes back refused while its
  v1.1.0 copy stays in both folders.
- `ab network route` answers at once and with status 200. To refuse or hold a
  request, load `stub-fetch.js` on an open cockpit page:
  `ab eval "$(cat .claude/skills/verify-ui/stub-fetch.js)"`. A reload removes it.
  - Refuse: `ab eval 'stub.refuse("/api/harness/promote", 502, { error: "promote-failed" })'`,
    then press the action; `stub.answer("<path>")` ends it. Use only a code
    that the server function behind this action returns: find its `return` in
    `packages/core/src`. Take its status from
    `packages/server/src/error-responses.ts`. The type and the copy table
    also list codes of other actions.
  - Hold: start on a page that has not read the answer yet. Run
    `ab eval 'stub.hold("/api/inventory/primitives"); stub.go("/inventory/skills")'`,
    screenshot the waiting state, then `stub.release("<path>")`. `stub.go`
    opens a screen without a reload.
- In smoke, `gh` reads reach GitHub and its pull-request writes stop in
  the sandbox (`scripts/smoke-gh.mjs`), so a proposal opens no pull
  request.
- Smoke's git pushes land in a local copy, with and without `--scenario`:
  press a write that pushes. The connected Harness reads that copy too, taken
  from GitHub when `pnpm smoke` started. A push to any other repository
  outside the sandbox is refused, and the cockpit shows it as failed.

## Drive the browser

Repeat the session through a function, never a variable:
`ab(){ MSYS_NO_PATHCONV=1 agent-browser --session maestro-<worktree folder> "$@"; }`.
The prefix stops Git Bash from rewriting a `/` in an `eval` into a Windows
path; give file paths as `C:/…`.

Before the first press on a screen, wait until its rows stand:
`ready(){ ab wait --fn "document.querySelector('main [aria-busy=true]')===null && document.querySelector('[aria-label=\"$1\"]')!==null"; }`.
Chain the steps with `&&`, so a step that finds nothing stops the run.

| To | Run |
| --- | --- |
| Switch theme | `ab set media dark` or `ab set media light` |
| Read a region as text | `pnpm cockpit:snapshot "<selector>" [path]`, the path without its leading slash (`inventory/skills`; Git Bash rewrites `/inventory/skills`), never a bare `agent-browser snapshot`; the open detail pane is `'aside[aria-label$=" detail"]'` |
| Open a hover card | `pnpm cockpit:hover "<selector>"`: it hovers the element and prints the open card's text; screenshot after it |
| Measure alignment | `pnpm cockpit:boxes "<selector>" ["<selector>" …]`: one call prints, per selector, every match's box and whether their left edges line up, on the page the session has open (smoke or Storybook) |
| Paste a file into a field | `pnpm cockpit:paste "<selector>" <file>`; it prints the field's value |
| Check a write's done sentence | `pnpm cockpit:announcements start` before the press and `pnpm cockpit:announcements` after it: each change of the status region, with its time |
| Tick a row and open its bulk dialog | `ready "Select code-review" && ab find label "Select code-review" click && ab find role button click --name "Deploy skills" && ab wait '[role=dialog]'`; on the Harness screen the label ends in the type, `Select test-plan skill` |
| Pick a dialog's target | `ab find role combobox click --name "Target" && ab wait '[role=option]' && ab find role option click --name "Global" && ab wait --text "Writes to"` |
| Find a screen's path | `packages/web/src/shell/screens.tsx` |
| Sort a column | The button inside its `th`; a click on the header cell itself sorts nothing: `ab eval '[...document.querySelectorAll("th")].find((e) => e.textContent.trim() === "<header>").querySelector("button").click()'` |
| Scroll a region (a table, a dialog, the detail pane) | Only once its content outgrows it: `ab eval` reads its `scrollHeight` above its `clientHeight`; at 200% zoom pick the tallest dialog. Scroll with the wheel over the region, `ab mouse move <x> <y>` then `ab mouse wheel <px>` (`ab scroll` moves the window only), read `scrollTop` back, then screenshot for the new pixel positions. |
