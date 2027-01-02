# skills/held-deploy-copy.ts

## Local edits · one edited skill held back one other

- Heading: Local edits
- Body: Nothing was deployed, because commit-message has local edits.
- Detail: Global skills deploy together, so local edits to commit-message also prevented code-review from being deployed.
- Items:
  - Select Overwrite and deploy to replace those edits with the latest release and deploy these 2 skills.

## Local edits · a deployed skill's edits held a run it was not part of

- Heading: Local edits
- Body: Nothing was deployed, because commit-message has local edits.
- Detail: Global skills deploy together, so local edits to commit-message also prevented code-review from being deployed.
- Items:
  - Select Overwrite and deploy to replace those edits with the latest release and deploy code-review.

## Local edits · every held skill has edits

- Heading: Local edits
- Body: Nothing was deployed, because commit-message has local edits.
- Items:
  - Select Overwrite and deploy to replace those edits with the latest release and deploy commit-message.

## Local edits · several edited and held-back skills

- Heading: Local edits
- Body: Nothing was deployed, because code-review and commit-message have local edits.
- Detail: Global skills deploy together, so local edits to code-review and commit-message also prevented docs and tdd from being deployed.
- Items:
  - Select Overwrite and deploy to replace those edits with the latest release and deploy these 4 skills.

## Local edits · one edited skill, beside a failure that may have written files

- Heading: Local edits
- Body: commit-message has local edits.
- Detail: Global skills deploy together, so local edits to commit-message also prevented code-review from being deployed.
- Items:
  - Select Overwrite and deploy to replace those edits with the latest release and deploy these 2 skills.

## Local edits · several edited skills, beside a failure that may have written files

- Heading: Local edits
- Body: code-review and commit-message have local edits.
- Items:
  - Select Overwrite and deploy to replace those edits with the latest release and deploy these 2 skills.
