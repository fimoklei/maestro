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
- Body: Maestro can't read this folder. Make it readable, then select the folder again.

## Skill folder refused · outside-root

- Heading: Folder out of reach
- Body: This folder links outside your home folder, so Maestro can't read it. Move the skill into your home folder, then select the folder again.

## Skill folder refused · deployed-copy

- Heading: Copy from another Harness
- Body: Another Harness deployed this copy. Import the skill from that Harness's clone instead.

## Skill folder refused · origin-unproven

- Heading: Origin not recorded
- Body: The deployment record doesn't name this copy's Harness. Copy the skill's files into your clone yourself.

## Skill folder refused · missing-manifest

- Heading: No SKILL.md
- Body: This folder has no SKILL.md, so it isn't a skill.

## Skill folder refused · invalid-frontmatter

- Heading: Couldn't read SKILL.md
- Body: Maestro can't read the SKILL.md frontmatter. Fix it, then select the folder again.

## Skill folder refused · empty-description

- Heading: No description
- Body: SKILL.md has an empty description. Add one, then select the folder again.

## Skill folder refused · invalid-name

- Heading: Unusable skill name
- Body: Maestro can't make a skill name from this folder name. Give the folder a name like code-review, then select the folder again.

## Skill folder refused · name-taken

- Heading: Skill name already taken
- Body: The Harness already contains a skill with this name. To replace it, select Import skills again. Choose the folder, then check it under Already in the Harness.

## Skill folder refused · destination-exists

- Heading: Folder already there
- Body: The Harness already contains a folder with the same name. Rename this folder, then select the folder again.

## Skill folder refused · not-found

- Heading: Folder not found
- Body: The folder was moved or deleted before Maestro could copy it.

## Skill folder refused · not-a-directory

- Heading: Not a folder
- Body: This is no longer a folder, so Maestro didn't copy it.

## Skill folder refused · source-changed

- Heading: Folder changed
- Body: The folder changed during the import. Wait for the change to finish, then select Import skills again.

## Skill folder refused · unsafe-link

- Heading: Symbolic link in the folder
- Body: The folder contains a symbolic link. Replace the link with a real file, then select Import skills again.

## Skill folder refused · hard-linked-file

- Heading: Hard-linked file in the folder
- Body: The folder contains a hard-linked file. Replace that file with a plain copy, then select Import skills again.

## Skill folder refused · special-file

- Heading: Special file in the folder
- Body: The folder contains a special file. Take it out, then select Import skills again.

## Skill folder refused · too-many-files

- Heading: Too many files
- Body: The folder contains over 1,000 files. Remove the files the skill doesn't need, then select Import skills again.

## Skill folder refused · too-large

- Heading: Folder over 50 MiB
- Body: The folder is over 50 MiB. Remove the files the skill doesn't need, then select Import skills again.

## Skill folder refused · copy-failed

- Heading: Skill not copied
- Body: The copy failed. Free up disk space, then select Import skills again.

## Skill folder refused · destination-unsafe

- Heading: Link in the Harness
- Body: The skills folder in your clone links outside the clone. Make it a real folder, then select Import skills again.

## Skill folder refused · replaces-own-change

- Heading: Change not yet proposed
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
