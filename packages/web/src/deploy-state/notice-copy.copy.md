# deploy-state/notice-copy.ts

## Deploy · invalid-name

- Heading: Unusable skill name
- Whole run: Nothing was deployed.
- Body: Rename the skill in the Harness, then deploy again.
- Detail: A skill name uses lowercase letters, digits and single hyphens.

## Deploy · unknown-skill

- Heading: Skill not in the Inventory
- Whole run: Nothing was deployed.
- Body: Select Re-read Skills, then select the skill again.

## Deploy · inventory-not-configured

- Heading: No Harness connected
- Whole run: Nothing was deployed.
- Body: Select Change Harness location in Settings, then deploy again.

## Deploy · inventory-unreadable

- Heading: Couldn't read the Inventory
- Whole run: Nothing was deployed.
- Body: Select Re-read Skills, then deploy again.

## Deploy · repo-not-registered

- Heading: Repository not registered
- Whole run: Nothing was deployed.
- Body: Select Register repository on the Repositories screen, then deploy again.

## Deploy · inventory-origin-unavailable

- Heading: No GitHub origin
- Whole run: Nothing was deployed.
- Body: Point your clone's origin at its GitHub repository, then deploy again.

## Deploy · no-published-tag

- Heading: Not in any release
- Whole run: Nothing was deployed.
- Body: Select Create a release on the Harness screen, then deploy again.

## Deploy · local-diverged-from-tag

- Heading: Harness copy unreleased
- Whole run: Nothing was deployed.
- Body: Select Create a release on the Harness screen, then deploy again.

## Deploy · target-behind-release

- Heading: Target behind
- Body: Select Update target to update this target to the latest release.

## Deploy · deployed-diverged-from-lock

- Heading: Local edits
- Body: Deploy this skill again to replace the local edits with the latest release.

## Deploy · deployed-unverifiable

- Heading: Local edits unverifiable
- Body: Deploy this skill again to replace this copy with the latest release.
- Detail: This copy predates content tracking, so any change in it is invisible.

## Deploy · deployed-unreadable

- Heading: Couldn't read the deployed copy
- Whole run: Nothing was deployed.
- Body: Make the deployed copy readable, then deploy again.

## Deploy · lockfile-malformed

- Heading: Couldn't read the deployment record
- Whole run: Nothing was deployed.
- Body: Repair or delete apm.lock.yaml in the target, then deploy again.

## Deploy · deploy-in-progress

- Heading: Target busy
- Whole run: Nothing was deployed.
- Body: Wait for the running deploy on this target to finish, then deploy again.

## Deploy · ref-unresolvable

- Heading: Deployed version unknown
- Whole run: Nothing was deployed.
- Body: Leave one entry for the Harness in apm.lock.yaml, then deploy again.
- Detail: The target's record names more than one, or names no release.

## Deploy · not-at-target-release

- Heading: Not in the Target release
- Body: Select Update target to update this target to the latest release.

## Deploy · target-pinned-per-skill

- Heading: Pinned per skill
- Whole run: Nothing was deployed.
- Body: Select Remove skill for each skill on the Deploy-state screen. Then select Deploy skill to put them on one release.

## Deploy · manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was deployed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then deploy again.

## Deploy · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was deployed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then deploy again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Deploy · operation-unfinished

- Heading: Unfinished operation
- Whole run: Nothing was deployed.
- Body: Open the target on the Deploy-state screen and finish the earlier change, then deploy again.

## Deploy · deploy-incomplete

- Heading: Deploy incomplete
- Body: Some deployed skills are missing from the target. Open the target on the Deploy-state screen and select Retry deploy.

## Deploy · no-supported-tool

- Heading: No supported tool
- Whole run: Nothing was deployed.
- Body: Install Claude Code or Codex, then deploy again.

## Deploy · auth-required

- Heading: No GitHub access
- Whole run: Nothing was deployed.
- Body: Set up GitHub access in git, then deploy again.

## Deploy · destination-symlinked

- Heading: Linked folder
- Whole run: Nothing was written.
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then deploy again.

## Deploy · hand-made-skill-folder

- Heading: Hand-made skill folder
- Whole run: Nothing was deployed.
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then deploy again.

## Deploy · deployment-receipt-refused

- Heading: Outdated apm file
- Whole run: Nothing was deployed.
- Body: Move this target's deployment receipt out of ~/.apm/deployment-receipts, then select Retry deploy on the Deploy-state screen.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Deploy · tag-check-timed-out

- Heading: Release check timed out
- Whole run: Nothing was deployed.
- Body: Check your network connection, then deploy again.

## Deploy · deploy-timed-out

