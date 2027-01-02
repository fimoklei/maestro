# harness/notice-copy.ts

## Nothing to release

Nothing to release

## harnessStateNotice · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## harnessStateNotice · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.

## harnessStateNotice · no answer from the server

- Heading: Couldn't read the Harness
- Body: The Maestro server didn't respond. Select Re-read Harness to read the Harness again.

## refreshNotice · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## refreshNotice · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.

## refreshNotice · no answer from the server

- Heading: Couldn't read GitHub
- Body: The Maestro server didn't respond, so the Harness is as it was. Select Re-read Harness.

## releasePlanNotice · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## releasePlanNotice · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.

## releasePlanNotice · no-answer

- Heading: GitHub didn't respond
- Body: Select Re-read Harness, then select Create a release again.

## releasePlanNotice · no answer from the server

- Heading: Couldn't read the release plan
- Body: The Maestro server didn't respond, so no version was worked out. Open the release again.

## publishReleaseNotice · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## publishReleaseNotice · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.

## publishReleaseNotice · no-answer

- Heading: GitHub didn't respond
- Body: Nothing was published. Select Re-read Harness, then select Publish release again.

## publishReleaseNotice · empty-delta

- Heading: Nothing to release
- Body: Nothing was published. No change has merged since the latest release.

## publishReleaseNotice · root-skill-file

- Heading: SKILL.md at the Harness root
- Body: Nothing was published. Remove SKILL.md from the root of the default branch on GitHub.

## publishReleaseNotice · already-released

- Heading: Release already exists
- Body: Maestro rebuilt the plan against the newest release. Check it, then select Publish release.

## publishReleaseNotice · plan-changed

- Heading: Release plan changed
- Body: Nothing was published. Maestro rebuilt the plan, so check it, then select Publish release.

## publishReleaseNotice · publish-failed

- Heading: Release not published
- Body: The Harness is as it was. Check that you can push to the default branch on GitHub, then select Publish release again.

## publishReleaseNotice · publish-in-progress

- Heading: Harness busy
- Body: Wait for that release to finish, then select Create a release again.

## publishReleaseNotice · no answer from the server

- Heading: Release not published
- Body: The Maestro server didn't respond, and no tag was pushed. Select Publish release again.

## promoteNotice for skill · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## promoteNotice for skill · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.

## promoteNotice for skill · invalid-skill

- Heading: Unusable skill name
- Body: A skill name uses lowercase letters, digits and single hyphens, like code-review.

## promoteNotice for skill · no-answer

- Heading: GitHub didn't respond
- Body: Nothing was pushed. Select Re-read Harness, then select Propose change again.

## promoteNotice for skill · skill-missing

- Heading: Skill no longer in the Harness
- Body: Nothing was pushed. Select Re-read Harness to read the list again.

## promoteNotice for skill · destination-unsafe

- Heading: Link in the Harness
- Body: Nothing was pushed. Replace the link with a real folder, then select Propose change again.
- Detail: The skill folder or the Harness .apm/skills folder is a link.

## promoteNotice for skill · push-elsewhere

- Heading: Different push remote
- Body: Nothing was pushed. Point the clone's push remote at its origin.

## promoteNotice for skill · source-changed

- Heading: Files changed during the check
- Body: Nothing was pushed. Wait for the change to finish, then select Propose change again.

## promoteNotice for skill · concurrent-change

- Heading: Newer change from a teammate
- Body: Their version still stands. Pull it into your clone, then select Propose change again.

## promoteNotice for skill · extra-requests

- Heading: Multiple pull requests
- Body: Nothing was pushed. Select a View pull request link to close the extras, then select Propose change again.

## promoteNotice for skill · proposed-by-other

- Heading: Another contributor's pull request is open
- Body: Nothing was pushed. Wait until it is merged or closed, then select Propose change again.

## promoteNotice for skill · git-identity-missing

