# deploy-state/import-local-edits-copy.ts

## Title

Import local edits from …/me/project

## Description

Copies the edits into your clone, under Pending proposal.

## Legend · can be imported · one

Can be imported · 1

## Legend · can be imported · several

Can be imported · 2

## Legend · can't be imported · one

✕ Can't be imported · 1

## Legend · can't be imported · several

✕ Can't be imported · 2

## Legend · already in the Harness · one

⚠ Already in the Harness · 1

## Legend · already in the Harness · several

⚠ Already in the Harness · 2

## Legend · replaces a change not yet proposed · one

⚠ Replaces a change not yet proposed · 1

## Legend · replaces a change not yet proposed · several

⚠ Replaces a change not yet proposed · 2

## Legend · copies differ · one

⚠ Copies differ · 1

## Legend · copies differ · several

⚠ Copies differ · 2

## Legend · undoes newer Harness changes · one

⚠ Undoes newer Harness changes · 1

## Legend · undoes newer Harness changes · several

⚠ Undoes newer Harness changes · 2

## Already in the Harness

Already in the Harness

## Replaces line

Replaces the one in the Harness

## Own change line

Replaces your change under Pending proposal

## Own change line · undoes newer changes

Replaces your change under Pending proposal. Also undoes newer Harness changes since release v1.4.0.

## Copies differ line

Select a copy to import.

## Copy to import

Copy to import

## Merge copies line

To keep all edits, merge them into one folder yourself. Then cancel, select Re-read Deploy-state and select Import local edits again.

## Unselected copies line

Copies you don't select stay as they are. Update target replaces them only if you check Discard local edits.

## Select a copy

Select a copy.

## No skill qualifies

You can't import any of these skills.

## Nothing checked

Check at least one skill.

## No local edits

No local edits

## No local edits line

No skill on …/me/project changed after deployment.

## Undoes newer changes line

Deployed from release v1.4.0.

## Confirm · nothing checked

Import skills

## Confirm · one skill

Import skill

## Confirm · several skills

Import 3 skills

## Confirm · one skill undoes newer changes

Import skill · 1 undoes newer changes

## Confirm · several skills undo newer changes

Import 3 skills · 2 undo newer changes

## Report heading · one asked

Imported 0 of 1 skill

## Report heading · several asked

Imported 1 of 2 skills

## Report description · none landed

Imported 0 of 1 skill.

## Report description · one landed

Imported 1 of 2 skills. On the Harness screen, check it under Pending proposal, then select Propose changes.

## Report description · several landed

Imported 3 of 3 skills. On the Harness screen, check them under Pending proposal, then select Propose changes.

## Not imported

Not imported

## Imported

Imported

## Check notice · failed

- Heading: Local edits not checked
- Body: Nothing was imported. Select Close, then select Import local edits again.

## Check and import notice · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Import local edits again.

## Check and import notice · repo-not-registered

- Heading: Repository not registered
- Body: Select Register repository on the Repositories screen, then select Import local edits again.

## Check and import notice · unfinished-operation

- Heading: Unfinished operation
- Body: An earlier change on this target didn't finish. Finish it on the Deploy-state screen, then select Import local edits again.

## Check and import notice · target-unreadable

- Heading: Couldn't read the deployment record
- Body: Nothing was imported. Repair or delete apm.lock.yaml in the target, then select Import local edits again.

## Check and import notice · import-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Import local edits again.

## Import notice · server didn't respond

- Heading: Import not confirmed
- Body: The Maestro server didn't respond, so some skills may have landed. Select Close, then check the Harness screen.
