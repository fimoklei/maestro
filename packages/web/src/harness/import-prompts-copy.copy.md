# harness/import-prompts-copy.ts

## Import prompts description

Adds the prompts to your clone, under Pending proposal.

## Prompt source switch

Prompt source

## Prompt source · paste

Paste text

## Prompt source · files

Choose files

## Prompt files label

Prompt files

## Prompt files hint

Use .md or .txt files of 100 KB or less.

## Confirm · nothing checked

Import prompts

## Confirm · one prompt

Import prompt

## Confirm · several prompts

Import 2 prompts

## Confirm blocked · no files chosen

Choose files.

## Confirm blocked · no prompt qualifies

You can't import any of these prompts.

## Confirm blocked · nothing checked

Check at least one prompt.

## Confirm blocked · name taken

Change the name, or replace the prompt.

## Replace the held prompt

Replace the prompt in the Harness

## Held prompt name

The Harness already contains a prompt with this name.

## Prompt file refused · not-text

- Heading: Not UTF-8 text
- Body: Maestro reads only UTF-8 text. Save the file as UTF-8, then select it again.

## Prompt file refused · empty-name

- Heading: Unusable prompt name
- Body: The file name has no letters or digits. Rename the file, then select it again.

## Prompt file refused · invalid-name

- Heading: Unusable prompt name
- Body: The file name can't become a prompt name. Use letters, digits and hyphens, up to 64 characters. Then select the file again.

## Prompt file refused · same-name

- Heading: Duplicate prompt name
- Body: Another file has the same name. Rename the file, then select it again.

## Prompt file refused · empty-description

- Heading: No description
- Body: The file has no description in its front matter. Add one, then select the file again.

## Prompt file refused · multiline-description

- Heading: Description not valid
- Body: Keep the description to one line of 1,024 characters or less. Then select the file again.

## Prompt file refused · long-description

- Heading: Description not valid
- Body: Keep the description to one line of 1,024 characters or less. Then select the file again.

## Prompt file refused · empty-text

- Heading: No prompt text
- Body: The file has no prompt text below its front matter. Add the text, then select the file again.

## Prompt file refused · long-text

- Heading: Prompt over 100 KB
- Body: The file is over 100 KB. Shorten it, then select it again.

## Prompt file refused · prompt-taken

- Heading: Prompt name already taken
- Body: The Harness already contains a prompt with this name. To replace it, select Import prompts again. Choose the file, then check it under Already in the Harness.

## Prompt file refused · destination-unsafe

- Heading: Link in the Harness
- Body: The prompt file in the Harness is a link. Replace the link with a real file, then import the prompt again.

## Prompt file refused · destination-unreadable

- Heading: Couldn't write to the prompts folder
- Body: Make the prompts folder writable, then select Import prompts again.

## Prompt file refused · write-failed

- Heading: Couldn't write to the prompts folder
- Body: Make the prompts folder writable, then select Import prompts again.

## Report heading · one prompt

Imported 1 of 1 prompt

## Report heading · several prompts

Imported 2 of 3 prompts

## Import refused · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Import prompts again.

## Import refused · destination-unsafe

- Heading: Link in the Harness
- Body: Nothing was imported. Replace the link with a real folder, then select Import prompts again.
- Detail: The .maestro/prompts folder is a link.

## Import refused · destination-unreadable

- Heading: Couldn't read the prompts folder
- Body: Nothing was imported. Make the prompts folder readable, then select Import prompts again.

## Import refused · import-in-progress

- Heading: Harness busy
- Body: Nothing was imported. Wait for that change to finish, then select Import prompts again.
- Detail: Maestro changes one Harness at a time.

## Import refused · no answer from the server

- Heading: Import not confirmed
- Body: The Maestro server didn't respond, so some prompts may already be imported. Select Close, then check the Harness screen.