- Heading: Git author not set
- Body: Nothing was pushed. Run git config --global user.name "Your Name" and git config --global user.email "you@example.com", then select Propose change again.

## promoteNotice for skill · commit-failed

- Heading: Change not proposed
- Body: Nothing was pushed. Check that git can add the skill in your clone, then select Propose change again.

## promoteNotice for skill · promote-failed

- Heading: Change not proposed
- Body: The Harness is as it was. Check that you can push to the Harness on GitHub, then select Propose change again.

## promoteNotice for skill · promote-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Propose change again.

## promoteNotice for skill · no answer from the server

- Heading: Change not proposed
- Body: The Maestro server didn't respond, and nothing was pushed. Select Propose change again.

## promoteNotice for prompt · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## promoteNotice for prompt · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.

## promoteNotice for prompt · invalid-skill

- Heading: Unusable prompt name
- Body: A prompt name uses lowercase letters, digits and single hyphens, like pr-review.

## promoteNotice for prompt · no-answer

- Heading: GitHub didn't respond
- Body: Nothing was pushed. Select Re-read Harness, then select Propose change again.

## promoteNotice for prompt · skill-missing

- Heading: Prompt no longer in the Harness
- Body: Nothing was pushed. Select Re-read Harness to read the list again.

## promoteNotice for prompt · destination-unsafe

- Heading: Link in the Harness
- Body: Nothing was pushed. Replace the link with a real file, then select Propose change again.
- Detail: The prompt file or the Harness .maestro/prompts folder is a link.

## promoteNotice for prompt · push-elsewhere

- Heading: Different push remote
- Body: Nothing was pushed. Point the clone's push remote at its origin.

## promoteNotice for prompt · source-changed

- Heading: Files changed during the check
- Body: Nothing was pushed. Wait for the change to finish, then select Propose change again.

## promoteNotice for prompt · concurrent-change

- Heading: Newer change from a teammate
- Body: Their version still stands. Pull it into your clone, then select Propose change again.

## promoteNotice for prompt · extra-requests

- Heading: Multiple pull requests
- Body: Nothing was pushed. Select a View pull request link to close the extras, then select Propose change again.

## promoteNotice for prompt · proposed-by-other

- Heading: Another contributor's pull request is open
- Body: Nothing was pushed. Wait until it is merged or closed, then select Propose change again.

## promoteNotice for prompt · git-identity-missing

- Heading: Git author not set
- Body: Nothing was pushed. Run git config --global user.name "Your Name" and git config --global user.email "you@example.com", then select Propose change again.

## promoteNotice for prompt · commit-failed

- Heading: Change not proposed
- Body: Nothing was pushed. Check that git can add the prompt in your clone, then select Propose change again.

## promoteNotice for prompt · promote-failed

- Heading: Change not proposed
- Body: The Harness is as it was. Check that you can push to the Harness on GitHub, then select Propose change again.

## promoteNotice for prompt · promote-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Propose change again.

## promoteNotice for prompt · no answer from the server

- Heading: Change not proposed
- Body: The Maestro server didn't respond, and nothing was pushed. Select Propose change again.

## deletionNotice for skill · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## deletionNotice for skill · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.

## deletionNotice for skill · invalid-skill

- Heading: Unusable skill name
- Body: A skill name uses lowercase letters, digits and single hyphens, like code-review.

## deletionNotice for skill · no-answer

- Heading: GitHub didn't respond
- Body: Nothing was pushed. Select Re-read Harness, then select Delete skill again.

## deletionNotice for skill · confirmation-stale

- Heading: Confirmation out of date
- Body: Nothing was pushed. Select Re-read Harness, then select Delete skill again.

## deletionNotice for skill · not-deleted

- Heading: Skill still in the Harness
- Body: Delete the skill folder in your clone first.

## deletionNotice for skill · sparse-checkout

- Heading: Partial clone
- Body: Nothing was pushed. Connect a complete clone to delete skills.

