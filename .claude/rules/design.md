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

- **Design system** — `.impeccable/design.json`, managed via `/impeccable`. Chain: `design.json` → `packages/web/src/styles/tokens.css` (ships) → `DESIGN.md` (regenerate it with `/impeccable document` in the change that edits `design.json`; never hand-edit it). On token conflict, `design.json` wins.
- **Flow screens** — Claude Design, via `DesignSync` (`list_projects`, `get_file`), read live by default.

Never take design values (colour, size, spacing) from a flow screen; build from the tokens.

## Accessible labels

- Include the visible label's words in the accessible name, in the same order
  and at the start. Name icon-only controls by their action and landmarks by
  their content. Review the name with the control or region it describes.
- Give each field one visible label. Show status meaning in
  text as well as colour. Name link destinations in the link text.

## Design rules

**Reuse.** Before building an element, look in `packages/web/src/ui/` and
its stories; build from the module that fits. Done when every element in the
change comes from `ui/`, or the handoff names the new one and why no existing
module fits. When none fits, measure what Vercel and Linear do; add
the new pattern to this section before building it.

**Lists in a dialog.** Run a dialog's list full-bleed in one band, on gray 2
with an edge border above and below; put no label or sentence in the panel
margin. Build a row with `DialogRow`: at most one trailing value (a badge, a
link or a `meta` text), and a consent, one that runs at a cost, under its row
on amber 3 with an amber 7 rule. A consent caused by one field sits right
under that field, inset, on amber 3 with an amber 7 border. Build both with
`Consent`. Give a list no column headers; rows with two
or more values each are a `DialogTable`. Head a group with
`DialogGroupHeading`. Show one band per dialog; in Publish release the version
step fills the band and the Pending release table runs full-bleed on the panel
below it.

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
- Give each value its own element and space them in the layout: a heading and
  its count, a path and its state. Never join them with a character (`·`, `|`,
  `—`). The browser tab title is the exception.
- Open a section with its heading alone: no small label above it, no number
  before it.
- Use colour only for status. Use blue only for focus, selection and links.
  Keep the primary action neutral (slate 12).
- Put at most one coloured mark in a row. Exception: a `DialogTable` row draws
  one inline Notice, each with its own mark, per problem.

**Search match.** While the search box holds text, set the matched part of a
Name, Description or Category cell apart with `MarkedText`: medium weight and
gray 12, no colour, no background, inside the cell's own text so a screen
reader reads the word whole. Name already reads medium and gray 12, so there
the rest of a matching name drops to regular weight and gray 11; a name without
a match keeps its look. A Description whose first match starts past its 20th
character starts up to three words before it, after a leading `…`; with an empty box
the cell shows its start again. A row that matched only in a hidden column
shows no mark. Measured: `docs/research/2229-search-highlight.md`.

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
- List the worst first in a hover card that lists only some of a set.
- Give a detail pane at most seven facts and one paragraph explaining the
  state.
- Give a fact at most one action button beside its value, and only for an
  action that changes that fact.

**Failures.**
- State a failure in a `Notice` after its cause, with one action named by its
  exact control label. A warning the reader can continue past may omit its
  action. An inline Notice has no action.
- In a dialog, pick the form from what the failure is about:

  | The failure is about | Form |
  |---|---|
  | The whole action: it did not run, or one cause stopped every item | **The bar**: `Notice` in its filled form, red for a failure, amber for a warning |
  | One item, or several items with one reason, while the run or the list goes on | **The inline Notice**: `Notice` in its compact form under the item's name, with a mark, a coloured heading and a rule on the left, no fill |
  | One field | One line, or a bar when it has a heading and a cause, under the field |

- "One cause stopped every item" means: no item landed, and one reason with the
  same details covers every item that was tried. Items that were already up to
  date were not tried. Two reasons, or one item that landed, give rows. So does
  a skill that stopped halfway beside a refused one, also when only "Written
  to" names it, and so does a row with its own action.
- Give a dialog row its failure as `problem`; the row draws the inline Notice,
  which announces nothing. A `DialogTable` row takes a list, `problems`, drawn
  under it across every column, one inline Notice per problem. Keep the row's
  action at the end of the row, outside the Notice. Never put a bar inside a
  row. `packages/web/src/dialog-contract.test.tsx` enforces this for every
  dialog: list a new dialog there with its `failedRows`. The typecheck refuses
  a failed row without a `problem`; a row a handed `bar` covers says `"in-bar"`.
