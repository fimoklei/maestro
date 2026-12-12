# harness/withdraw-notice-copy.ts

## Withdraw proposal · skill · pull request open · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## Withdraw proposal · skill · pull request open · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.
- Detail: Releases are published as tags, read over https or ssh.

## Withdraw proposal · skill · pull request open · invalid-skill

- Heading: Unusable skill name
- Body: A skill name uses lowercase letters, digits and single hyphens, like code-review.

## Withdraw proposal · skill · pull request open · no-answer

- Heading: GitHub didn't respond
- Body: Nothing changed on GitHub. Select Re-read Harness.
- Detail: Maestro couldn't read the branch this proposal is opened against.

## Withdraw proposal · skill · pull request open · review-unavailable

- Heading: Review status unavailable
- Body: Sign in with gh auth login, then select Re-read Harness.
- Detail: Maestro reads pull requests through your own gh sign-in.

## Withdraw proposal · skill · pull request open · review-unknown

- Heading: Review status unknown
- Body: Select Re-read Harness to read GitHub again.
- Detail: GitHub gave no answer Maestro can act on.

## Withdraw proposal · skill · pull request open · request-gone

- Heading: Pull request moved on
- Body: Select Re-read Harness to read what GitHub holds now.
- Detail: This pull request is no longer the one open over this skill.

## Withdraw proposal · skill · pull request open · extra-requests

- Heading: Multiple pull requests
- Body: Select a View pull request link to close the extras, then select Re-read Harness.
- Detail: More than one open pull request matches this skill's branch.

## Withdraw proposal · skill · pull request open · request-exists

- Heading: Pull request already open
- Body: Select Re-read Harness to read the open pull request.
- Detail: GitHub already holds an open request over this skill's branch.

## Withdraw proposal · skill · pull request open · proposed-by-other

- Heading: Another contributor's pull request
- Body: Only its author can change it. Select Re-read Harness to read GitHub again.
- Detail: Only one contributor proposes to a skill at a time.

## Withdraw proposal · skill · pull request open · action-failed

- Heading: Pull request unchanged
- Body: Open the pull request on GitHub and make the change there.
- Detail: GitHub refused the change Maestro asked for.

## Withdraw proposal · skill · pull request open · push-elsewhere

- Heading: Different push remote
- Body: Point the clone's push remote at its origin, then select Withdraw proposal again.
- Detail: Maestro publishes only to the origin it reads from.

## Withdraw proposal · skill · pull request open · sparse-checkout

- Heading: Partial clone
- Body: Connect a complete clone to withdraw a proposal.
- Detail: A partial clone doesn't hold every file of the Harness.

## Withdraw proposal · skill · pull request open · merge-in-progress

- Heading: Unfinished merge
- Body: Finish or abort the merge, then select Withdraw proposal again.
- Detail: A half-merged working tree doesn't state what changed.

## Withdraw proposal · skill · pull request open · rebase-in-progress

- Heading: Unfinished rebase
- Body: Finish or abort the rebase, then select Withdraw proposal again.
- Detail: A half-rebased working tree doesn't state what changed.

## Withdraw proposal · skill · pull request open · unresolved-conflicts

- Heading: Unresolved conflicts
- Body: Resolve the conflicts, then select Withdraw proposal again.
- Detail: A conflicted working tree doesn't state what changed.

## Withdraw proposal · skill · pull request open · unreadable

- Heading: Couldn't read your clone
- Body: Make the Harness folder readable, then select Withdraw proposal again.

## Withdraw proposal · skill · pull request open · destination-unsafe

- Heading: Link in the Harness
- Body: Replace the link with a real folder, then select Withdraw proposal again.
- Detail: The skill folder or the Harness .apm/skills folder is a link.

## Withdraw proposal · skill · pull request open · destination-unreadable

- Heading: Couldn't read the skills folder
- Body: Make the Harness .apm/skills folder readable, then select Withdraw proposal again.

## Withdraw proposal · skill · pull request open · withdraw-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Withdraw proposal again.
- Detail: Maestro changes one Harness at a time.

## Withdraw proposal · skill · pull request open · replace-failed

- Heading: Proposal not withdrawn
- Body: Make the Harness .apm/skills folder writable, then select Withdraw proposal again.
- Detail: The pull request and the proposal branch remain unchanged.

## Withdraw proposal · skill · pull request open · close-failed

- Heading: Pull request still open
- Body: Select Withdraw proposal again to close it.
- Detail: Your skill folder now matches its copy in the next release. GitHub didn't close the pull request.

## Withdraw proposal · skill · pull request open · branch-delete-failed