## deletionNotice for skill · merge-in-progress

- Heading: Unfinished merge
- Body: Nothing was pushed. Finish or abort the merge, then select Delete skill again.

## deletionNotice for skill · rebase-in-progress

- Heading: Unfinished rebase
- Body: Nothing was pushed. Finish or abort the rebase, then select Delete skill again.

## deletionNotice for skill · unresolved-conflicts

- Heading: Unresolved conflicts
- Body: Nothing was pushed. Resolve the conflicts, then select Delete skill again.

## deletionNotice for skill · unreadable

- Heading: Couldn't read your clone
- Body: Nothing was pushed. Make the Harness folder readable, then select Delete skill again.

## deletionNotice for skill · push-elsewhere

- Heading: Different push remote
- Body: Nothing was pushed. Point the clone's push remote at its origin.

## deletionNotice for skill · source-changed

- Heading: Files changed during the check
- Body: Nothing was pushed. Select Re-read Harness to read the list again.

## deletionNotice for skill · extra-requests

- Heading: Multiple pull requests
- Body: Nothing was pushed. Select a View pull request link to close the extras, then select Delete skill again.

## deletionNotice for skill · proposed-by-other

- Heading: Another contributor's pull request is open
- Body: Nothing was pushed. Wait until it is merged or closed, then select Delete skill again.

## deletionNotice for skill · git-identity-missing

- Heading: Git author not set
- Body: Nothing was pushed. Run git config --global user.name "Your Name" and git config --global user.email "you@example.com", then select Delete skill again.

## deletionNotice for skill · commit-failed

- Heading: Deletion not proposed
- Body: Nothing was pushed. Select Delete skill again.

## deletionNotice for skill · promote-failed

- Heading: Deletion not proposed
- Body: The Harness is as it was. Check that you can push to the Harness on GitHub, then select Delete skill again.

## deletionNotice for skill · promote-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Delete skill again.

## deletionNotice for skill · no answer from the server

- Heading: Deletion not proposed
- Body: The Maestro server didn't respond, and nothing was pushed. Select Delete skill again.

## deletionNotice for prompt · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## deletionNotice for prompt · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.

## deletionNotice for prompt · invalid-skill

- Heading: Unusable prompt name
- Body: A prompt name uses lowercase letters, digits and single hyphens, like pr-review.

## deletionNotice for prompt · no-answer

- Heading: GitHub didn't respond
- Body: Nothing was pushed. Select Re-read Harness, then select Delete prompt again.

## deletionNotice for prompt · confirmation-stale

- Heading: Confirmation out of date
- Body: Nothing was pushed. Select Re-read Harness, then select Delete prompt again.

## deletionNotice for prompt · not-deleted

- Heading: Prompt still in the Harness
- Body: Delete the prompt file in your clone first.

## deletionNotice for prompt · sparse-checkout

- Heading: Partial clone
- Body: Nothing was pushed. Connect a complete clone to delete prompts.

## deletionNotice for prompt · merge-in-progress

- Heading: Unfinished merge
- Body: Nothing was pushed. Finish or abort the merge, then select Delete prompt again.

## deletionNotice for prompt · rebase-in-progress

- Heading: Unfinished rebase
- Body: Nothing was pushed. Finish or abort the rebase, then select Delete prompt again.

## deletionNotice for prompt · unresolved-conflicts

- Heading: Unresolved conflicts
- Body: Nothing was pushed. Resolve the conflicts, then select Delete prompt again.

## deletionNotice for prompt · unreadable

- Heading: Couldn't read your clone
- Body: Nothing was pushed. Make the Harness folder readable, then select Delete prompt again.

## deletionNotice for prompt · push-elsewhere

- Heading: Different push remote
- Body: Nothing was pushed. Point the clone's push remote at its origin.

## deletionNotice for prompt · source-changed

- Heading: Files changed during the check
- Body: Nothing was pushed. Select Re-read Harness to read the list again.

