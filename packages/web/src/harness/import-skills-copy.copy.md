# harness/import-skills-copy.ts

## Import skills description

Copies the skills into your clone, under Pending proposal.

## Folder path hint

Choose a skill folder, or a folder of skill folders.

## Folder path placeholder

/path/to/skills

## Folder path missing

Enter the absolute path of the folder that contains your skills.

## Reading the folder

Reading the folder…

## No skills in this folder

- Heading: No skills in this folder
- Body: A skill folder holds a SKILL.md. Choose a skill folder, or a folder of skill folders.

## Skill folder refused · source-unreadable

- Heading: Couldn't read the folder
- Body: Make the folder readable, then select the folder again.

## Skill folder refused · outside-root

- Heading: Folder out of reach
- Body: Move the skill into your home folder, then select the folder again.
- Detail: The folder links outside your home folder.

## Skill folder refused · deployed-copy

- Heading: Copy from another Harness
- Body: Import the skill from that Harness's clone instead.

## Skill folder refused · origin-unproven

- Heading: Origin not recorded
- Body: Copy the skill's files into your clone yourself.
- Detail: The deployment record doesn't name this copy's Harness.

## Skill folder refused · missing-manifest

- Heading: No SKILL.md
- Body: Add a SKILL.md, then select the folder again.

## Skill folder refused · invalid-frontmatter

- Heading: Couldn't read the SKILL.md frontmatter
- Body: Fix the SKILL.md frontmatter, then select the folder again.

## Skill folder refused · empty-description

- Heading: No description in SKILL.md
- Body: Fill in the description in SKILL.md, then select the folder again.

## Skill folder refused · invalid-name

- Heading: Unusable skill name
- Body: Give the folder a name like code-review, then select the folder again.
- Detail: Maestro can't make a skill name from this folder name.

## Skill folder refused · name-taken

- Heading: Skill name taken
- Body: To replace the skill, select Import skills again. Choose the folder, then check it under Already in the Harness.
- Detail: The Harness already contains a skill with the same name.

## Skill folder refused · destination-exists

- Heading: Folder already there
- Body: Rename this folder, then select the folder again.
- Detail: The Harness already contains a folder with the same name.

## Skill folder refused · not-found

- Heading: Folder not found
- Body: Select Import skills again to choose the folder.
- Detail: The folder was moved or deleted before Maestro could copy it.

## Skill folder refused · not-a-directory

- Heading: No longer a folder
- Body: Select Import skills again to choose the folder.

## Skill folder refused · source-changed

- Heading: Folder changed during the import
- Body: Wait for the change to finish, then select Import skills again.

## Skill folder refused · unsafe-link

- Heading: Symbolic link in the skill folder
- Body: Replace the symbolic link in the skill folder with a real file, then select Import skills again.

## Skill folder refused · hard-linked-file

- Heading: Hard-linked file in the skill folder
- Body: Replace the hard-linked file in the skill folder with a plain copy, then select Import skills again.

## Skill folder refused · special-file

- Heading: Special file in the skill folder
- Body: Take the special file out of the skill folder, then select Import skills again.

## Skill folder refused · too-many-files

- Heading: Over 1,000 files
- Body: Remove the files the skill doesn't need, then select Import skills again.

## Skill folder refused · too-large

- Heading: Over 50 MiB
- Body: Remove the files the skill doesn't need, then select Import skills again.

## Skill folder refused · copy-failed

- Heading: Copy failed
- Body: Free up disk space, then select Import skills again.

## Skill folder refused · destination-unsafe

- Heading: Link in the Harness
- Body: Make the skills folder in your clone a real folder, then select Import skills again.
- Detail: The skills folder links outside the clone.

## Skill folder refused · replaces-own-change

- Heading: Replaces a change not yet proposed
- Body: Importing would replace your change under Pending proposal. To replace it, select Import skills again.

## Skill folder refused · nothing-to-carry-back

- Heading: Nothing to import
- Body: This folder already matches the skill in the Harness.

## Skill folder refused · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Import skills again.

## Chosen folder blocked · source-unreadable

- Heading: Couldn't read the folder
- Body: Nothing was copied. Make the folder readable, then select it again.

## Chosen folder blocked · outside-root

- Heading: Folder out of reach
- Body: Choose a folder inside your home folder.
- Detail: Maestro reads inside the home folder only.

## Chosen folder blocked · deployed-copy

- Heading: Copy from another Harness
- Body: Choose a folder that isn't a copy deployed by another Harness.
- Detail: Maestro can update only copies deployed by the connected Harness.

## Chosen folder blocked · origin-unproven

- Heading: Origin not recorded
- Body: Copy the skill's files into your clone yourself.
- Detail: The deployment record doesn't name this copy's Harness.

## Folder read refused · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Import skills again.

## Folder read refused · import-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Import skills again.

## Folder read refused · no answer from the server

- Heading: Couldn't read the folder
- Body: The Maestro server didn't respond. Select Import skills to read the folder again.

## Report · import again

Import another skill

## Import refused · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Import skills again.

## Import refused · import-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Import skills again.

## Import refused · request refused by the server

- Heading: Skills not imported
- Body: Nothing was imported. Select Import skills again.

## Import refused · no answer from the server

- Heading: Import not confirmed
- Body: The Maestro server didn't respond, so some skills may have landed. Select Close, then check the Harness screen.