- Heading: Proposal branch not deleted
- Body: Delete maestro/tdd on GitHub.
- Detail: The pull request is closed. Your skill folder matches its copy in the next release.

## Withdraw proposal · skill · pull request open · branch-by-other

- Heading: Another contributor's commits
- Body: Only their author can withdraw the proposal. Select Re-read Harness to read GitHub again.
- Detail: A commit on the proposal branch has another author email.

## Withdraw proposal · skill · pull request open · commit-email-missing

- Heading: Git email not set
- Body: Set user.email in your clone, then select Withdraw proposal again.

## Withdraw proposal · skill · pull request open · branch-authors-unknown

- Heading: Branch authors not checked
- Body: Select Re-read Harness, then select Withdraw proposal again.
- Detail: Maestro couldn't compare the proposal branch's commit authors with user.email.

## Withdraw proposal · skill · pull request open · confirmation-stale

- Heading: Confirmation out of date
- Body: Select Re-read Harness, then select Withdraw proposal again.

## Withdraw proposal · skill · pull request open · no answer from the server

- Heading: Proposal not withdrawn
- Body: The Maestro server didn't respond. Select Re-read Harness, then select Withdraw proposal again.

## Withdraw proposal · skill · no pull request · replace-failed

- Heading: Proposal not withdrawn
- Body: Make the Harness .apm/skills folder writable, then select Withdraw proposal again.
- Detail: The proposal branch remains unchanged.

## Withdraw proposal · skill · no pull request · branch-delete-failed

- Heading: Proposal branch not deleted
- Body: Delete maestro/tdd on GitHub.
- Detail: Your skill folder matches its copy in the next release.

## Withdraw proposal · prompt · pull request open · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## Withdraw proposal · prompt · pull request open · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.
- Detail: Releases are published as tags, read over https or ssh.

## Withdraw proposal · prompt · pull request open · invalid-skill

- Heading: Unusable prompt name
- Body: A prompt name uses lowercase letters, digits and single hyphens, like pr-review.

## Withdraw proposal · prompt · pull request open · no-answer

- Heading: GitHub didn't respond
- Body: Nothing changed on GitHub. Select Re-read Harness.
- Detail: Maestro couldn't read the branch this proposal is opened against.

## Withdraw proposal · prompt · pull request open · review-unavailable

- Heading: Review status unavailable
- Body: Sign in with gh auth login, then select Re-read Harness.
- Detail: Maestro reads pull requests through your own gh sign-in.

## Withdraw proposal · prompt · pull request open · review-unknown

- Heading: Review status unknown
- Body: Select Re-read Harness to read GitHub again.
- Detail: GitHub gave no answer Maestro can act on.

## Withdraw proposal · prompt · pull request open · request-gone

- Heading: Pull request moved on
- Body: Select Re-read Harness to read what GitHub holds now.
- Detail: This pull request is no longer the one open over this prompt.

## Withdraw proposal · prompt · pull request open · extra-requests

- Heading: Multiple pull requests
- Body: Select a View pull request link to close the extras, then select Re-read Harness.
- Detail: More than one open pull request matches this prompt's branch.

## Withdraw proposal · prompt · pull request open · request-exists

- Heading: Pull request already open
- Body: Select Re-read Harness to read the open pull request.
- Detail: GitHub already holds an open request over this prompt's branch.

## Withdraw proposal · prompt · pull request open · proposed-by-other

- Heading: Another contributor's pull request
- Body: Only its author can change it. Select Re-read Harness to read GitHub again.
- Detail: Only one contributor proposes to a prompt at a time.

## Withdraw proposal · prompt · pull request open · action-failed

- Heading: Pull request unchanged
- Body: Open the pull request on GitHub and make the change there.
- Detail: GitHub refused the change Maestro asked for.

## Withdraw proposal · prompt · pull request open · push-elsewhere

- Heading: Different push remote
- Body: Point the clone's push remote at its origin, then select Withdraw proposal again.
- Detail: Maestro publishes only to the origin it reads from.

## Withdraw proposal · prompt · pull request open · sparse-checkout

- Heading: Partial clone
- Body: Connect a complete clone to withdraw a proposal.
- Detail: A partial clone doesn't hold every file of the Harness.

## Withdraw proposal · prompt · pull request open · merge-in-progress

- Heading: Unfinished merge
- Body: Finish or abort the merge, then select Withdraw proposal again.
- Detail: A half-merged working tree doesn't state what changed.

## Withdraw proposal · prompt · pull request open · rebase-in-progress

- Heading: Unfinished rebase
- Body: Finish or abort the rebase, then select Withdraw proposal again.
- Detail: A half-rebased working tree doesn't state what changed.