## deletionNotice for prompt · extra-requests

- Heading: Multiple pull requests
- Body: Nothing was pushed. Select a View pull request link to close the extras, then select Delete prompt again.

## deletionNotice for prompt · proposed-by-other

- Heading: Another contributor's pull request is open
- Body: Nothing was pushed. Wait until it is merged or closed, then select Delete prompt again.

## deletionNotice for prompt · git-identity-missing

- Heading: Git author not set
- Body: Nothing was pushed. Run git config --global user.name "Your Name" and git config --global user.email "you@example.com", then select Delete prompt again.

## deletionNotice for prompt · commit-failed

- Heading: Deletion not proposed
- Body: Nothing was pushed. Select Delete prompt again.

## deletionNotice for prompt · promote-failed

- Heading: Deletion not proposed
- Body: The Harness is as it was. Check that you can push to the Harness on GitHub, then select Delete prompt again.

## deletionNotice for prompt · promote-in-progress

- Heading: Harness busy
- Body: Wait for that change to finish, then select Delete prompt again.

## deletionNotice for prompt · no answer from the server

- Heading: Deletion not proposed
- Body: The Maestro server didn't respond, and nothing was pushed. Select Delete prompt again.

## proposalNotice · not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings.

## proposalNotice · no-usable-origin

- Heading: No GitHub origin
- Body: Point the clone's origin at the Harness repository on GitHub.

## proposalNotice · invalid-skill

- Heading: Unusable skill name
- Body: A skill name uses lowercase letters, digits and single hyphens, like code-review.

## proposalNotice · no-answer

- Heading: GitHub didn't respond
- Body: Nothing changed on GitHub. Select Re-read Harness.

## proposalNotice · review-unavailable

- Heading: Review status unavailable
- Body: Sign in with gh auth login, then select Re-read Harness.

## proposalNotice · review-unknown

- Heading: Review status unknown
- Body: Select Re-read Harness to read GitHub again.

## proposalNotice · request-gone

- Heading: Pull request changed on GitHub
- Body: Select Re-read Harness to see its current status.

## proposalNotice · extra-requests

- Heading: Multiple pull requests
- Body: Select a View pull request link to close the extras, then select Re-read Harness.

## proposalNotice · request-exists

- Heading: Pull request already open
- Body: Select Re-read Harness to read the open pull request.

## proposalNotice · proposed-by-other

- Heading: Another contributor's pull request
- Body: Only its author can change it. Select Re-read Harness to read GitHub again.

## proposalNotice · action-failed

- Heading: Pull request unchanged
- Body: Open the pull request on GitHub and make the change there.

## proposalNotice · no answer from the server

- Heading: Pull request unchanged
- Body: The Maestro server didn't respond, and GitHub is as it was. Start the change again.

## restoreNotice for skill · not-configured

- Heading: No Harness connected
- Body: Nothing was restored. Select Change Harness location in Settings.

## restoreNotice for skill · invalid-skill

- Heading: Unusable skill name
- Body: Nothing was restored. A skill name uses lowercase letters, digits and single hyphens, like code-review.

## restoreNotice for skill · head-moved

- Heading: Confirmation out of date
- Body: Nothing was restored. Select Re-read Harness, then select Restore skill again.

## restoreNotice for skill · staged-changes

- Heading: Skill has staged changes
- Body: Nothing was restored. Unstage this skill in your Git tool, then select Restore skill again.

## restoreNotice for skill · not-in-commit

- Heading: Skill not in your last commit
- Body: Nothing was restored. Recover the folder in your Git tool instead.

## restoreNotice for skill · destination-exists

- Heading: Folder already there
- Body: Nothing was restored. Move the folder in your clone, then select Restore skill again.

## restoreNotice for skill · destination-unsafe

- Heading: Link in the Harness
- Body: Nothing was restored. Replace the link with a real folder, then select Restore skill again.
- Detail: The skill folder or the Harness .apm/skills folder is a link.

