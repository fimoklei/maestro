# harness/propose-batch-copy.ts

## Propose changes

Propose changes

## Title · one change

Propose 1 change

## Title · several changes

Propose 9 changes

## Report heading · one proposed

Proposed 1 of 1 change

## Report heading · none proposed or pushed

Proposed 0 of 9 changes

## Report heading · some proposed

Proposed 7 of 9 changes

## Report heading · pushed, none proposed

Pushed 9 of 9 changes

## Row outcome · not proposed

Not proposed

## Row outcome · proposed

Proposed

## Proposed note

Review and merge each pull request on GitHub, then select Create a release.

## Report description · a pull request opened

Proposed 3 of 4 changes. Review and merge each pull request on GitHub, then select Create a release.

## Report description · one change proposed

Proposed 1 of 1 change. Review and merge each pull request on GitHub, then select Create a release.

## Report description · none proposed

Proposed 0 of 9 changes.

## Report description · no pull request opened

Pushed 9 of 9 changes.

## Row outcome · pull request missing

Pull request missing

## Pull request missing reason

- Heading: Pull request missing
- Body: Create one on GitHub, or create it from its row on the Harness screen.
- Detail: The proposal branch is on GitHub without a pull request.

## Create pull request on GitHub

Create pull request on GitHub

## Pull request missing after a restart · one change

- Heading: Pull request missing
- Body: On the Harness screen, select Create pull request in the menu.
- Detail: The proposal branch is on GitHub without a pull request.

## Pull request missing after a restart · several changes

- Heading: Pull requests missing
- Body: On the Harness screen, select Create pull request in the menu.
- Detail: The proposal branches are on GitHub without a pull request.

## Restarted · one change

- Heading: Maestro restarted before this change was proposed
- Body: Select it again under Pending proposal.

## Restarted · several changes

- Heading: Maestro restarted before these changes were proposed
- Body: Select them again under Pending proposal.

## No gh · one row

- Heading: Pull request missing
- Body: Select Create pull request on GitHub.
- Detail: Maestro opens pull requests through gh, and gh isn't available.

## No gh · several rows

- Heading: Pull requests missing
- Body: Select Create pull request on GitHub on each row.
- Detail: Maestro opens pull requests through gh, and gh isn't available.

## Not in the next release

Not in the next release

## Not in the next release · one deletion

- Heading: Not in the next release
- Body: old-deploy isn't in the next release, so there is nothing to delete. Select Close, then deselect it.

## Not in the next release · several deletions

- Heading: Not in the next release
- Body: old-deploy and legacy-review aren't in the next release, so there is nothing to delete. Select Close, then deselect them.

## Deletions · one skill

Each change gets its own pull request, and 1 deletes a skill from fimoklei/harness when merged.

## Deletions · several skills

Each change gets its own pull request, and 2 delete skills from fimoklei/harness when merged.

## Deletions · one prompt

Each change gets its own pull request, and 1 deletes a prompt from fimoklei/harness when merged.

## Deletions · several prompts

Each change gets its own pull request, and 2 delete prompts from fimoklei/harness when merged.

## Deletions · skills and prompts

Each change gets its own pull request, and 2 delete skills and prompts from fimoklei/harness when merged.

## Deletions kept · one skill

Your targets keep the skill until you update the targets to the new release.

## Deletions kept · several skills

Your targets keep the skills until you update the targets to the new release.

## Deletions kept · one prompt

The prompt stays in Prompts until you create a release.

## Deletions kept · several prompts

The prompts stay in Prompts until you create a release.

## Deletions kept · one skill and one prompt

Your targets keep the skill until you update the targets to the new release, and the prompt stays in Prompts until you create a release.

## Deletions kept · several skills and prompts

Your targets keep the skills until you update the targets to the new release, and the prompts stay in Prompts until you create a release.

## Progress not read

- Heading: Couldn't read the progress of these changes
- Body: Some changes may already be proposed. Select Close, then select Re-read Harness.
- Detail: The Maestro server didn't respond.

## GitHub not read after a restart

- Heading: Couldn't read GitHub
- Body: Select Close, then select Re-read Harness.
- Detail: Maestro restarted and couldn't read GitHub.

## Propose changes refused · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## Propose changes refused · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.
- Detail: Releases are published as tags, read over https or ssh.

## Propose changes refused · no-answer

- Heading: GitHub didn't respond
- Body: Nothing was pushed. Select Re-read Harness, then select Propose changes again.

## Propose changes refused · confirmation-stale

- Heading: Confirmation out of date
- Body: Nothing was pushed. Select Re-read Harness, then select Propose changes again.
- Detail: The next release changed after this confirmation.

## Propose changes refused · git-identity-missing

- Heading: Git author not set
- Body: Nothing was pushed. Run git config --global user.name "Your Name" and git config --global user.email "you@example.com", then select Propose changes again.
- Detail: Git needs a name and an email for every commit.

## Propose changes refused · promote-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Propose changes again.
- Detail: Maestro proposes one change at a time.

## Propose changes refused · no answer from the server

- Heading: No report from Maestro
- Body: Some changes may already be proposed. Select Close, then select Re-read Harness to see each one.
