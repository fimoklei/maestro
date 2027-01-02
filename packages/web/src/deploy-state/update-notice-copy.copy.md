# deploy-state/update-notice-copy.ts

## Update stopped, beside its report · linked tool folder

- Heading: Linked tool folder
- Body: Replace the link ~/.claude/skills with a real folder, then select Retry update.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Update stopped, beside its report · linked skill folder

- Heading: Linked skill folder
- Body: Run rm ~/.claude/skills/tdd and then select Retry update.
- Detail: Deleting the link doesn't delete the folder it points to.

## Update stopped, beside its report · linked folder, no path

- Heading: Linked folder
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Retry update.

## Update stopped, beside its report · one hand-made folder

- Heading: Hand-made skill folder
- Body: Rename or move the folder ~/.claude/skills/tdd, then select Retry update.

## Update stopped, beside its report · two hand-made folders

- Heading: Hand-made skill folder
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/tdd, then select Retry update.

## Update stopped, beside its report · hand-made folder, no path

- Heading: Hand-made skill folder
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then select Retry update.

## Update stopped, beside its report · deployment receipt

- Heading: Outdated apm file
- Body: Move aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json out of ~/.apm/deployment-receipts, then select Retry update.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Update stopped, beside its report · deployment receipt, no file

- Heading: Outdated apm file
- Body: Move the file that names this target's folder as root out of ~/.apm/deployment-receipts, then select Retry update.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Update stopped, beside its report · timed out

- Heading: Update timed out
- Body: The update stopped after 5 minutes. Select Retry update to run it again.
- Detail: Some skills may still be on the earlier release.

## Update failed, beside its report · update-incomplete

- Heading: Update incomplete
- Body: Select Retry update to run the same release again.

## Update failed, beside its report · update-failed

- Heading: Update outcome unknown
- Body: Nothing proved the update finished. Select Retry update to run it again.

## Update preview · repo-not-registered

- Heading: Repository not registered
- Body: Select Register repository on the Repositories screen, then select Update target again.

## Update preview · no-supported-tool

- Heading: No supported tool
- Body: Neither Claude Code nor Codex is on this machine. There is nothing here to update.

## Update preview · not-deployed

- Heading: Nothing deployed here
- Body: This target follows no release. Select Deploy skill on Skills to put one on it.

## Update preview · lockfile-malformed

- Heading: Couldn't read the deployment record
- Body: Repair or delete apm.lock.yaml in the target, then select Update target again.

## Update preview · deployed-unreadable

- Heading: Couldn't read the deployed copy
- Whole run: Nothing was changed.
- Body: Make the deployed copy readable, then select Update target again.

## Update preview · inventory-not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Update target again.

## Update preview · inventory-unreadable

- Heading: Couldn't read the Inventory
- Body: Select Re-read Inventory on the Harness location screen, then select Update target again.

## Update preview · no-published-tag

- Heading: Not in any release
- Body: Select Create a release on the Harness screen, then select Update target again.

## Update preview · skill-not-in-release

- Heading: Not in the latest release
- Whole run: Nothing was changed.
- Body: The latest release doesn't contain this skill. Select Create a release on the Harness screen, then deploy again.
- Detail: The target keeps its own release.

## Update preview · inventory-origin-unavailable

- Heading: No GitHub origin
- Body: Point your clone's origin at its GitHub repository, then select Update target again.

## Update preview · ref-unresolvable

- Heading: Deployed version unknown
- Whole run: Nothing was changed.
- Body: Leave one entry for the Harness in apm.lock.yaml, then select Update target again.
- Detail: The target's record names more than one, or names no release.

## Update preview · preview-failed

- Heading: Preview didn't run
- Whole run: Nothing was changed.
- Body: Wait a moment, then select Update target again.

## Update preview · destination-symlinked

- Heading: Linked folder
- Whole run: Nothing was changed.
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Update target again.

## Update preview · hand-made-skill-folder

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then select Update target again.

## Update preview · no known code

- Heading: Preview outcome unknown
- Whole run: Nothing was changed.
- Body: Wait a moment, then select Update target again.

## Update target · repo-not-registered

- Heading: Repository not registered
- Body: Select Register repository on the Repositories screen, then select Update target again.

## Update target · no-supported-tool

- Heading: No supported tool
- Body: Neither Claude Code nor Codex is on this machine. There is nothing here to update.

## Update target · not-deployed

- Heading: Nothing deployed here
- Body: This target follows no release. Select Deploy skill on Skills to put one on it.

## Update target · lockfile-malformed

- Heading: Couldn't read the deployment record
- Body: Repair or delete apm.lock.yaml in the target, then select Update target again.