## restoreNotice for skill · destination-unreadable

- Heading: Couldn't read the skills folder
- Body: Nothing was restored. Put the .apm/skills folder back in your clone, then select Restore skill again.

## restoreNotice for skill · source-unreadable

- Heading: Couldn't read the skill in your last commit
- Body: Nothing was restored. Check your clone with your Git tool, then select Restore skill again.

## restoreNotice for skill · sparse-checkout

- Heading: Partial clone
- Body: Nothing was restored. Connect a complete clone to restore skills.

## restoreNotice for skill · merge-in-progress

- Heading: Unfinished merge
- Body: Nothing was restored. Finish or abort the merge, then select Restore skill again.

## restoreNotice for skill · rebase-in-progress

- Heading: Unfinished rebase
- Body: Nothing was restored. Finish or abort the rebase, then select Restore skill again.

## restoreNotice for skill · unresolved-conflicts

- Heading: Unresolved conflicts
- Body: Nothing was restored. Resolve the conflicts, then select Restore skill again.

## restoreNotice for skill · unreadable

- Heading: Couldn't read your clone
- Body: Nothing was restored. Make the Harness folder readable, then select Restore skill again.

## restoreNotice for skill · restore-in-progress

- Heading: Harness busy
- Body: Nothing was restored. Wait for that change to finish, then select Restore skill again.

## restoreNotice for skill · restore-failed

- Heading: Skill not restored
- Body: Nothing was restored. Make the Harness .apm/skills folder writable, then select Restore skill again.

## restoreNotice for skill · no answer from the server

- Heading: Skill not restored
- Body: Nothing was restored. The Maestro server didn't respond. Select Restore skill again.

## restoreNotice for prompt · not-configured

- Heading: No Harness connected
- Body: Nothing was restored. Select Change Harness location in Settings.

## restoreNotice for prompt · invalid-skill

- Heading: Unusable prompt name
- Body: Nothing was restored. A prompt name uses lowercase letters, digits and single hyphens, like pr-review.

## restoreNotice for prompt · head-moved

- Heading: Confirmation out of date
- Body: Nothing was restored. Select Re-read Harness, then select Restore prompt again.

## restoreNotice for prompt · staged-changes

- Heading: Prompt has staged changes
- Body: Nothing was restored. Unstage this prompt in your Git tool, then select Restore prompt again.

## restoreNotice for prompt · not-in-commit

- Heading: Prompt not in your last commit
- Body: Nothing was restored. Recover the file in your Git tool instead.

## restoreNotice for prompt · destination-exists

- Heading: File already there
- Body: Nothing was restored. Move the file in your clone, then select Restore prompt again.

## restoreNotice for prompt · destination-unsafe

- Heading: Link in the Harness
- Body: Nothing was restored. Replace the link with a real file, then select Restore prompt again.
- Detail: The prompt file or the Harness .maestro/prompts folder is a link.

## restoreNotice for prompt · destination-unreadable

- Heading: Couldn't read the prompts folder
- Body: Nothing was restored. Put the .maestro/prompts folder back in your clone, then select Restore prompt again.

## restoreNotice for prompt · source-unreadable

- Heading: Couldn't read the prompt in your last commit
- Body: Nothing was restored. Check your clone with your Git tool, then select Restore prompt again.

## restoreNotice for prompt · sparse-checkout

- Heading: Partial clone
- Body: Nothing was restored. Connect a complete clone to restore prompts.

## restoreNotice for prompt · merge-in-progress

- Heading: Unfinished merge
- Body: Nothing was restored. Finish or abort the merge, then select Restore prompt again.

## restoreNotice for prompt · rebase-in-progress

- Heading: Unfinished rebase
- Body: Nothing was restored. Finish or abort the rebase, then select Restore prompt again.

## restoreNotice for prompt · unresolved-conflicts