- Heading: Deploy timed out
- Body: The deploy stopped after 5 minutes. On the Deploy-state screen, select Retry deploy.
- Detail: Some deployed skills may be missing from the target.

## Deploy · deploy-failed

- Heading: Deploy didn't finish
- Body: The deploy didn't finish. On the Deploy-state screen, select Retry deploy.
- Detail: Some of the skill's files may be in the target.

## Deploy · deploy-not-started

- Heading: Deploy didn't start
- Whole run: Nothing was deployed.
- Body: Select Deploy skill on the Skills screen to try again.

## Deploy · no known code

- Heading: Deploy outcome unknown
- Body: Nothing confirmed the deploy. Deploy to this target again to re-check it.

## Retry deploy · repo-not-registered

- Heading: Repository not registered
- Whole run: Nothing was changed.
- Body: Select Register repository on the Repositories screen, then select Retry deploy again.

## Retry deploy · destination-symlinked

- Heading: Linked folder
- Whole run: Nothing was changed.
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Retry deploy again.

## Retry deploy · hand-made-skill-folder

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then select Retry deploy again.

## Retry deploy · deployment-receipt-refused

- Heading: Outdated apm file
- Whole run: Nothing was changed.
- Body: Move this target's deployment receipt out of ~/.apm/deployment-receipts, then select Retry deploy again.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Retry deploy · nothing-to-retry

- Heading: Change already finished
- Whole run: Nothing was changed.
- Body: The earlier change on this target already finished.

## Retry deploy · retry-in-progress

- Heading: Target busy
- Whole run: Nothing was changed.
- Body: Wait for the running change to finish, then select Retry deploy again.

## Retry deploy · deployed-diverged-from-lock

- Heading: Local edits
- Whole run: Nothing was changed.
- Body: Undo the local edits in the deployed files, then select Retry deploy again.

## Retry deploy · deployed-unverifiable

- Heading: Local edits unverifiable
- Whole run: Nothing was changed.
- Body: Delete the unverified copies in the target, then select Retry deploy again.
- Detail: These copies predate content tracking, so any change in them is invisible.

## Retry deploy · deployed-unreadable

- Heading: Couldn't read the deployed copy
- Whole run: Nothing was changed.
- Body: Make the deployed copy readable, then select Retry deploy again.

## Retry deploy · lockfile-malformed

- Heading: Couldn't read the deployment record
- Whole run: Nothing was changed.
- Body: Repair or delete apm.lock.yaml in the target, then select Retry deploy again.

## Retry deploy · manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was changed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then select Retry deploy again.

## Retry deploy · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was changed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then select Retry deploy again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Retry deploy · retry-incomplete

- Heading: Deploy still incomplete
- Body: Some deployed skills are missing from the target. Select Retry deploy to deploy release v0.3.4 again.

## Retry deploy · retry-timed-out

- Heading: Deploy timed out
- Body: The deploy stopped after 5 minutes. Select Retry deploy to run it again.

## Retry deploy · retry-failed

- Heading: Deploy outcome unknown
- Body: Nothing proved the deploy finished. Select Retry deploy to run it again.

## Retry deploy · no known code

- Heading: Deploy outcome unknown
- Body: Nothing proved the deploy finished. Select Retry deploy to run it again.

## Retry removal · repo-not-registered

- Heading: Repository not registered
- Whole run: Nothing was changed.
- Body: Select Register repository on the Repositories screen, then select Retry removal again.

## Retry removal · destination-symlinked

- Heading: Linked folder
- Whole run: Nothing was changed.
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Retry removal again.

## Retry removal · hand-made-skill-folder

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then select Retry removal again.
- Detail: Maestro didn't create this folder, and it has the same name as a skill that stays on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.

## Retry removal · deployment-receipt-refused

- Heading: Outdated apm file
- Whole run: Nothing was changed.
- Body: Move this target's deployment receipt out of ~/.apm/deployment-receipts, then select Retry removal again.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Retry removal · nothing-to-retry

- Heading: Change already finished
- Whole run: Nothing was changed.
- Body: The earlier change on this target already finished.

## Retry removal · retry-in-progress

- Heading: Target busy
- Whole run: Nothing was changed.
- Body: Wait for the running change to finish, then select Retry removal again.

## Retry removal · deployed-diverged-from-lock

- Heading: Local edits
- Whole run: Nothing was changed.
- Body: Undo the local edits in the deployed files, then select Retry removal again.

## Retry removal · deployed-unverifiable

- Heading: Local edits unverifiable
- Whole run: Nothing was changed.
- Body: Delete the unverified copies in the target, then select Retry removal again.
- Detail: These copies predate content tracking, so any change in them is invisible.

## Retry removal · deployed-unreadable

