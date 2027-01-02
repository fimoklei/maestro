---
paths:
  - "packages/web/src/**/*-copy*.ts"
  - "packages/web/src/ui/control-labels.ts"
  - "packages/server/src/request-bodies.ts"
---

# Copy

Applies to every word the cockpit shows, and to the server's request-shape
messages, not their `detail`.

Write for a developer who knows git and a terminal but not APM. Each text lets
that reader understand what is happening, what their action changes and what
they can do next.

For shipped strings this file outranks `unslop`. Where they disagree, follow
this file.

Where this file is silent, follow the
[Microsoft Writing Style Guide](https://learn.microsoft.com/style-guide/welcome/).
This file and `GLOSSARY.md` win where they differ from it.

## Write a screen

Write copy one screen at a time, with every state of that screen in view.

1. Check the implemented behaviour: what each control does, what finished, what
   stays unchanged and what blocks progress. Trace each fact a text states to
   the code line that makes it true. A fact that neither code nor a decision
   settles is `unverified`: keep it out of the text and list it as an open
   question. A text shown across a stage or a group holds for every status in
   it: check it against each one, and list each status it misstates as an open
   question.
2. Fill the **term table**: one row per action and per thing on the screen,
   with the one word it gets and every place that word shows. Before a word
   enters the table, grep `packages/web/src/ui/control-labels.ts` and
   `GLOSSARY.md` for it. When the word already names another action or thing,
   choose a different word or give the conflict to the operator as an open
   question. Different actions get different words.
3. Write every text of every state from the term table. Write a sentence that
   holds a count as a whole sentence for zero, for one and for many, and check
   it with the longest realistic name.
4. Run the **cut pass** over every text, hints and tooltips included. Name what
   the reader would get wrong or couldn't decide without it.
   - No answer: delete the text.
   - Helpful but secondary: move it to a tooltip (`design.md`).
   - A fact stated twice on the screen: keep it once, beside the action it
     affects.
   - What an action deletes, replaces or can't undo stays visible.

   The pass is done when every text left has an answer. When you show the
   screen to the operator, list each text the pass deleted or moved.
5. Run the **clarity pass** over every sentence, one at a time. A label,
   heading, title and chip keep the form the Forms table gives.
   - Order the text: the one fact the reader needs now, then the step, then
     the context that changes their choice.
   - Give each sentence one idea. An aside inside a sentence becomes its own
     sentence; two sentences about the same thing become one.
   - Open a sentence with the action or the thing that changes, then say what
     happens to it: `Withdrawing the proposal discards …`, `The skill in your
     clone stays as it is`.
   - Make the sentence as short as it gets with its meaning and its recovery
     step intact.

   The pass is done when every sentence has been read against these four
   lines. When you show the screen to the operator, give each sentence the
   pass changed with its text before the pass.
6. Read each text aloud as the reader meets it: in its place on the screen,
   with the texts around it. It reads as the short, plain English a
   well-made app prints, in whole sentences, and matches the Approved side of
   Calibration.
7. Ask the three questions of the screen as a whole. Each text answers the
   one its job needs; the texts around it answer the rest.
   - Does the reader understand what this means?
   - Does the reader know what the action changes?
   - Does the reader know what is possible next?
8. Check the whole screen against the term table: an action has the same verb
   in its row name, its sentence, its button, its tooltip and its dialog.

## Principles

- **Match the words to the behaviour.** A control that changes data reads as a
  change; a control that only shows reads as a view.
- **Write from the reader's task.** Say what the reader can achieve. Describe
  an internal process only when it helps the reader choose.
- **State the consequence before the action.** Say whether it adds, replaces,
  shares or deletes, and what it leaves alone.
- **Give each text its own job.** A heading names the subject or the outcome.
  The body adds the context the reader needs. A button names the action. Each
  says what the others leave out.
- **Write plain, literal words in the active voice.** State what is true and
  stop there: `A deploy takes the latest release.`, without `, not the …`.
- **Keep text that already works.** Rewrite for understanding, consistency or
  usability. Taste alone is no reason.

## Names and reuse

- Use the screen names and terms in `GLOSSARY.md`, and the exact label of a
  control, read from its label constant.
- Name a control in a sentence only when the reader cannot see it beside that
  sentence: an icon-only control, a menu item, or a control on another screen.
  Write `Select {label}`, and add the screen when the control is on another
  screen. Where the control sits beside the sentence, say what the reader can
  do and let the control name itself.
- A failure notice is the exception. Its body names the control that recovers,
  as `Select {label}`, also when that control is the notice's own button. Where
  nothing is left to recover, the heading stands alone.
- A detail pane's paragraph is the other exception. It names the foot control
  that takes the next step as `Select {label}.`, never `You can …`.
- Name the external place when the cockpit has no control for the next action
  (`Merge it on GitHub.`).
- The Change column states what a change does; the Status states only where it
  stands.
- Before writing a sentence, read the screen's copy module, and grep
  `packages/web/src` for the control, status or thing the sentence names. Reuse
  a shipped sentence with the same meaning word for word when it passes the
  three questions. When it fails, write a new one and report the shipped one to
  the operator, who files a tracker issue for it.
- Approved sentences live in the copy module's catalogue (`<module>.copy.md`),
  which its sibling test renders. Apply new copy as you write it; the operator
  reviews every text of the branch once, before the merge, against the
  catalogue diff. After a wording change, run `pnpm copy:update`.
- When you retire a screen word, add the old word to `scripts/copy-guard.mjs`.
  List only a word that is wrong in every screen use; a word with a second
  meaning stays with review.

## Register

- Write calm, factual statements and commands.
- End a sentence in a full stop. A heading, title, label, chip and legend take
  none.
- Write sentence case: a capital for the first word, for a `GLOSSARY.md` name
  and for a control label named in a sentence.

## Forms

| Kind | Form | Example |
|---|---|---|
| Notice | A failure or a block. A band shows one notice: the one that blocks most. Notices with the same action become one notice that lists each part in `detail`. The heading names what the product could not do, or the step that fixes it. The body gives the next step available, and the cause when the reader needs it. Leave the body out where the heading says it all | `Couldn't read Harness categories` |
| Detail sentence | Useful cause or recovery context in one or two sentences | `Pull request #45 was closed without merging. Select Reopen proposal to continue it.` |
| Status chip | The word `GLOSSARY.md` gives the reading. A new word is short, has no verb and enters `GLOSSARY.md` first | `Not yet proposed`, `Behind` |
| Control label | Verb plus object, naming the result. One word where the row or dialog beside it names the object; the accessible name then carries the object. A control that acts on more than its own row says how far in words | `Create pull request`; `Copy` in the row `Copy Harness categories`; `Remove from all 3 targets` |
| Row sentence | Only when the row's name and control leave out a consequence, cause or limit: one or two sentences that state it | `Your list stays as it is when the Harness changes.` |
| Blocked control | A button keeps its plain label and says once what to do first: in the row sentence where one sits beside the button, otherwise in its tooltip. A menu item keeps its plain label and no cause | `Create pull request`, beside it `Add or copy at least one category before creating a pull request.`; without a row sentence, tooltip `Add a category.` |
| Group header meta | The fact, no routine read age. What the group is compared with is a tooltip on its name | `Not released yet`; tooltip `Compared with v2.0.0` |
| Empty state | `No {things} yet`, then one short sentence that says how to begin. It names the first step, and leaves out a route that applies only under a condition | `Add a category or copy categories from the Harness.` |
| Tooltip cause | The tooltip and description of a blocked button without a row sentence: one short command that says what to do first, or the cause when the reader can do nothing | `Add a category.`; `Wait for pull request #46.` |
| Dialog | Title and confirm button share a verb with the control that opens the dialog. A dialog that acts on a subject the reader already chose titles `{Verb} {name}`, or `{Verb} {object} for {name}` where the verb carries its own object; where the control label ends in a phrase, wrap the name inside it: `Withdraw {name} from release`. A dialog that asks the reader to choose the subject titles `{Verb} a {thing}`. Confirm button `{Verb} {thing}`. The description states what changes in at most two sentences, then what stays. Put no loose sentence below the facts | `Delete {skill}` / `Delete skill`; `Withdraw proposal for {skill}` / `Withdraw proposal`; `Withdraw {skill} from release` / `Withdraw from release`; `Add a category` / `Add category`; `Your targets keep the skill until you update them.` |
| Accessible name | Visible words first, in the same order (`design.md`) | `Skills table` |
| Request-shape message | `Nothing was {done}. Reload the page, then {do it} again.` Its `detail` names the expected shape for a developer; never show it in the cockpit | see `packages/server/src/request-bodies.ts` |

## Calibration

The operator's own corrections: each pair is a text the operator rejected
and the text the operator approved. Before writing, read them all and match the
Approved form. One pair per kind of mistake: when the operator corrects a text,
add the pair in the same change, or, when a pair here shows the same mistake,
keep the clearer of the two.

```text
Register dialog: a tail that tells the reader what they see
  Rejected  Already registered. It is in the list below.
  Approved  Already registered.

Deploy dialog: a stilted verb
  Rejected  Deploy leaves these skills as they are.
  Approved  Deploy skips these skills.

Deploy dialog: a count the groups show, and a label that breaks the sentence
  Rejected  Deploys 1 skill to Global. Deploy skips the skills under Already
            deployed elsewhere unless you check them.
  Approved  Deploy skips the skills under Already deployed unless you check
            them.

Skills status card: a skill with nothing to update
  Rejected  No newer release changes this skill.
  Approved  There's no newer version of this skill.

Import report: an odd verb
  Rejected  The Harness now holds a skill with this name.
  Approved  The Harness already contains a skill with this name.

Remove dialog: a process told in a clause chain
  Rejected  Removing a skill also rewrites the skills that stay, and that
            would replace their edits.
  Approved  Removing a skill also redeploys existing skills. This would
            overwrite the edits.

Remove dialog: a pair of sentences that circle the point
  Rejected  This removes the link only. The folder it points at stays where
            it is.
  Approved  Deleting the link doesn't delete the folder it points to.

Notice: an indirect instruction
  Rejected  Let the change finish, then select Propose change again.
  Approved  Wait for the change to finish, then select Propose change again.

Notice: the cause first, the step last
  Rejected  Release v1.5.0 contains changes. Select Copy to see them.
  Approved  Select Copy to see what changed in release v1.5.0.

Report note: a phrase taken from the spec
  Rejected  Maestro restarted during the run, so the reasons these changes
            weren't proposed are lost. They're still under Pending proposal.
            Select them there, then select Propose changes again.
  Approved  Maestro restarted before these changes were proposed. Select them
            again under Pending proposal.

Notice: a purpose clause the step already implies
  Rejected  Select Close, then select Re-read Harness to see each one.
  Approved  Select Close, then select Re-read Harness.

Remove dialog: what stays instead of how far the removal reaches
  Rejected  The Harness keeps the skill. To add it back, select Deploy skill.
  Approved  The skill is only removed from these targets. To add it back,
            select Deploy skill.

Remove dialog: the order word trailing the step
  Rejected  Select Deploy skill to restore the released files first.
  Approved  First select Deploy skill to restore the released files.

Import report row: the process told instead of the consequence
  Rejected  Your clone gained a change to this skill after the check, so it
            wasn't imported. Select Import local edits again to choose
            whether to replace that change.
  Approved  Importing would replace your change under Pending proposal. To
            replace it, select Import local edits again.

Withdraw notice: the reader as the subject of a loss
  Rejected  You lose the changes in these files.
  Approved  These changes exist only in your clone and would be lost.

Withdraw from release dialog: a sentence true only for an addition
  Rejected  This takes code-review out of the next release on GitHub. (an
            edit)
  Approved  This takes the edit to code-review out of the next release on
            GitHub.

Restore dialog: the control label as the subject
  Rejected  Restore skill brings back the folder from your last local commit.
            Later changes don't come back.
  Approved  This brings back the skill folder from your clone's last commit.
            Changes made after that commit don't come back.

Release dialog: the branch and the git verb
  Rejected  Tags the newest commit on main as v1.6.0 on GitHub.
  Approved  This publishes the next release as v1.6.0 on GitHub.

Settings page: how the product does it, not what the reader gets
  Rejected  Maestro writes this skill at each release.
  Approved  Your AI coding assistant suggests the prompt from your Harness
            that fits your task.

Notice: slang for a changed status, and the same fact again as detail
  Rejected  Pull request moved on / Select Re-read Harness to read what GitHub
            holds now. / This pull request is no longer the one open over
            this skill.
  Approved  Pull request changed on GitHub / Select Re-read Harness to see
            its current status.

Notice: apm's own term for a file the reader has never heard of
  Rejected  Deployment receipt out of date / The home or project folder seems
            to have been recreated since the last deploy, so this receipt no
            longer matches it.
  Approved  Outdated apm file / apm uses this file to recognize your home or
            project folder. That folder seems to have been recreated since
            the last deploy.
```