- Heading: Unresolved conflicts
- Body: Nothing was restored. Resolve the conflicts, then select Restore prompt again.

## restoreNotice for prompt · unreadable

- Heading: Couldn't read your clone
- Body: Nothing was restored. Make the Harness folder readable, then select Restore prompt again.

## restoreNotice for prompt · restore-in-progress

- Heading: Harness busy
- Body: Nothing was restored. Wait for that change to finish, then select Restore prompt again.

## restoreNotice for prompt · restore-failed

- Heading: Prompt not restored
- Body: Nothing was restored. Make the Harness .maestro/prompts folder writable, then select Restore prompt again.

## restoreNotice for prompt · no answer from the server

- Heading: Prompt not restored
- Body: Nothing was restored. The Maestro server didn't respond. Select Restore prompt again.

## discardNotice for skill · not-configured

- Heading: No Harness connected
- Body: Nothing was discarded. Select Change Harness location in Settings.

## discardNotice for skill · invalid-skill

- Heading: Unusable skill name
- Body: Nothing was discarded. A skill name uses lowercase letters, digits and single hyphens, like code-review.

## discardNotice for skill · sparse-checkout

- Heading: Partial clone
- Body: Nothing was discarded. Connect a complete clone to discard changes.

## discardNotice for skill · merge-in-progress

- Heading: Unfinished merge
- Body: Nothing was discarded. Finish or abort the merge, then select Discard change again.

## discardNotice for skill · rebase-in-progress

- Heading: Unfinished rebase
- Body: Nothing was discarded. Finish or abort the rebase, then select Discard change again.

## discardNotice for skill · unresolved-conflicts

- Heading: Unresolved conflicts
- Body: Nothing was discarded. Resolve the conflicts, then select Discard change again.

## discardNotice for skill · unreadable

- Heading: Couldn't read your clone
- Body: Nothing was discarded. Make the Harness folder readable, then select Discard change again.

## discardNotice for skill · no-answer

- Heading: Couldn't read your clone
- Body: Nothing was discarded. Select Close, then select Discard change again.

## discardNotice for skill · already-proposed

- Heading: Change already proposed
- Body: Nothing was discarded. Select Re-read Harness to see the skill as it is now.

## discardNotice for skill · nothing-to-discard

- Heading: Nothing to discard
- Body: Nothing was discarded. Select Re-read Harness to see the skill as it is now.

## discardNotice for skill · confirmation-stale

- Heading: Confirmation out of date
- Body: Nothing was discarded. Select Re-read Harness, then select Discard change again.

## discardNotice for skill · destination-unsafe

- Heading: Link in the Harness
- Body: Nothing was discarded. Replace the link with a real folder, then select Discard change again.
- Detail: The skill folder or the Harness .apm/skills folder is a link.

## discardNotice for skill · destination-unreadable

- Heading: Couldn't read the skills folder
- Body: Nothing was discarded. Make the Harness .apm/skills folder readable, then select Discard change again.

## discardNotice for skill · discard-in-progress

- Heading: Harness busy
- Body: Nothing was discarded. Wait for that change to finish, then select Discard change again.

## discardNotice for skill · discard-failed

- Heading: Change not discarded
- Body: Nothing was discarded. Make the Harness .apm/skills folder writable, then select Discard change again.

## discardNotice for skill · no answer from the server

- Heading: Change not discarded
- Body: Nothing was discarded. The Maestro server didn't respond. Select Discard change again.

## discardNotice for prompt · not-configured

- Heading: No Harness connected
- Body: Nothing was discarded. Select Change Harness location in Settings.

## discardNotice for prompt · invalid-skill

- Heading: Unusable prompt name
- Body: Nothing was discarded. A prompt name uses lowercase letters, digits and single hyphens, like pr-review.

## discardNotice for prompt · sparse-checkout

- Heading: Partial clone
- Body: Nothing was discarded. Connect a complete clone to discard changes.

## discardNotice for prompt · merge-in-progress

