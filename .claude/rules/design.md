---
paths:
  - "packages/web/src/**/*.tsx"
  - "packages/web/src/**/*.css"
  - "packages/web/index.html"
  - ".impeccable/**"
  - "DESIGN.md"
---

# Design source

Read this file whole before you design or change a screen. Every section binds
every screen. Designing or changing a dialog, its rows or its Report → also
read `.claude/rules/design-dialogs.md` whole.

## The four tests

A rule below settles the case it names. Where no rule speaks, or two pull
apart, these tests decide, and the earlier test wins. Accessibility holds over
all four.

1. **Squint.** Blur the screen: the state or action the operator must deal
   with still stands out first.
2. **One next step.** Each area shows at most one primary, and it is the step
   the state calls for.
3. **Proximity.** Each control and message sits beside the thing it changes or
   describes, and nearer to it than to anything else.
4. **Subtraction.** Take each element away in turn: it stays only when an
   operator would decide differently without it.

- **Built screen** (code in `packages/web`): run them on a screenshot of every
  changed state. Done when each test names the element that passes it, or the
  fix you made.
- **Mock** (a canvas, prototype or drawing): apply them while you draw, then hand
  it over unrendered. The operator's look at it is the check.

## Sources

- **Design system** — `.impeccable/design.json`, managed via `/impeccable`. Chain: `design.json` → `packages/web/src/styles/tokens.css` (ships) → `DESIGN.md` (regenerate it with `/impeccable document` in the change that edits `design.json`; never hand-edit it). On token conflict, `design.json` wins.
- **Flow screens** — Claude Design, via `DesignSync` (`list_projects`, `get_file`), read live by default. Take layout and flow from them, and every value (colour, size, spacing) from the tokens.
- **Elements** — `packages/web/src/ui/` and its stories. Build from the module that fits. Done when every element in the change comes from `ui/`, or the handoff names the new one and why no existing module fits. When none fits, measure what Vercel and Linear do; add the new pattern to these rules before building it.

## Meaning and emphasis

- Give a column, badge, glyph and word one meaning on every screen.
- Show at most one primary button in band 1 and one in the work area below it
  (table, selection bar and detail pane together). While the selection bar
  shows a primary beside the detail pane, the pane has none. On a narrow panel
  the pane covers the bar and keeps its own.
- Use colour only for status. Use blue only for focus, selection and links.
  Keep the primary action neutral (gray 12).
- Put at most one coloured mark in a row. Two exceptions: the row-settle glow,
  and a `DialogTable` row's inline Notices.
- Use Geist Mono only for what the user types or copies: a version, tag,
  path, ref, hash or command. In running text, set it with
  `InlineMachineValue`.
- Make an action a button or link, never bold text.
- Give each value its own element and space them in the layout: a heading and
  its count, a path and its state. The browser tab title alone may join them
  with a character.
- Let the layout explain. Before you add a second line to a section heading or
  row, try a clearer name, a better group or a closer place. Add the line only
  for a consequence, cause or limit the layout can't show.
  Put no text beside or under a screen title, and no small label or number
  before a heading.
- Mark a search match in a Name, Description or Category cell with
  `MarkedText`: weight and gray 12, no colour or background. A row that matched
  only in a hidden column shows no mark.

## Status

- Show a status badge as a `GLOSSARY.md` word plus its family's dot. A mark
  without a visible word keeps its family's glyph.
- Show one status badge per row: the worst reading of the row's own state.
  Put the others in the detail pane. A column that reads a separate fact, such
  as the GitHub column, shows its own Unknown badge when that read failed.
- Show an unknown reading as an Unknown badge, never as a notice.
- Add a word to a table's Status column only when the reader's next action
  differs from every word already there. State any other new fact in the
  detail pane.

## Disclosure

- Keep a row to one line. Put the summary in the hover card and the rest in
  the 360px detail pane.
- **Omit or block.** In a row's ⋮ menu and pane foot, omit an action its state
  does not call for. Block an action that belongs there but must wait, such as
  on a read or an open proposal: keep it in place, with the cause in its
  button's tooltip. Where the sentence beside the button states the cause, the
  tooltip leaves it out (`copy.md` → Blocked control). Block a screen's or
  dialog's own action the same way.
- The Status hover card states the row's state and names the next action. When
  it lists only some of a set, list the worst first.
- Give a detail pane at most seven facts and one paragraph explaining the
  state.