- Heading: Couldn't read the deployed copy
- Whole run: Nothing was changed.
- Body: Make the deployed copy readable, then select Retry removal again.

## Retry removal · lockfile-malformed

- Heading: Couldn't read the deployment record
- Whole run: Nothing was changed.
- Body: Repair or delete apm.lock.yaml in the target, then select Retry removal again.

## Retry removal · manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was changed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then select Retry removal again.

## Retry removal · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was changed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then select Retry removal again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Retry removal · retry-incomplete

- Heading: Removal still incomplete
- Body: The skill's files are still in the target. Select Retry removal to run the same removal again.

## Retry removal · retry-timed-out

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. Select Retry removal to run it again.

## Retry removal · retry-failed

- Heading: Removal outcome unknown
- Body: Nothing proved the removal finished. Select Retry removal to run it again.

## Retry removal · no known code

- Heading: Removal outcome unknown
- Body: Nothing proved the removal finished. Select Retry removal to run it again.

## Retry update · repo-not-registered

- Heading: Repository not registered
- Whole run: Nothing was changed.
- Body: Select Register repository on the Repositories screen, then select Retry update again.

## Retry update · destination-symlinked

- Heading: Linked folder
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Retry update again.

## Retry update · hand-made-skill-folder

- Heading: Hand-made skill folder
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then select Retry update again.

## Retry update · deployment-receipt-refused

- Heading: Outdated apm file
- Body: Move this target's deployment receipt out of ~/.apm/deployment-receipts, then select Retry update again.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Retry update · nothing-to-retry

- Heading: Change already finished
- Whole run: Nothing was changed.
- Body: The earlier change on this target already finished.

## Retry update · retry-in-progress

- Heading: Target busy
- Whole run: Nothing was changed.
- Body: Wait for the running change to finish, then select Retry update again.

## Retry update · deployed-diverged-from-lock

- Heading: Local edits
- Whole run: Nothing was changed.
- Body: Undo the local edits in the deployed files, then select Retry update again.

## Retry update · deployed-unverifiable

- Heading: Local edits unverifiable
- Whole run: Nothing was changed.
- Body: Delete the unverified copies in the target, then select Retry update again.
- Detail: These copies predate content tracking, so any change in them is invisible.

## Retry update · deployed-unreadable

- Heading: Couldn't read the deployed copy
- Whole run: Nothing was changed.
- Body: Make the deployed copy readable, then select Retry update again.

## Retry update · lockfile-malformed

- Heading: Couldn't read the deployment record
- Whole run: Nothing was changed.
- Body: Repair or delete apm.lock.yaml in the target, then select Retry update again.

## Retry update · manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was changed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then select Retry update again.

## Retry update · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was changed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then select Retry update again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Retry update · retry-incomplete

- Heading: Update still incomplete
- Body: The update is incomplete. Select Retry update to run the same release again.

## Retry update · retry-timed-out

- Heading: Update timed out
- Body: The update stopped after 5 minutes. Select Retry update to run it again.

## Retry update · retry-failed

- Heading: Update outcome unknown
- Body: Nothing proved the update finished. Select Retry update to run it again.

## Retry update · no known code

- Heading: Update outcome unknown
- Body: Nothing proved the update finished. Select Retry update to run it again.

## Deploy · linked tool-folder

- Heading: Linked tool folder
- Whole run: Nothing was written.
- Body: Replace the link ~/.claude/skills with a real folder, then deploy again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Deploy · linked skill-folder

- Heading: Linked skill folder
- Whole run: Nothing was written.
- Body: Run rm ~/.claude/skills/tdd and then deploy again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Deploy · hand-made skill folder named

- Heading: Hand-made skill folder
- Whole run: Nothing was deployed.
- Body: Rename or move the folder ~/.claude/skills/tdd, then deploy again.

## Deploy · hand-made skill folders named

- Heading: Hand-made skill folder
- Whole run: Nothing was deployed.
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then deploy again.
- Detail: A deploy reinstalls every skill on this target, so a folder with the same name as a skill blocks the whole deploy.

## Deploy · deployment receipt named

- Heading: Outdated apm file
- Whole run: Nothing was deployed.
- Body: Move aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json out of ~/.apm/deployment-receipts, then select Retry deploy on the Deploy-state screen.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Retry deploy · linked tool-folder

- Heading: Linked tool folder
- Whole run: Nothing was changed.
- Body: Replace the link ~/.claude/skills with a real folder, then select Retry deploy again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Retry deploy · linked skill-folder

- Heading: Linked skill folder
- Whole run: Nothing was changed.
- Body: Run rm ~/.claude/skills/tdd and then select Retry deploy again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Retry deploy · hand-made skill folder named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder ~/.claude/skills/tdd, then select Retry deploy again.
- Detail: A deploy reinstalls every skill on this target, so a folder with the same name as a skill blocks the whole deploy.