- Heading: Unfinished merge
- Body: Nothing was discarded. Finish or abort the merge, then select Discard change again.

## discardNotice for prompt · rebase-in-progress

- Heading: Unfinished rebase
- Body: Nothing was discarded. Finish or abort the rebase, then select Discard change again.

## discardNotice for prompt · unresolved-conflicts

- Heading: Unresolved conflicts
- Body: Nothing was discarded. Resolve the conflicts, then select Discard change again.

## discardNotice for prompt · unreadable

- Heading: Couldn't read your clone
- Body: Nothing was discarded. Make the Harness folder readable, then select Discard change again.

## discardNotice for prompt · no-answer

- Heading: Couldn't read your clone
- Body: Nothing was discarded. Select Close, then select Discard change again.

## discardNotice for prompt · already-proposed

- Heading: Change already proposed
- Body: Nothing was discarded. Select Re-read Harness to see the prompt as it is now.

## discardNotice for prompt · nothing-to-discard

- Heading: Nothing to discard
- Body: Nothing was discarded. Select Re-read Harness to see the prompt as it is now.

## discardNotice for prompt · confirmation-stale

- Heading: Confirmation out of date
- Body: Nothing was discarded. Select Re-read Harness, then select Discard change again.

## discardNotice for prompt · destination-unsafe

- Heading: Link in the Harness
- Body: Nothing was discarded. Replace the link with a real file, then select Discard change again.
- Detail: The prompt file or the Harness .maestro/prompts folder is a link.

## discardNotice for prompt · destination-unreadable

- Heading: Couldn't read the prompts folder
- Body: Nothing was discarded. Make the Harness .maestro/prompts folder readable, then select Discard change again.

## discardNotice for prompt · discard-in-progress

- Heading: Harness busy
- Body: Nothing was discarded. Wait for that change to finish, then select Discard change again.

## discardNotice for prompt · discard-failed

- Heading: Change not discarded
- Body: Nothing was discarded. Make the Harness .maestro/prompts folder writable, then select Discard change again.

## discardNotice for prompt · no answer from the server

- Heading: Change not discarded
- Body: Nothing was discarded. The Maestro server didn't respond. Select Discard change again.

## Concurrent change

- Heading: Newer change from a teammate
- Body: Their version still stands. Pull it into your clone, then select Propose change again.

## Status out of date · offline

- Heading: Status out of date
- Body: Select Re-read Harness to read GitHub again.
- Detail: Maestro couldn't reach GitHub, so these rows are from the last read.

## Status out of date · fetch-failed

- Heading: Status out of date
- Body: Select Re-read Harness to read GitHub again.
- Detail: GitHub gave no answer, so these rows are from the last read.

## Stage not read · unavailable

- Heading: Read 5 minutes ago
- Body: Sign in with gh auth login, then select Re-read Harness.

## Stage not read · unknown

- Heading: Read 5 minutes ago
- Body: Select Re-read Harness to read GitHub again.

## Release published, Inventory not read

- Heading: Release published
- Body: Maestro tagged v1.5.0, but Inventory wasn't read. Select Re-read Skills to see the published skills.

## Restored, status out of date · skill · proposal open

- Heading: Skill restored
- Body: The skill folder is back, but the status is out of date. Select Re-read Harness to read GitHub again.
- Detail: Your proposal remains unchanged.

## Restored, status out of date · skill · no proposal

- Heading: Skill restored
- Body: The skill folder is back, but the status is out of date. Select Re-read Harness to read GitHub again.

## Restored, status out of date · prompt · proposal open

- Heading: Prompt restored
- Body: The prompt file is back, but the status is out of date. Select Re-read Harness to read GitHub again.
- Detail: Your proposal remains unchanged.

## Restored, status out of date · prompt · no proposal

- Heading: Prompt restored
- Body: The prompt file is back, but the status is out of date. Select Re-read Harness to read GitHub again.