## Update target · deployed-unreadable

- Heading: Couldn't read the deployed copy
- Whole run: Nothing was changed.
- Body: Make the deployed copy readable, then select Update target again.

## Update target · inventory-not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Update target again.

## Update target · inventory-unreadable

- Heading: Couldn't read the Inventory
- Body: Select Re-read Inventory on the Harness location screen, then select Update target again.

## Update target · no-published-tag

- Heading: Not in any release
- Body: Select Create a release on the Harness screen, then select Update target again.

## Update target · skill-not-in-release

- Heading: Not in the latest release
- Whole run: Nothing was changed.
- Body: The latest release doesn't contain this skill. Select Create a release on the Harness screen, then deploy again.
- Detail: The target keeps its own release.

## Update target · inventory-origin-unavailable

- Heading: No GitHub origin
- Body: Point your clone's origin at its GitHub repository, then select Update target again.

## Update target · ref-unresolvable

- Heading: Deployed version unknown
- Whole run: Nothing was changed.
- Body: Leave one entry for the Harness in apm.lock.yaml, then select Update target again.
- Detail: The target's record names more than one, or names no release.

## Update target · preview-failed

- Heading: Preview didn't run
- Whole run: Nothing was changed.
- Body: Wait a moment, then select Update target again.

## Update target · destination-symlinked

- Heading: Linked folder
- Whole run: Nothing was changed.
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Update target again.

## Update target · hand-made-skill-folder

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then select Update target again.

## Update target · status-out-of-date

- Heading: Status out of date
- Whole run: Nothing was changed.
- Body: The target changed after the preview. Select Update target again.

## Update target · update-in-progress

- Heading: Target busy
- Body: An update is still running on this target. Wait for it to finish.

## Update target · operation-unfinished

- Heading: Unfinished operation
- Body: An earlier change on this target didn't finish. Open the target on the Deploy-state screen and finish that change, then select Update target again.

## Update target · deployed-diverged-from-lock

- Heading: Local edits
- Whole run: Nothing was changed.
- Body: Select Update target again to review the local edits before updating.

## Update target · deployed-unverifiable

- Heading: Local edits unverifiable
- Whole run: Nothing was changed.
- Body: Select Update target again to review the unverified copies before updating.
- Detail: These copies predate content tracking, so any change in them is invisible.

## Update target · manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was changed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then select Update target again.

## Update target · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was changed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then select Update target again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Update target · deployment-receipt-refused

- Heading: Outdated apm file
- Body: Move the file that names this target's folder as root out of ~/.apm/deployment-receipts, then select Retry update on the Deploy-state screen.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Update target · update-incomplete

- Heading: Update incomplete
- Body: The update is incomplete. Select Retry update to run the same release again.

## Update target · update-timed-out

- Heading: Update timed out
- Body: The update stopped after 5 minutes. Select Retry update to run it again.
- Detail: Some skills may still be on the earlier release.

## Update target · update-failed

- Heading: Update outcome unknown
- Body: Nothing proved the update finished. Check the target on the Deploy-state screen, then select Update target again.

## Update target · no known code

- Heading: Update outcome unknown
- Body: Nothing confirmed the update. Check the target on the Deploy-state screen, then select Update target again.

## Update preview · linked tool-folder

- Heading: Linked tool folder
- Whole run: Nothing was changed.
- Body: Replace the link ~/.claude/skills with a real folder, then select Update target again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Update preview · linked skill-folder

- Heading: Linked skill folder
- Whole run: Nothing was changed.
- Body: Run rm ~/.claude/skills/tdd and then select Update target again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Update preview · hand-made skill folder named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder ~/.claude/skills/tdd, then select Update target again.

## Update preview · hand-made skill folders named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Update target again.

## Update target · linked tool-folder

- Heading: Linked tool folder
- Whole run: Nothing was changed.
- Body: Replace the link ~/.claude/skills with a real folder, then select Update target again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Update target · linked skill-folder

- Heading: Linked skill folder
- Whole run: Nothing was changed.
- Body: Run rm ~/.claude/skills/tdd and then select Update target again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Update target · hand-made skill folder named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder ~/.claude/skills/tdd, then select Update target again.

## Update target · hand-made skill folders named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Update target again.

## Update target · deployment receipt named

- Heading: Outdated apm file
- Body: Move aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json out of ~/.apm/deployment-receipts, then select Retry update on the Deploy-state screen.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Global update · no known code

- Heading: Update outcome unknown
- Body: Maestro couldn't confirm that the update finished.
- Detail: Some folders may have changed. Check them on the Deploy-state screen, then select Update target again.