## Withdraw proposal · prompt · pull request open · unresolved-conflicts

- Heading: Unresolved conflicts
- Body: Resolve the conflicts, then select Withdraw proposal again.
- Detail: A conflicted working tree doesn't state what changed.

## Withdraw proposal · prompt · pull request open · unreadable

- Heading: Couldn't read your clone
- Body: Make the Harness folder readable, then select Withdraw proposal again.

## Withdraw proposal · prompt · pull request open · destination-unsafe

- Heading: Link in the Harness
- Body: Replace the link with a real file, then select Withdraw proposal again.
- Detail: The prompt file or the Harness .maestro/prompts folder is a link.

## Withdraw proposal · prompt · pull request open · destination-unreadable

- Heading: Couldn't read the prompts folder
- Body: Make the Harness .maestro/prompts folder readable, then select Withdraw proposal again.

## Withdraw proposal · prompt · pull request open · withdraw-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Withdraw proposal again.
- Detail: Maestro changes one Harness at a time.

## Withdraw proposal · prompt · pull request open · replace-failed

- Heading: Proposal not withdrawn
- Body: Make the Harness .maestro/prompts folder writable, then select Withdraw proposal again.
- Detail: The pull request and the proposal branch remain unchanged.

## Withdraw proposal · prompt · pull request open · close-failed

- Heading: Pull request still open
- Body: Select Withdraw proposal again to close it.
- Detail: Your prompt file now matches its copy in the next release. GitHub didn't close the pull request.

## Withdraw proposal · prompt · pull request open · branch-delete-failed

- Heading: Proposal branch not deleted
- Body: Delete maestro/prompt.pr-review on GitHub.
- Detail: The pull request is closed. Your prompt file matches its copy in the next release.

## Withdraw proposal · prompt · pull request open · branch-by-other

- Heading: Another contributor's commits
- Body: Only their author can withdraw the proposal. Select Re-read Harness to read GitHub again.
- Detail: A commit on the proposal branch has another author email.

## Withdraw proposal · prompt · pull request open · commit-email-missing

- Heading: Git email not set
- Body: Set user.email in your clone, then select Withdraw proposal again.

## Withdraw proposal · prompt · pull request open · branch-authors-unknown

- Heading: Branch authors not checked
- Body: Select Re-read Harness, then select Withdraw proposal again.
- Detail: Maestro couldn't compare the proposal branch's commit authors with user.email.

## Withdraw proposal · prompt · pull request open · confirmation-stale

- Heading: Confirmation out of date
- Body: Select Re-read Harness, then select Withdraw proposal again.

## Withdraw proposal · prompt · pull request open · no answer from the server

- Heading: Proposal not withdrawn
- Body: The Maestro server didn't respond. Select Re-read Harness, then select Withdraw proposal again.

## Withdraw proposal · prompt · no pull request · replace-failed

- Heading: Proposal not withdrawn
- Body: Make the Harness .maestro/prompts folder writable, then select Withdraw proposal again.
- Detail: The proposal branch remains unchanged.

## Withdraw proposal · prompt · no pull request · branch-delete-failed

- Heading: Proposal branch not deleted
- Body: Delete maestro/prompt.pr-review on GitHub.
- Detail: Your prompt file matches its copy in the next release.

## Withdraw proposal · categories · pull request open · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## Withdraw proposal · categories · pull request open · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.
- Detail: Releases are published as tags, read over https or ssh.

## Withdraw proposal · categories · pull request open · invalid-skill

- Heading: Unusable list name
- Body: A list name uses lowercase letters, digits and single hyphens, like pr-review.

## Withdraw proposal · categories · pull request open · no-answer

- Heading: GitHub didn't respond
- Body: Nothing changed on GitHub. Select Re-read Harness.
- Detail: Maestro couldn't read the branch this proposal is opened against.

## Withdraw proposal · categories · pull request open · review-unavailable

- Heading: Review status unavailable
- Body: Sign in with gh auth login, then select Re-read Harness.
- Detail: Maestro reads pull requests through your own gh sign-in.

## Withdraw proposal · categories · pull request open · review-unknown

- Heading: Review status unknown
- Body: Select Re-read Harness to read GitHub again.
- Detail: GitHub gave no answer Maestro can act on.

## Withdraw proposal · categories · pull request open · request-gone

- Heading: Pull request moved on
- Body: Select Re-read Harness to read what GitHub holds now.
- Detail: This pull request is no longer the one open over this list.

## Withdraw proposal · categories · pull request open · extra-requests

- Heading: Multiple pull requests
- Body: Select a View pull request link to close the extras, then select Re-read Harness.
- Detail: More than one open pull request matches this list's branch.

