---
paths:
  - "packages/web/src/**/*dialog*.tsx"
  - "packages/web/src/ui/choice-cards.tsx"
  - "packages/web/src/ui/consent.tsx"
  - "packages/web/src/ui/grouped-list.tsx"
  - "packages/web/src/ui/report.tsx"
  - "packages/web/src/ui/written-to.tsx"
  - "packages/web/src/skills/bulk-deploy-action.tsx"
  - "packages/web/src/harness/harness-confirmation.tsx"
  - "packages/web/src/harness/import-checklist-rows.tsx"
  - "packages/web/src/harness/pasted-prompt-fields.tsx"
  - "packages/web/src/harness/release-delta.tsx"
---

# Dialogs

Read this file whole before you design or change a dialog, its rows or its
Report. It adds to `.claude/rules/design.md`, which binds dialogs too and says
which actions get a confirmation.

## Frame

- Pass `Dialog` its parts; it draws the frame, title, description, footer and
  the order of the body: 560px wide, top-aligned at 96px. Scroll only the body,
  never sideways.
- Keep the description to one or two sentences: what changes, and the run's
  next step when it has one. A confirmation adds what stays, in the same
  paragraph. State each fact once per dialog. Give a form a
  description only when it states what the title and field leave out.
- Drop what only describes the copy, such as files left out or file counts.
  Put what the reader must act on in the new row's detail pane.
- Confirm with a danger button. A dialog that collects input is a form.

## Lists

- Run a list full-bleed in the dialog's one band; put no label or sentence in
  the panel margin. In Publish release the version step fills the band and the
  Pending release table runs full-bleed on the panel below it.
- Build a row with `DialogRow`: at most one trailing value (a badge, a link or
  a `meta` text). Rows with two or more values each are a `DialogTable`. Give
  a list no column headers. Head a group with `DialogGroupHeading`, in gray 11.
  A heading over several groups passes `headsGroups` and is gray 12.
- Build a consent, an item that runs at a cost, with `Consent`: under its row,
  or right under the one field that causes it.
- Offer a choice among a few steps that each produce a value, such as Publish
  release's version step, as `ChoiceCards` in the band. A sentence about the
  choice sits under the cards.

## Outcome of a run

- Show the Report in the dialog that ran the action, worst group first; the
  summary and the run's next step are its description. The dialog stays open.
  A batch confirmation's Report follows in the same dialog.
- When the reader often runs the same form again, offer the next round on the
  Report through `Dialog`'s `again`: a quiet button on the left, with Close as
  the primary on the right. It empties the form in the same dialog.
- Block the action when a check before the press fails and the write needs its
  result; state the failure as the dialog's failure. When the check is
  advisory, warn in the body and let the action run.

## Failures

Pick the form from what the failure is about:

| The failure is about | Form | Placement |
|---|---|---|
| The whole action: it did not run, or one cause stopped every item | **The bar**: `Notice` in its filled form, red for a failure, amber for a warning | The outcome of a run: top of the Report, with the items it covers listed below by name only. A button pressed in the dialog: above the footer |
| One item, or several items with one reason, while the run or the list goes on | **The inline Notice**: `Notice` in its compact form | Under the item's name |
| One field | One line, or a bar when it has a heading and a cause | Under the field |

- "One cause stopped every item" means: no item landed, and one reason with the
  same details covers every item that was tried. Items that were already up to
  date were not tried. Two reasons, or one item that landed, give rows. So does
  a skill that stopped halfway beside a refused one, also when only "Written
  to" names it, and so does a row with its own action.
- Give a dialog row its failure as `problem`; the row draws the inline Notice,
  which announces nothing. A `DialogTable` row takes a list, `problems`, drawn
  under it across every column, one inline Notice per problem. Keep the row's
  action at the end of the row, outside the Notice. A bar stays outside every
  row.
- Give the inline Notice only to an item that can't run, was held back or
  failed, or in Pending release to a skill check finding or an unmerged change,
  in that order. A cost keeps its amber row.
- List a new dialog in `packages/web/src/dialog-contract.test.tsx` with its
  `failedRows`. The typecheck refuses a failed row without a `problem`; a row a
  handed `bar` covers says `"in-bar"`.
