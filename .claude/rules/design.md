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
every screen.

## Sources

- **Design system** — `.impeccable/design.json`, managed via `/impeccable`. Chain: `design.json` → `packages/web/src/styles/tokens.css` (ships) → `DESIGN.md` (regenerated, never hand-edited). On token conflict, `design.json` wins.
- **Flow screens** — Claude Design, via `DesignSync` (`list_projects`, `get_file`), read live by default.

Never take design values (colour, size, spacing) from a flow screen; build from the tokens.

## Accessible labels

- Include the visible label's words in the accessible name, in the same order
  and at the start. Name icon-only controls by their action and landmarks by
  their content. Review the name with the control or region it describes.
- Give fields visible labels; hints supplement them. Show status meaning in
  text as well as colour. Name link destinations in the link text.

## Design rules

**Reuse.** Before building an element, look in `packages/web/src/ui/` and
its stories; build from the module that fits. Done when every element in the
change comes from `ui/`, or the handoff names the new one and why no existing
module fits. When none fits, measure what Vercel and Linear do; add
the new pattern to this section before building it.

**Lists in a dialog.** Run a dialog's list full-bleed in one band: edge to
edge of the panel, on gray 2, with an edge border above and below; put no
label or sentence in the panel margin. Give each row `h-dialog-row` (40px): the
name in Geist medium, a divider between rows, no vertical line or frame, and at
most one trailing value (a badge, a link or a `meta` text). Give a list no
column headers; rows with two or more values each are a table, with one 32px
header row of column names in `meta`, gray 11. Head a group with its name and
count in `meta`, gray 11, with no background or rule; a Report's group heading
adds its status dot. Put a consent row, one that runs at a cost, directly under
its row, on amber 3 with an amber 7 rule, unchecked. Show one band per dialog;
in Publish release the version step fills the band and the Pending release
table runs full-bleed on the panel below it.

**Choice cards.** Offer a choice among a few steps that each produce a value,
such as Publish release's version step, as `ChoiceCards` in the band: a
fieldset headed like a group, one card per option on gray 1 with a gray 7
border, a native radio and the option's word over its value in mono, the
chosen card bordered in gray 12. Cards share the row and wrap at a narrow
width. A sentence about the choice sits under the cards in `meta`, gray 11.

**Meaning and emphasis.**
- Give a column, badge, glyph and word one meaning on every screen.
- Use Geist Mono only for what the user types or copies: a version, tag,
  path, ref, hash or command. In running text, set it with
  `InlineMachineValue`, tinted `gray-12` at 8% so it shades any surface.
- Make an action a button or link, never bold text.
- Use colour only for status. Use blue only for focus, selection and links.
  Keep the primary action neutral (slate 12).
- Put at most one coloured mark in a row.

**Status.**
- Show a status badge as a `GLOSSARY.md` word plus its family's dot. A mark
  without a visible word keeps its family's glyph.
- Show one status badge per row: the worst reading of the row's own state.
  Put the others in the detail pane. A column that reads a separate fact, such
  as the GitHub column, shows its own Unknown badge when that read failed.
- Show an unknown reading as an Unknown badge, never as a notice.
- Add a word to a table's Status column only when the reader's next action
  differs from every word already there. State any other new fact in the
  detail pane.

**Disclosure.**
- Keep a row to one line. Put the summary in the hover card and the rest in
  the 360px detail pane.
- List in a row's ⋮ menu and pane foot only the actions its state calls for;
  omit the rest. The Status hover card states that state and names the next
  action.
- Give a detail pane three to seven facts and one paragraph explaining the
  state.
- Give a fact at most one action button beside its value, and only for an
  action that changes that fact.

**Failures.**
- State a failure in a `Notice` after its cause, with one action named by its
  exact control label. A warning the reader can continue past may omit its
  action.
- Give a ✕ close control, `Close {heading}`, only to a notice at the top of
  the panel that states the outcome of the reader's own action. Give none to a
  notice that states a current condition, or to one in a dialog, a table row,
  the detail pane or a field slot. After a dismissal, move focus to the next
  such notice's ✕, else to the screen's `Re-read {screen name}` control.
- Keep the previous rows on screen after a failed read. Recover with the
  screen's `Re-read {screen name}` control, never a page reload.

**Feedback and dialogs.**

Pick the form from this table. Add no other form, and no banner.

| Kind | Form | Placement |
|---|---|---|
| Failure or warning about one control, row or region | `Notice` | After its cause. In a dialog: above the footer. In the detail pane: after the facts and paragraph, before the sub-list |
| Screen-wide failure | `Notice` | Top of the panel content |
| Field hint | One sentence in slate 11 `meta` | Between the label and the field |
| Field error | One `✕` line in red 11. A refusal with a heading and a cause is a `Notice` in the same slot | Under the field |
| Information | `Notice` at `info` | In the region it describes |
| Status of data | Badge in the row, mark in the pane | The row |
| Busy | Spinner | The pressed button, the row's ⋮ icon, or the re-read control |
| Success in view: the row changed in place and shown, or its detail pane open | The row's new status, or the new row after an add, plus the done sentence in the status region | The row |
| Success not in view: the row, or an item under it, left; a Filter or a collapsed group hides it, or the result is on the clipboard or GitHub | Toast with the done sentence, success only, no action | The screen the write ends on |
| Confirmation | Dialog, 560px | Top-aligned at 96px |
| Outcome of a run in a dialog | Report in the dialog that ran the action, 560px, worst group first; the summary and the run's next step are the description | The dialog stays open |