## Withdraw proposal · categories · pull request open · request-exists

- Heading: Pull request already open
- Body: Select Re-read Harness to read the open pull request.
- Detail: GitHub already holds an open request over this list's branch.

## Withdraw proposal · categories · pull request open · proposed-by-other

- Heading: Another contributor's pull request
- Body: Only its author can change it. Select Re-read Harness to read GitHub again.
- Detail: Only one contributor proposes to a list at a time.

## Withdraw proposal · categories · pull request open · action-failed

- Heading: Pull request unchanged
- Body: Open the pull request on GitHub and make the change there.
- Detail: GitHub refused the change Maestro asked for.

## Withdraw proposal · categories · pull request open · push-elsewhere

- Heading: Different push remote
- Body: Point the clone's push remote at its origin, then select Withdraw proposal again.
- Detail: Maestro publishes only to the origin it reads from.

## Withdraw proposal · categories · pull request open · sparse-checkout

- Heading: Partial clone
- Body: Connect a complete clone to withdraw a proposal.
- Detail: A partial clone doesn't hold every file of the Harness.

## Withdraw proposal · categories · pull request open · merge-in-progress

- Heading: Unfinished merge
- Body: Finish or abort the merge, then select Withdraw proposal again.
- Detail: A half-merged working tree doesn't state what changed.

## Withdraw proposal · categories · pull request open · rebase-in-progress

- Heading: Unfinished rebase
- Body: Finish or abort the rebase, then select Withdraw proposal again.
- Detail: A half-rebased working tree doesn't state what changed.

## Withdraw proposal · categories · pull request open · unresolved-conflicts

- Heading: Unresolved conflicts
- Body: Resolve the conflicts, then select Withdraw proposal again.
- Detail: A conflicted working tree doesn't state what changed.

## Withdraw proposal · categories · pull request open · unreadable

- Heading: Couldn't read your clone
- Body: Make the Harness folder readable, then select Withdraw proposal again.

## Withdraw proposal · categories · pull request open · destination-unsafe

- Heading: Link in the Harness
- Body: Replace the link with a real file, then select Withdraw proposal again.
- Detail: The list file or the Harness .maestro folder is a link.

## Withdraw proposal · categories · pull request open · destination-unreadable

- Heading: Couldn't read the lists folder
- Body: Make the Harness .maestro folder readable, then select Withdraw proposal again.

## Withdraw proposal · categories · pull request open · withdraw-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Withdraw proposal again.
- Detail: Maestro changes one Harness at a time.

## Withdraw proposal · categories · pull request open · replace-failed

- Heading: Proposal not withdrawn
- Body: Make the Harness .maestro folder writable, then select Withdraw proposal again.
- Detail: The pull request and the proposal branch remain unchanged.

## Withdraw proposal · categories · pull request open · close-failed

- Heading: Pull request still open
- Body: Select Withdraw proposal again to close it.
- Detail: GitHub didn't close the pull request.

## Withdraw proposal · categories · pull request open · branch-delete-failed

- Heading: Proposal branch not deleted
- Body: Delete maestro/categories on GitHub.
- Detail: The pull request is closed. Your categories stay as they are.

## Withdraw proposal · categories · pull request open · branch-by-other

- Heading: Another contributor's commits
- Body: Only their author can withdraw the proposal. Select Re-read Harness to read GitHub again.
- Detail: A commit on the proposal branch has another author email.

## Withdraw proposal · categories · pull request open · commit-email-missing

- Heading: Git email not set
- Body: Set user.email in your clone, then select Withdraw proposal again.

## Withdraw proposal · categories · pull request open · branch-authors-unknown

- Heading: Branch authors not checked
- Body: Select Re-read Harness, then select Withdraw proposal again.
- Detail: Maestro couldn't compare the proposal branch's commit authors with user.email.

## Withdraw proposal · categories · pull request open · confirmation-stale

- Heading: Confirmation out of date
- Body: Select Re-read Harness, then select Withdraw proposal again.

## Withdraw proposal · categories · pull request open · no answer from the server

- Heading: Proposal not withdrawn
- Body: The Maestro server didn't respond. Select Re-read Harness, then select Withdraw proposal again.

## Withdraw proposal · categories · no pull request · replace-failed

- Heading: Proposal not withdrawn
- Body: Make the Harness .maestro folder writable, then select Withdraw proposal again.
- Detail: The proposal branch remains unchanged.

## Withdraw proposal · categories · no pull request · branch-delete-failed

- Heading: Proposal branch not deleted
- Body: Delete maestro/categories on GitHub.
- Detail: Your categories stay as they are.