## Retry deploy · hand-made skill folders named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Retry deploy again.
- Detail: A deploy reinstalls every skill on this target, so a folder with the same name as a skill blocks the whole deploy.

## Retry deploy · deployment receipt named

- Heading: Outdated apm file
- Whole run: Nothing was changed.
- Body: Move aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json out of ~/.apm/deployment-receipts, then select Retry deploy again.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Retry removal · linked tool-folder

- Heading: Linked tool folder
- Whole run: Nothing was changed.
- Body: Replace the link ~/.claude/skills with a real folder, then select Retry removal again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Retry removal · linked skill-folder

- Heading: Linked skill folder
- Whole run: Nothing was changed.
- Body: Run rm ~/.claude/skills/tdd and then select Retry removal again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Retry removal · hand-made skill folder named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder ~/.claude/skills/tdd, then select Retry removal again.
- Detail: Maestro didn't create this folder, and it has the same name as a skill that stays on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.

## Retry removal · hand-made skill folders named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Retry removal again.
- Detail: Maestro didn't create these folders, and they have the same names as skills that stay on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.

## Retry removal · deployment receipt named

- Heading: Outdated apm file
- Whole run: Nothing was changed.
- Body: Move aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json out of ~/.apm/deployment-receipts, then select Retry removal again.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Retry update · linked tool-folder

- Heading: Linked tool folder
- Body: Replace the link ~/.claude/skills with a real folder, then select Retry update again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Retry update · linked skill-folder

- Heading: Linked skill folder
- Body: Run rm ~/.claude/skills/tdd and then select Retry update again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Retry update · hand-made skill folder named

- Heading: Hand-made skill folder
- Body: Rename or move the folder ~/.claude/skills/tdd, then select Retry update again.

## Retry update · hand-made skill folders named

- Heading: Hand-made skill folder
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Retry update again.

## Retry update · deployment receipt named

- Heading: Outdated apm file
- Body: Move aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json out of ~/.apm/deployment-receipts, then select Retry update again.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## Any surface · malformed request

- Heading: Maestro couldn't start the action
- Body: Maestro couldn't start this change. Reload the page, then try again.

## Deploy · deployed-diverged-from-lock · Edits in your clone

- Heading: Edits in your clone
- Body: Deploy this skill again to replace the edits with the latest release.

## Retry deploy · deployed-diverged-from-lock · Edits in your clone

- Heading: Edits in your clone
- Whole run: Nothing was changed.
- Body: Undo the edits in the deployed files, then select Retry deploy again.

## Retry removal · deployed-diverged-from-lock · Edits in your clone

- Heading: Edits in your clone
- Whole run: Nothing was changed.
- Body: Undo the edits in the deployed files, then select Retry removal again.

## Retry update · deployed-diverged-from-lock · Edits in your clone

- Heading: Edits in your clone
- Whole run: Nothing was changed.
- Body: Undo the edits in the deployed files, then select Retry update again.

## Bulk deploy held · the row's own local edits

- Heading: Local edits
- Body: Select Overwrite and deploy to replace the local edits with the latest release.

## Bulk deploy held · the row's own Edits in your clone

- Heading: Edits in your clone
- Body: Select Overwrite and deploy to replace the edits with the latest release.

## Bulk deploy held · the row's own unverified copy

- Heading: Local edits unverifiable
- Body: Select Overwrite and deploy to replace this copy with the latest release.
- Detail: This copy predates content tracking, so any change in it is invisible.

## Bulk deploy held · one edited skill

- Heading: Local edits
- Body: code-review has local edits. Select Overwrite and deploy to replace its edits with the latest release.

## Bulk deploy held · several edited skills

- Heading: Local edits
- Body: code-review and docs have local edits. Select Overwrite and deploy to replace their edits with the latest release.

## Bulk deploy held · edited skills, the row's own among them

- Heading: Local edits
- Body: code-review and commit-message have local edits. Select Overwrite and deploy to replace their edits with the latest release.

## Bulk deploy held · one unverified skill

- Heading: Local edits unverifiable
- Body: code-review is unverified. Select Overwrite and deploy to replace its copy with the latest release.
- Detail: This copy predates content tracking, so any change in it is invisible.

## Bulk deploy held · several unverified skills

- Heading: Local edits unverifiable
- Body: code-review and docs are unverified. Select Overwrite and deploy to replace their copies with the latest release.
- Detail: These copies predate content tracking, so any change in them is invisible.

## Bulk deploy held · edited and unverified skills

- Heading: Local edits
- Body: code-review has local edits. docs is unverified. Select Overwrite and deploy to replace their copies with the latest release.
