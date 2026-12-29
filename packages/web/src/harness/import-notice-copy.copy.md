# harness/import-notice-copy.ts

## Import local edits refused · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Import local edits again.

## Import local edits refused · destination-unsafe

- Heading: Link in the Harness
- Whole run: Nothing was copied.
- Body: Make the clone's skills folder a real folder inside it, then select Import local edits again.

## Import local edits refused · source-unreadable

- Heading: Couldn't read the deployed copy
- Whole run: Nothing was copied.
- Body: Make the folder readable, then select Import local edits again.

## Import local edits refused · outside-root

- Heading: Folder out of reach
- Body: Copy the changed files into your clone yourself.
- Detail: Maestro reads only inside your home folder.

## Import local edits refused · deployed-copy

- Heading: Copy from another Harness
- Body: Make the change in that Harness.

## Import local edits refused · origin-unproven

- Heading: Origin not recorded
- Body: Copy the changed files into your clone yourself.
- Detail: The deployment record doesn't name the copy's Harness.

## Import local edits refused · missing-manifest

- Heading: No SKILL.md
- Body: Put SKILL.md back, then select Import local edits again.

## Import local edits refused · invalid-frontmatter

- Heading: Couldn't read the SKILL.md frontmatter
- Body: Fix the SKILL.md frontmatter, then select Import local edits again.

## Import local edits refused · empty-description

- Heading: No description in SKILL.md
- Body: Fill in the description in SKILL.md, then select Import local edits again.

## Import local edits refused · replaces-own-change

- Heading: Replaces a change not yet proposed
- Body: Importing would replace your change under Pending proposal. To replace it, select Import local edits again.

## Import local edits refused · nothing-to-carry-back

- Heading: Changes already in the Harness
- Body: See the skill on the Harness screen.

## Import local edits refused · invalid-name

- Heading: Unusable skill name
- Body: Copy the changed files into your clone yourself.
- Detail: The Harness can't use the skill name in the deployment record.

## Import local edits refused · name-taken

- Heading: Skill name taken
- Body: Copy the changed files into your clone yourself.
- Detail: The Harness already contains a skill with the same name.

## Import local edits refused · not-found

- Heading: Deployed folder not found
- Whole run: Nothing was copied.
- Body: Select Close, then select Import local edits again.

## Import local edits refused · not-a-directory

- Heading: Deployed copy no longer a folder
- Whole run: Nothing was copied.
- Body: Select Close, then select Import local edits again.

## Import local edits refused · destination-exists

- Heading: Folder already there
- Body: Copy the changed files into your clone yourself.
- Detail: The Harness already contains a folder with the same name.

## Import local edits refused · unsafe-link

- Heading: Symbolic link in the skill folder
- Whole run: Nothing was copied.
- Body: Replace the symbolic link in the skill folder with a real file, then select Import local edits again.

## Import local edits refused · hard-linked-file

- Heading: Hard-linked file in the skill folder
- Whole run: Nothing was copied.
- Body: Replace the hard-linked file in the skill folder with a plain copy, then select Import local edits again.

## Import local edits refused · special-file

- Heading: Special file in the skill folder
- Whole run: Nothing was copied.
- Body: Take the special file out of the skill folder, then select Import local edits again.

## Import local edits refused · too-many-files

- Heading: Over 1,000 files
- Whole run: Nothing was copied.
- Body: Remove the files the skill doesn't need, then select Import local edits again.

## Import local edits refused · too-large

- Heading: Over 50 MiB
- Whole run: Nothing was copied.
- Body: Remove the files the skill doesn't need, then select Import local edits again.

## Import local edits refused · source-changed

- Heading: Folder changed during the import
- Whole run: Nothing was imported.
- Body: Wait for the folder change to finish, then select Import local edits again.

## Import local edits refused · copy-failed

- Heading: Copy failed
- Whole run: Nothing was imported.
- Body: Free up disk space, then select Import local edits again.

## Import local edits refused · not-an-update

- Heading: Folder not in the deployment record
- Body: Copy the changed files into your clone yourself.
- Detail: Maestro can't tell which skill the folder updates.

## Import local edits refused · unverified

- Heading: Local edits unverifiable
- Body: Copy the changed files into your clone yourself.
- Detail: Maestro holds no record of the deployed files.

## Import local edits refused · copy-not-selected

- Heading: Copies now differ
- Body: Select Import local edits again to choose a copy.
- Detail: The copies changed after the check.

## Import local edits refused · copy-not-offered

- Heading: Copies changed after the check
- Body: Select Import local edits again to check them.

## Import local edits refused · no-local-edits

- Heading: No local edits
- Whole run: Nothing was imported.
- Body: The copy has no edits left to import.

## Import local edits refused · undoes-newer-changes

- Heading: Undoes newer Harness changes
- Body: Select Import local edits again to choose whether to undo them.
- Detail: The Harness changed the skill after the check.
