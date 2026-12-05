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

- **Copy** — `.claude/rules/copy.md`. Every user-facing word the cockpit shows is written and reviewed against it.

## Accessible labels

- Include the visible label's words in the accessible name, in the same order
  and at the start. Name icon-only controls by their action and landmarks by
  their content. Review the name with the control or region it describes.
  One sanctioned exception: the sidebar's Harness button is named
  **Harness menu**, as `GLOSSARY.md` defines it.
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

**Menus from a control.** In a dialog, float the category menu from the
control that opens it with `AnchoredFloat`, as Linear does: 4px under the
control, flipped above it where the space below runs out, scrolling inside
the window. A field's menu takes the field's width; a row control's menu is
240px, aligned to the control's end. It moves no row and closes on Escape or
a press beside it, with focus back on the control.

**Meaning and emphasis.**
- Give a column, badge, glyph and word one meaning on every screen. Say
  `Re-read` for reading again, never `Refresh` or `Retry check`.
- Set a name (skill, repo, target, bundle, person) inside a sentence in Geist
  medium `text-gray-12` against regular `text-gray-11` body text, with
  `InlineName`; build such a sentence as a `phrase`. Never set a name in mono;
  make it a link only when it opens that thing. A heading, title, button or
  label keeps the name as plain text. In a sentence set in a status ink,
  such as a toast, the name keeps that ink and gains weight only.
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
- Use the five families: Good ✓ green, Attention ↑/⚠ amber, Failed ✕ red,
  Unknown ? slate, Neutral slate. Neutral and Unknown differ by word only.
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
- Build a table's hover card, and the card on a sub-list row's mark, in one
  order: the status badge, with the row's machine value beside it; the body
  in `text-gray-12`; the read age in `text-gray-11` behind a divider, only
  when known. Declare a table's card on the column; the data table draws it.
  Open it on hover; on the keyboard's active row open one card only: the
  Status card, or the table's named fallback (such as Targets) while Display
  hides Status. Open a mark's card on hover and on the mark's focus; a first
  Esc closes that card alone. Put no control in it. Keep it inside the
  panel, an inline gutter from its edge.
- List in a row's ⋮ menu and pane foot only the actions its state calls for;
  omit the rest. The Status hover card states that state and names the next
  action.
- Build every detail pane in one order: three to seven facts, one paragraph
  explaining the state, the notice, then the sub-list. A fact is a label in
  slate 11 `meta` beside a short value, in a two-column grid. A sub-list row is
  32px: mark, name, machine value, ⋮.