- Give a fact at most one action button beside its value, and only for an
  action that changes that fact.

## Frame

- Build a screen as one of three frames: sidebar plus panel, the connect gate,
  or Settings.
- Put the primary action in band 1, right of the title; Re-read, Filter and
  Display in band 2, icon-only; a row's actions in its ⋮ menu and at the foot
  of its detail pane; actions on a selection in the floating selection bar.
- On a Settings page, put Re-read in band 1, left of the primary action.
- Show each band 2 value whole or not at all, never cut. Rank each fact by how
  soon it may leave; `ui/fit-band.ts` holds the order. The status dot and the
  read age never go.
- Put no button in a table row. A link to an external page may sit in one.
- Link a row's own GitHub page from a `GitHub` column: GitHub's mark in gray
  11, named `View {name} on GitHub`, mouse only; the same destination is a ⋮
  item for the keyboard. No GitHub page: empty cell. In a fact, link the value.
- Fit a table to its panel at every width; never scroll it sideways. Give each
  secondary column a `priority`, least important hidden first; the name,
  Status, checkbox and ⋮ columns stay. Show every hidden column's value in the
  row's detail pane or ⋮ menu.

## Feedback

Pick the form from this table, or for a dialog from the one in
`.claude/rules/design-dialogs.md`. Add no other form, and no banner.

| Kind | Form | Placement |
|---|---|---|
| Failure or warning about one control or region | `Notice` | After its cause. In the detail pane: after the facts and paragraph, before the sub-list |
| Screen-wide failure | `Notice` | Top of the panel content |
| Field error | One `✕` line in red 11. A refusal with a heading and a cause is a `Notice` in the same slot | Under the field |
| Information | `Notice` at `info` | In the region it describes |
| Secondary explanation | Tooltip, reachable by keyboard. A consequence of the action stays visible text | The control it explains |
| Status of data | Badge in the row, mark in the pane | The row |
| Busy | Spinner | The pressed button, the row's ⋮ icon, or the re-read control |
| Success in view: the row changed in place and shown, or its detail pane open | The row's new status, or the new row after an add, plus the done sentence in the status region | The row |
| Success not in view: the row, or an item under it, left; a Filter or a collapsed group hides it, or the result is on the clipboard or GitHub | Toast with the done sentence, success only, no action | The screen the write ends on |

- Give a failure `Notice` one action, named by its exact control label. A
  warning the reader can continue past may omit its action. An inline Notice
  has no action.
- Give a ✕ close control, `Close {heading}`, only to a notice at the top of
  the panel that states the outcome of the reader's own action. Every other
  notice stays until its condition ends. After a dismissal, move focus to the
  next such notice's ✕, else to the screen's `Re-read {screen name}` control.
- Keep the previous rows on screen after a failed read. Recover with the
  screen's `Re-read {screen name}` control, never a page reload.
- Put only the label and the error of a field or checkbox on the page.
- Show a field error on submit and clear it once the field is valid. Check a
  field that names a folder right after the pick.
- Confirm only Remove, Delete, Unregister, Withdraw proposal, Withdraw from
  release, Publish release, Restore and Discard change. Treat proposing a
  deletion as Delete, alone or in a batch. Propose change, Deploy, Update and
  a batch without a deletion run without a confirmation.
- Open no dialog, alert or toast on load. One exception: a Propose changes
  run still going reopens its dialog, with its progress so far.

## Waiting and motion

- Redesign any action that would take over 10 s. Show no progress bar without
  real progress.
- Move only through the named motions in `ui/motion.ts`. Before you add a
  motion or place one somewhere new, read its `purpose` in
  `.impeccable/design.json` → `extensions.motion`: it says when the motion
  runs and when it must not. A new motion amends ADR-0037 first.
- `Notice` owns its own motion. Pass its `trigger`; a failed read passes the
  screen's `readTrigger`. A refusal that can mount again without a new press
  carries its error through `answering` (`useWriteAction` does so), so it moves
  in once.
- Under reduced motion keep only the spinner moving.

## Accessibility

- Include the visible label's words in the accessible name, in the same order
  and at the start. Name icon-only controls by their action and landmarks by
  their content. Review the name with the control or region it describes.
- Give each field one visible label. Show status meaning in text as well as
  colour. Name link destinations in the link text.
- Open a menu button with Enter, Space or Down Arrow, landing on the first
  item.
- Make every pointer target at least 24×24px. Hold every screen at 200% zoom
  and a narrow width.