- Show a field error on submit and clear it once the field is valid. Check a
  field that names a folder right after the pick.
- Confirm only Remove, Delete, Unregister, Withdraw proposal, Withdraw from
  release, Publish release, Restore and Discard change; confirm each with a
  danger button. Propose change, Deploy and Update run without one. A dialog that collects input is a
  form.
- Treat proposing a deletion as Delete: confirm it, alone or in a batch. A
  batch without a deletion runs at once. Open a batch confirmation at 560px;
  its Report follows in the same dialog.
- Build every dialog on `Dialog`: one width, `max-w-dialog-frame` (560px),
  top-aligned at 96px; in a window under 30rem high (`short-window:`) the
  offset goes and the whole dialog scrolls. Use a gray 1 panel with
  `p-dialog` (20px) padding. Put the title in the body, `text-heading`
  semibold in gray 12, with no header band and no ✕; Escape and the leave
  control close it. Put the description 8px under it: one or two sentences in
  gray 11, the dialog's `aria-describedby`. End with a footer band on gray 2
  with a top border, the leave control leading and the action trailing. Label
  the leave control `Cancel` before the action runs and `Close` once an
  outcome or failure shows; a lone `Close` is primary. Keep the title,
  description and footer in place and scroll only the body, never sideways.
- Build every dialog body in one order: the description (what changes, and
  the run's next step when it has one), fields on the panel, the band, folds
  and the closing sentence below the band, then a notice above the footer for
  a failure or a warning only. State each fact once per dialog. Give a form a
  description only when it states what the title and field leave out.
- Block every way of closing a dialog while its action runs: the leave
  control stays focusable with `aria-disabled`, its tooltip the busy label.
  Ignore a click outside once a field has changed.
- Block the action when a check before the press fails and the write needs
  its result; state the failure as the dialog's failure. When the check is
  advisory, warn in the body and let the action run.
- Drop what only describes the copy, such as files left out or file counts.
  Put what the reader must act on in the new row's detail pane.
- Open no dialog, alert or toast on load. One exception: a Propose changes
  run still going reopens its dialog, with its progress so far.

**Waiting and freshness.**
- Redesign any action that would take over 10 s. Show no progress bar without
  real progress.
- Move only through the named motions in `ui/motion.ts` (ADR-0037):
  - float-in: an anchored float (row menu, actions menu, category menu, view
    options, hover card) opening and closing, and the selection bar
    appearing. Never a dialog.
  - row-arrive: the rows that replace the skeleton after a pressed Re-read or
    a screen's first read. Never after a read nobody pressed.
  - write-pulse: a write running on a row (its ⋮ spins) rings the row's
    status dot, and band 2's dot while any write on the screen runs; three
    rings, then still.
  - count-roll: a band 2 summary count whose figure changes while shown. A
    count that appears or leaves does not roll.
  - pane-enter: the detail pane opening and closing. Selecting another row
    while it is open moves nothing.
  - row-settle: a write whose done sentence the status region says, on every
    row it touched at once, once its read lands; never a failed write. The
    word dips, the dot shifts colour, and a Good, Attention or Failed row
    glows in its family's step 3; that glow may add a second coloured surface
    to the row for its 1.6 s.
  - toast-in: a toast appearing and leaving.
- Under reduced motion keep only the spinner moving.

**Keyboard and screen reader.**
- Open a menu button with Enter, Space or Down Arrow, landing on the first
  item.
- Make every pointer target at least 24×24px. Hold every screen at 200% zoom
  and a narrow width.

**Frame.**
- Build a screen as one of three frames: sidebar plus panel, the connect gate,
  or Settings.
- Put the primary action in band 1, right of the title; Re-read, Filter and
  Display in band 2, icon-only; a row's actions in its ⋮ menu and at the foot
  of its detail pane; actions on a selection in the floating selection bar.
- Put no button in a table row. A link to an external page may sit in one.
- Link a row's own GitHub page from a `GitHub` column: GitHub's mark in slate
  11, named `View {name} on GitHub`, mouse only; the same destination is a ⋮
  item for the keyboard. No GitHub page: empty cell. In a fact, link the value.
- Fit a table to its panel at every width; never scroll it sideways. On a
  narrow panel hide secondary columns, least important first, at the latest
  at the width of the columns still shown plus 8rem. Keep the name,
  Status, checkbox and ⋮ columns; the name column takes the rest. Show every
  hidden column's value in the row's detail pane or ⋮ menu.