- Build every dialog body in one order: the description (what changes, and
  the run's next step when it has one), fields on the panel, the band, folds
  and the closing sentence below the band, then a notice above the footer for
  a failure or a warning only. State each fact once per dialog. Give a form a
  description only when it states what the title and field leave out.
- Fold a sub-list's rows with `SubListGroup`: the list's last item, one 32px
  button in the Tab order with the chevron in the mark slot, then the label
  and its count in `text-gray-11`. Name it `{label}, {count}`; `aria-expanded`
  carries the state. Its rows sit in a list inside the item.
- Fix the pane's foot and scroll only its content. The foot holds the row's ⋮
  items that the pane does not place beside their fact or in a notice. Show
  at most two as 32px buttons: the pane's primary, and the item that edits
  the row's own content (`edit`, such as Edit prompt). Put every other item
  behind one 32px ⋯ at the foot's right end, named `Actions for {name}`, in ⋮
  order, danger items last after a separator; a foot with nothing left over
  has no ⋯. Keep in the foot as a button a blocked item with a cause, as a
  `GatedButton`.
- Give a fact at most one action button beside its value, and only for an
  action that changes that fact.
- Choose the pane's one primary by state, not position: an unfinished
  operation's retry in its notice, else Import local edits on Local edits,
  else Update target on a behind target, else none. A pane whose ⋮ order already
  leads with the next step (Skills, Harness) makes its first enabled item, or
  the item whose write runs, primary.
- Show the pane beside the table at every width, never over it; the table
  hides secondary columns to make room. On a panel under 44rem, too narrow
  for the name, Status and ⋮ beside the pane, the pane takes the table's place.
- Close the pane on Esc, ✕ or a press outside it; a press on a table row or in
  an open menu or dialog keeps it open. Return focus to the row, unless the
  press landed on another control.

**Failures.**
- State a failure in a `Notice` after its cause, with one action named by its
  exact control label. A warning the reader can continue past may omit its
  action.
- Never move focus to a notice when it appears. Never remove a notice on a
  timer.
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

- Pick a write's success form by first match: the dialog keeps its Report →
  the Report alone; the result stays in view → the row; else → a toast.
  In view means shown on the open screen without scrolling or changing screen.
- Name several items in a done sentence by count, never by name. Never pair a
  toast with a row change.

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
  offset goes and the whole dialog scrolls. Use a
  gray 1 panel with `p-dialog` (20px) padding. Put the title in the body, `text-heading` semibold in gray 12,
  with no header band and no ✕; Escape and the leave control close it. Put the
  description 8px under it: one or two sentences in gray 11, the dialog's
  `aria-describedby`. End with a footer band on gray 2 with a top border, the
  leave control leading and the action trailing. Label the leave control
  `Cancel` before the action runs and `Close` once an outcome or failure
  shows; a lone `Close` is primary. Keep the title, description and footer
  in place and scroll only the body, never sideways.
- Block the action when a check before the press fails and the write needs
  its result; state the failure as the dialog's failure. When the check is
  advisory, warn in the body and let the action run.
- Open focus on Cancel in a destructive dialog, on the first field in a form,
  else on the panel. Return focus to the control that opened it; after an
  add, to the new row.
- Block every way of closing a dialog while its action runs: the leave
  control stays focusable with `aria-disabled`, its tooltip the busy label.
  Ignore a click outside once a field has changed.
- Keep the dialog border gray 7; status shows in the content, never the
  border. Open a dialog that can show a Report at 560px.
- Close a dialog that adds a row, such as Register repository, once the
  add succeeds. Keep no success notice in it and offer
  no "add another" control. Show the new row in its natural place with its
  status. On a screen with a detail pane, select the row and open its pane.
- Build a checklist in a dialog as a form with its list in the band. Give
  each group a `fieldset`: a legend in `meta` with its count over 40px rows,
  each a native checkbox plus the name. Check what can run by default; put a
  consent row under the row it belongs to, unchecked. Show a
  row that cannot run with an `aria-disabled` checkbox, still focusable. Keep
  a row to one line: its cost or reason follows the name in slate 11 `meta`,
  right-aligned, and wraps only when long. A row may end in one 24px control
  that sets a value of that row only; a row that cannot run has none. Name the checked count
  in the confirm, live, from two rows up (`Import 3 skills`; one row reads
  `Import skill`), and block it when nothing is checked. Add no
  select-all.
- Drop what only describes the copy, such as files left out or file counts.
  Put what the reader must act on in the new row's detail pane.
- Open no dialog, alert or toast on load. One exception: a Propose changes
  run still going reopens its dialog, with its progress so far.

**Waiting and freshness.**
- Show nothing under 1 s. Show the spinner in the pressed control at once for a
  write. Show skeleton rows in the table's shape after 1.3 s for at least
  0.5 s; at once for a pressed re-read.
- Redesign any action that would take over 10 s. Show no progress bar without
  real progress.
- Label a busy button `{Verb}ing…` from `busy-copy.ts`. Show no word for a read
  outside a dialog.
- Give every table screen one icon-only `Re-read {screen name}` control.
- Show a freshness line only beside data that ages. Date the oldest reading
  and keep it ticking.
- Animate only what floats, by opacity alone. Under reduced motion keep only
  the spinner moving.

**Keyboard and screen reader.**
- Keep focus visible on something at all times.
- Build every table as a grid: one Tab stop, arrows inside, Enter opens the
  row's detail pane.
- Open a menu button with Enter, Space or Down Arrow, landing on the first
  item.
- Keep an unavailable control focusable with `aria-disabled`. A button keeps
  its plain label; its tooltip states why on hover and focus, and is its
  description (`GatedButton`, `IconButton`). Draw no cause beside it. Accept
  that a touch screen shows no tooltip. A menu item carries its plain label
  and no reason. A ⋮ or ⋯ menu keeps
  only an item another write or an unsettled read locks; it omits the rest.
- Make every pointer target at least 24×24px. Hold every screen at 200% zoom
  and a narrow width.
- Mount one `role="status"` region per screen before its content changes. Set
  `aria-busy` on a region while it reads.
- Announce through that region only: a read when its skeleton appears, then
  `{Screen name} loaded.`; a write's busy label, then `{Done word} {name}.`
  Never announce what a toast or a notice already says. Never rename a busy
  control.

**Frame.**
- Build a screen as one of three frames: sidebar plus panel, the connect gate,
  or Settings.
- Give the panel frame a 244px sidebar, two 48px bands, one table and a 360px
  detail pane. Scroll only the content.
- Put the primary action in band 1, right of the title; Re-read, Filter and
  Display in band 2, icon-only; a row's actions in its ⋮ menu and at the foot
  of its detail pane; actions on a selection in the floating selection bar.
  Below 1024px a band-1 action beside the primary shows its icon alone
  (`BandAction`); the primary keeps its label.
- Build band 2 on `BandRow`: on the left the summary (a dot in the worst
  state's family, then the counts above 0 or the summary word; a count whose
  0 blocks a band 1 action shows at 0 until every count is 0), the screen's
  facts, then the read age (clock icon named `Read`, then the age); separators
  between the three; an optional search first, then its controls, on the right. On a
  narrow band shrink the search from 15rem to 12rem, then give way in this
  order: the facts' labels (icon and value stay), whole facts by the screen's
  own drop ranks, lowest first (the Skills fact on Skills last), the search into an
  icon named by its action, then the counts. A table with no Status column
  shows a summary only for *Not read yet*, *Read failed* or *Offline*: that
  word and a dot in its family; otherwise band 2 starts with the facts.
  Never drop the summary dot where a summary shows, or the read age.
- Put no button in a table row. A link to an external page may sit in one.
- Let a count in a Settings list row link to the screen it counts, filtered
  to that row. Name the link `{count} {things} in {row}`, like
  `3 skills in Planning`.
- Link a row's own GitHub page from a `GitHub` column: GitHub's mark in slate
  11, named `View {name} on GitHub`, mouse only; the same destination is a ⋮
  item for the keyboard. No GitHub page: empty cell. In a fact, link the value.
- Order a table's columns: checkbox, name, Status, secondary columns,
  GitHub, ⋮.
- Fit a table to its panel at every width; never scroll it sideways. On a
  narrow panel hide secondary columns, least important first, at the latest
  at the width of the columns still shown plus 8rem. Keep the name,
  Status, checkbox and ⋮ columns; the name column takes the rest. Show every
  hidden column's value in the row's detail pane or ⋮ menu.

**Tokens.**
- Use only the documented colour pairs. A new pairing enters `design.json` and
  the contrast test first.