- Give the inline Notice only to an item that can't run, was held back or
  failed, or in Pending release to a skill check finding or an unmerged change,
  in that order. A cost keeps its amber row.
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
| Failure or warning about one control or region | `Notice` | After its cause. In the detail pane: after the facts and paragraph, before the sub-list |
| Failure of a whole action in a dialog | The bar | The outcome of a run: at the top of the Report, with the items it covers listed below by name only. A button pressed in the dialog: above the footer |
| Failure of one item in a dialog | The inline Notice | Under the item's name |
| Screen-wide failure | `Notice` | Top of the panel content |
| Secondary explanation | Tooltip, reachable by keyboard. A consequence of the action stays visible text | The control it explains |
| Field error | One `✕` line in red 11. A refusal with a heading and a cause is a `Notice` in the same slot | Under the field |
| Information | `Notice` at `info` | In the region it describes |
| Status of data | Badge in the row, mark in the pane | The row |
| Busy | Spinner | The pressed button, the row's ⋮ icon, or the re-read control |
| Success in view: the row changed in place and shown, or its detail pane open | The row's new status, or the new row after an add, plus the done sentence in the status region | The row |
| Success not in view: the row, or an item under it, left; a Filter or a collapsed group hides it, or the result is on the clipboard or GitHub | Toast with the done sentence, success only, no action | The screen the write ends on |
| Confirmation | Dialog, 560px | Top-aligned at 96px |
| Outcome of a run in a dialog | Report in the dialog that ran the action, 560px, worst group first; the summary and the run's next step are the description | The dialog stays open |

- Put only the label and the error of a field or checkbox on the page.
- Show a field error on submit and clear it once the field is valid. Check a
  field that names a folder right after the pick.
- Confirm only Remove, Delete, Unregister, Withdraw proposal, Withdraw from
  release, Publish release, Restore and Discard change; confirm each with a
  danger button. Propose change, Deploy and Update run without one. A dialog that collects input is a
  form.
- Treat proposing a deletion as Delete: confirm it, alone or in a batch. A
  batch without a deletion runs at once. A batch confirmation's Report follows
  in the same dialog.
- Pass `Dialog` its parts; it draws the frame, title, description, footer
  and the order of the body. Keep the description to one or two sentences:
  what changes, and the run's next step when it has one. State each fact once
  per dialog. Give a form a description only when it states what the title and
  field leave out. Scroll only the body, never sideways.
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
- Move only through the named motions in `ui/motion.ts` (ADR-0037, ADR-0039,
  ADR-0040):
  - float-in: an anchored float (row menu, actions menu, category menu, view
    options, hover card, select, tooltip) opening and closing, by pointer or
    keyboard focus, and the selection bar appearing. Never a dialog.
  - row-arrive: the rows, or a table screen's empty state, that replace the
    skeleton after a pressed Re-read or a screen's first read. Never after a
    read nobody pressed, never for the no-match state, never for an empty
    state in a dialog or on Settings.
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
  - press: a button, a nav item, a select trigger, a row's ⋮, the Harness
    menu button, a band 2 count chip or a segment of a segmented control held
    down (`:active`) scales to 0.97 and springs back on release. Never while
    disabled, `aria-disabled` or busy, so a ⋮ whose row's write runs stays
    still.
  - dialog-enter: every dialog opening, once on mount, also one that reopens
    on load: the backdrop fades in, the panel fades in and scales from 0.97.
    Closing stays instant; the Report and focus never wait on it.
  - notice-in: a warning or error `Notice` that answers the operator's own
    action appearing, once, on every screen and in every dialog. Never a
    notice that shows on load, an info notice or a success notice; a notice
    that leaves goes at once. `Notice` owns it: pass its `trigger`, and add no
    motion on a screen. A failed read passes the screen's `readTrigger`. In a
    dialog, the bar and the inline Notices of a Report move in, and so does one
    under a listed row; one in a group of items that can't run stays still.
    A refusal that can mount again without a new press carries its error
    through `answering` (`useWriteAction` does so), so it moves in once.
  - connect-land: the connect gate reaching its connected state, once, for
    found, joined and scaffolded: the success notice rises 8px, and the path,
    the categories checkbox and the continue button rise 4px as one block. The
    title and the card stay still, and focus never waits on it.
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
- Show each band 2 value whole or not at all, never cut. Parts give way in this
  order: labels, facts by rank, the search to an icon, then the counts with the
  summary word. The status dot and the read age never go.
- Put no button in a table row. A link to an external page may sit in one.
- Open every anchored float (tooltip, hover card, menu, select) below its
  control; above it only when the space below runs out as it opens. It keeps
  that side while open.
- Link a row's own GitHub page from a `GitHub` column: GitHub's mark in slate
  11, named `View {name} on GitHub`, mouse only; the same destination is a ⋮
  item for the keyboard. No GitHub page: empty cell. In a fact, link the value.
- Fit a table to its panel at every width; never scroll it sideways. On a
  narrow panel hide secondary columns, least important first, at the latest
  at the width of the columns still shown plus 8rem. Keep the name,
  Status, checkbox and ⋮ columns; the name column takes the rest. Show every
  hidden column's value in the row's detail pane or ⋮ menu.