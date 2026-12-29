# deploy-state/notice-copy.ts

## Deploy · unsupported-primitive-type

- Heading: Skills only
- Whole run: Nothing was deployed.
- Body: Maestro deploys skills only. Select a skill, then deploy again.
- Detail: Hooks and MCP servers stay in the Harness.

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
- Detail: A deploy takes the skill from a GitHub tag, over https or ssh.

## Deploy · no-published-tag

- Heading: Not in any release
- Whole run: Nothing was deployed.
- Body: Select Create a release on the Harness screen, then deploy again.
- Detail: A deploy takes the skill from a published tag.

## Deploy · local-diverged-from-tag

- Heading: Harness copy unreleased
- Whole run: Nothing was deployed.
- Body: Select Create a release on the Harness screen, then deploy again.
- Detail: A deploy takes the latest release, not the Harness copy.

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
- Detail: Its permissions or its shape blocked the check.

## Deploy · lockfile-malformed

- Heading: Couldn't read the deployment record
- Whole run: Nothing was deployed.
- Body: Repair or delete apm.lock.yaml in the target, then deploy again.
- Detail: The file is present but doesn't parse, so the target's state is unknown.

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
- Detail: This target holds skills from separate deployments.

## Deploy · manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was deployed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then deploy again.
- Detail: Maestro edits that list only, and it found another shape.

## Deploy · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was deployed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then deploy again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Deploy · operation-unfinished

- Heading: Unfinished operation
- Whole run: Nothing was deployed.
- Body: Open the target on the Deploy-state screen and finish the earlier change, then deploy again.
- Detail: An earlier change on this target didn't finish.

## Deploy · deploy-incomplete

- Heading: Deploy incomplete
- Body: Some deployed skills are missing from the target. Open the target on the Deploy-state screen and select Retry deploy.
- Detail: apm reported success, but some files are missing.

## Deploy · no-supported-tool

- Heading: No supported tool
- Whole run: Nothing was deployed.
- Body: Install Claude Code or Codex, then deploy again.
- Detail: A global deploy puts skills into Claude Code or Codex.

## Deploy · auth-required

- Heading: No GitHub access
- Whole run: Nothing was deployed.
- Body: Set up GitHub access in git, then deploy again.
- Detail: GitHub refused the download.

## Deploy · destination-symlinked

- Heading: Linked folder
- Whole run: Nothing was written.
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then deploy again.

## Deploy · hand-made-skill-folder

- Heading: Hand-made skill folder
- Whole run: Nothing was deployed.
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then deploy again.

## Deploy · tag-check-timed-out

- Heading: Release check timed out
- Whole run: Nothing was deployed.
- Body: Check your network connection, then deploy again.
- Detail: The latest release didn't load within 1 minute.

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
- Detail: A dropped connection, or a failure this version of Maestro doesn't name.

## Remove skill · unsupported-primitive-type

- Heading: Skills only
- Body: Nothing was removed. Maestro removes skills only. Select a skill, then remove again.

## Remove skill · invalid-name

- Heading: Unusable skill name
- Body: Nothing was removed. A skill name uses lowercase letters, digits and single hyphens.

## Remove skill · repo-not-registered

- Heading: Repository not registered
- Body: Select Register repository on the Repositories screen, then remove again.

## Remove skill · no-supported-tool

- Heading: No supported tool
- Body: Neither Claude Code nor Codex is on this machine. There is nothing here to remove.

## Remove skill · deployed-diverged-from-lock

- Heading: Local edits
- Body: The skill wasn't removed. First select Deploy skill to restore the released files.

## Remove skill · not-deployed

- Heading: Nothing deployed here
- Body: Nothing was removed. Select Re-read Deploy-state on the Deploy-state screen to read the list again.

## Remove skill · lockfile-malformed

- Heading: Couldn't read the deployment record
- Body: Repair or delete apm.lock.yaml in the target, then remove again.
- Detail: The file is present but doesn't parse, so nothing can name what to remove.

## Remove skill · ref-unresolvable

- Heading: Deployed version unknown
- Body: A removal could delete the wrong package. Deploy the skill again to restore a readable entry.
- Detail: Its reference doesn't point at this skill the way a Maestro deploy would.

## Remove skill · deployed-unreadable

- Heading: Couldn't read the deployed copy
- Body: Nothing can say what a removal would delete. Make the deployed copy readable, then remove again.

## Remove skill · deployed-diverged-pinned-per-skill

- Heading: Local edits
- Body: The skill wasn't removed. Save your changes, then restore the deployed files in your clone.

## Remove skill · kept-diverged-from-lock

- Heading: Other skills have local edits
- Body: Nothing was removed. Removing would overwrite their edits. On Deploy-state, select Import local edits first.

## Remove skill · cost-not-acknowledged

- Heading: Removal not confirmed
- Body: Nothing was removed. A copy changed after the check. Read the list again, then select Remove skill.

## Remove skill · remove-in-progress

- Heading: Target busy
- Body: A removal is still running on this target. Wait for it to finish.

## Remove skill · remove-incomplete

- Heading: Removal incomplete
- Body: The skill's files are still in the target. Select Retry removal to run the same removal again.
- Detail: apm reported success, but some files remain.

## Remove skill · remove-timed-out

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. On the Deploy-state screen, select Retry removal.
- Detail: Some of the skill's files may still be in the target.

## Remove skill · remove-timed-out-unrecorded

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. Select Remove skill to start it again.
- Detail: Some of the skill's files may still be in the target.

## Remove skill · remove-failed

- Heading: Removal outcome unknown
- Body: The copy may be gone or may still be there. Confirm the removal again to delete whatever is left.
- Detail: The removal ran but proved nothing.

## Remove skill · preflight-failed

- Heading: Deployed files not checked
- Body: Make the deployed copy readable, then start the removal again.

## Remove skill · manifest-not-recognised

- Heading: Manifest not recognised
- Body: Nothing was removed. Leave one dependency on the Harness with a skills list in apm.yml, then remove the skill again.
- Detail: Maestro edits that list only, and it found another shape.

## Remove skill · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Body: Nothing was removed. Delete each per-skill dependency on the Harness from apm.yml, then remove the skill again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Remove skill · operation-unfinished

- Heading: Unfinished operation
- Body: An earlier change on this target didn't finish. Open the target on the Deploy-state screen and finish that change, then remove the skill again.

## Remove skill · destination-symlinked

- Heading: Linked folder
- Body: Nothing was removed. One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Remove skill again.

## Remove skill · hand-made-skill-folder

- Heading: Hand-made skill folder
- Body: Nothing was removed. Rename or move the folder that has the skill's name in your tools' skills folders, then select Remove skill again.
- Detail: Maestro didn't create this folder, and it has the same name as a skill that stays on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.

## Remove skill · no known code

- Heading: Removal outcome unknown
- Body: Nothing confirmed the removal. Check the target on the Deploy-state screen to see whether the skill is still deployed.
- Detail: A dropped connection, or a failure this version of Maestro doesn't name.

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
- Detail: The file is present but doesn't parse, so the target's state is unknown.

## Update preview · deployed-unreadable

- Heading: Couldn't read the deployed copy
- Body: Nothing was changed. Make the deployed copy readable, then select Update target again.
- Detail: Its permissions or its shape blocked the check.

## Update preview · inventory-not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Update target again.

## Update preview · inventory-unreadable

- Heading: Couldn't read the Inventory
- Body: Select Re-read Inventory on the Harness location screen, then select Update target again.

## Update preview · no-published-tag

- Heading: Not in any release
- Body: Select Create a release on the Harness screen, then select Update target again.
- Detail: An update moves the target to a published tag.

## Update preview · skill-not-in-release

- Heading: Not in the latest release
- Body: The latest release doesn't hold this skill. Select Create a release on the Harness screen, then deploy again.
- Detail: Nothing was changed, and the target keeps its own release.

## Update preview · inventory-origin-unavailable

- Heading: No GitHub origin
- Body: Point your clone's origin at its GitHub repository, then select Update target again.
- Detail: An update takes the skill from a GitHub tag, over https or ssh.

## Update preview · ref-unresolvable

- Heading: Deployed version unknown
- Body: Nothing was changed. Leave one entry for the Harness in apm.lock.yaml, then select Update target again.
- Detail: The target's record names more than one, or names no release.

## Update preview · preview-failed

- Heading: Preview didn't run
- Body: Nothing was changed. Wait a moment, then select Update target again.

## Update preview · destination-symlinked

- Heading: Linked folder
- Body: Nothing was written. One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Update target again.

## Update preview · hand-made-skill-folder

- Heading: Hand-made skill folder
- Body: Nothing was changed. Rename or move the folder that has the skill's name in your tools' skills folders, then select Update target again.
- Detail: Maestro didn't create this folder, and it has the same name as a deployed skill.

## Update preview · no known code

- Heading: Preview outcome unknown
- Body: Nothing was changed. Wait a moment, then select Update target again.
- Detail: A dropped connection, or a failure this version of Maestro doesn't name.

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
- Detail: The file is present but doesn't parse, so the target's state is unknown.

## Update target · deployed-unreadable

- Heading: Couldn't read the deployed copy
- Body: Nothing was changed. Make the deployed copy readable, then select Update target again.
- Detail: Its permissions or its shape blocked the check.

## Update target · inventory-not-configured

- Heading: No Harness connected
- Body: Select Change Harness location in Settings, then select Update target again.

## Update target · inventory-unreadable

- Heading: Couldn't read the Inventory
- Body: Select Re-read Inventory on the Harness location screen, then select Update target again.

## Update target · no-published-tag

- Heading: Not in any release
- Body: Select Create a release on the Harness screen, then select Update target again.
- Detail: An update moves the target to a published tag.

## Update target · skill-not-in-release

- Heading: Not in the latest release
- Body: The latest release doesn't hold this skill. Select Create a release on the Harness screen, then deploy again.
- Detail: Nothing was changed, and the target keeps its own release.

## Update target · inventory-origin-unavailable

- Heading: No GitHub origin
- Body: Point your clone's origin at its GitHub repository, then select Update target again.
- Detail: An update takes the skill from a GitHub tag, over https or ssh.

## Update target · ref-unresolvable

- Heading: Deployed version unknown
- Body: Nothing was changed. Leave one entry for the Harness in apm.lock.yaml, then select Update target again.
- Detail: The target's record names more than one, or names no release.

## Update target · preview-failed

- Heading: Preview didn't run
- Body: Nothing was changed. Wait a moment, then select Update target again.

## Update target · destination-symlinked

- Heading: Linked folder
- Body: Nothing was written. One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Update target again.

## Update target · hand-made-skill-folder

- Heading: Hand-made skill folder
- Body: Nothing was changed. Rename or move the folder that has the skill's name in your tools' skills folders, then select Update target again.
- Detail: Maestro didn't create this folder, and it has the same name as a deployed skill.

## Update target · status-out-of-date

- Heading: Status out of date
- Body: Nothing was changed. The target changed after the preview. Select Update target again.

## Update target · update-in-progress

- Heading: Target busy
- Body: An update is still running on this target. Wait for it to finish.

## Update target · operation-unfinished

- Heading: Unfinished operation
- Body: An earlier change on this target didn't finish. Open the target on the Deploy-state screen and finish that change, then select Update target again.

## Update target · deployed-diverged-from-lock

- Heading: Local edits
- Body: Nothing was changed. Select Update target again to review the local edits before updating.

## Update target · deployed-unverifiable

- Heading: Local edits unverifiable
- Body: Nothing was changed. Select Update target again to review the unverified copies before updating.
- Detail: These copies predate content tracking, so any change in them is invisible.

## Update target · manifest-not-recognised

- Heading: Manifest not recognised
- Body: Nothing was changed. Leave one dependency on the Harness with a skills list in apm.yml, then select Update target again.
- Detail: Maestro edits that list only, and it found another shape.

## Update target · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Body: Nothing was changed. Delete each per-skill dependency on the Harness from apm.yml, then select Update target again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Update target · update-incomplete

- Heading: Update incomplete
- Body: The update is incomplete. Select Retry update to run the same release again.
- Detail: apm reported success, but some files are missing.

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
- Detail: A dropped connection, or a failure this version of Maestro doesn't name.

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
- Detail: Its permissions or its shape blocked the check.

## Retry deploy · lockfile-malformed

- Heading: Couldn't read the deployment record
- Whole run: Nothing was changed.
- Body: Repair or delete apm.lock.yaml in the target, then select Retry deploy again.
- Detail: The file is present but doesn't parse, so the target's state is unknown.

## Retry deploy · manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was changed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then select Retry deploy again.
- Detail: Maestro edits that list only, and it found another shape.

## Retry deploy · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was changed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then select Retry deploy again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Retry deploy · retry-incomplete

- Heading: Deploy still incomplete
- Body: Some deployed skills are missing from the target. Select Retry deploy to deploy release v0.3.4 again.
- Detail: apm reported success, but some files are missing.

## Retry deploy · retry-timed-out

- Heading: Deploy timed out
- Body: The deploy stopped after 5 minutes. Select Retry deploy to run it again.

## Retry deploy · retry-failed

- Heading: Deploy outcome unknown
- Body: Nothing proved the deploy finished. Select Retry deploy to run it again.

## Retry deploy · no known code

- Heading: Deploy outcome unknown
- Body: Nothing proved the deploy finished. Select Retry deploy to run it again.
- Detail: A dropped connection, or a failure this version of Maestro doesn't name.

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
- Detail: Its permissions or its shape blocked the check.

## Retry removal · lockfile-malformed

- Heading: Couldn't read the deployment record
- Whole run: Nothing was changed.
- Body: Repair or delete apm.lock.yaml in the target, then select Retry removal again.
- Detail: The file is present but doesn't parse, so the target's state is unknown.

## Retry removal · manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was changed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then select Retry removal again.
- Detail: Maestro edits that list only, and it found another shape.

## Retry removal · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was changed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then select Retry removal again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Retry removal · retry-incomplete

- Heading: Removal still incomplete
- Body: The skill's files are still in the target. Select Retry removal to run the same removal again.
- Detail: apm reported success, but some files are missing.

## Retry removal · retry-timed-out

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. Select Retry removal to run it again.

## Retry removal · retry-failed

- Heading: Removal outcome unknown
- Body: Nothing proved the removal finished. Select Retry removal to run it again.

## Retry removal · no known code

- Heading: Removal outcome unknown
- Body: Nothing proved the removal finished. Select Retry removal to run it again.
- Detail: A dropped connection, or a failure this version of Maestro doesn't name.

## Retry update · repo-not-registered

- Heading: Repository not registered
- Whole run: Nothing was changed.
- Body: Select Register repository on the Repositories screen, then select Retry update again.

## Retry update · destination-symlinked

- Heading: Linked folder
- Whole run: Nothing was changed.
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Retry update again.

## Retry update · hand-made-skill-folder

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then select Retry update again.
- Detail: Maestro didn't create this folder, and it has the same name as a deployed skill.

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
- Detail: Its permissions or its shape blocked the check.

## Retry update · lockfile-malformed

- Heading: Couldn't read the deployment record
- Whole run: Nothing was changed.
- Body: Repair or delete apm.lock.yaml in the target, then select Retry update again.
- Detail: The file is present but doesn't parse, so the target's state is unknown.

## Retry update · manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was changed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then select Retry update again.
- Detail: Maestro edits that list only, and it found another shape.

## Retry update · manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was changed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then select Retry update again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## Retry update · retry-incomplete

- Heading: Update still incomplete
- Body: The update is incomplete. Select Retry update to run the same release again.
- Detail: apm reported success, but some files are missing.

## Retry update · retry-timed-out

- Heading: Update timed out
- Body: The update stopped after 5 minutes. Select Retry update to run it again.

## Retry update · retry-failed

- Heading: Update outcome unknown
- Body: Nothing proved the update finished. Select Retry update to run it again.

## Retry update · no known code

- Heading: Update outcome unknown
- Body: Nothing proved the update finished. Select Retry update to run it again.
- Detail: A dropped connection, or a failure this version of Maestro doesn't name.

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
- Detail: This folder has the same name as the skill.

## Deploy · hand-made skill folders named

- Heading: Hand-made skill folder
- Whole run: Nothing was deployed.
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then deploy again.
- Detail: A deploy reinstalls every skill on this target, so a folder with the same name as a skill blocks the whole deploy.

## Remove skill · linked tool-folder

- Heading: Linked tool folder
- Body: Nothing was removed. Replace the link ~/.claude/skills with a real folder, then select Remove skill again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Remove skill · linked skill-folder

- Heading: Linked skill folder
- Body: Nothing was removed. Run rm ~/.claude/skills/tdd and then select Remove skill again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Remove skill · hand-made skill folder named

- Heading: Hand-made skill folder
- Body: Nothing was removed. Rename or move the folder ~/.claude/skills/tdd, then select Remove skill again.
- Detail: Maestro didn't create this folder, and it has the same name as a skill that stays on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.

## Remove skill · hand-made skill folders named

- Heading: Hand-made skill folder
- Body: Nothing was removed. Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Remove skill again.
- Detail: Maestro didn't create these folders, and they have the same names as skills that stay on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.

## Update preview · linked tool-folder

- Heading: Linked tool folder
- Body: Nothing was changed. Replace the link ~/.claude/skills with a real folder, then select Update target again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Update preview · linked skill-folder

- Heading: Linked skill folder
- Body: Nothing was changed. Run rm ~/.claude/skills/tdd and then select Update target again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Update preview · hand-made skill folder named

- Heading: Hand-made skill folder
- Body: Nothing was changed. Rename or move the folder ~/.claude/skills/tdd, then select Update target again.
- Detail: Maestro didn't create this folder, and it has the same name as a deployed skill.

## Update preview · hand-made skill folders named

- Heading: Hand-made skill folder
- Body: Nothing was changed. Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Update target again.
- Detail: Maestro didn't create these folders, and they have the same names as deployed skills.

## Update target · linked tool-folder

- Heading: Linked tool folder
- Body: Nothing was changed. Replace the link ~/.claude/skills with a real folder, then select Update target again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Update target · linked skill-folder

- Heading: Linked skill folder
- Body: Nothing was changed. Run rm ~/.claude/skills/tdd and then select Update target again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Update target · hand-made skill folder named

- Heading: Hand-made skill folder
- Body: Nothing was changed. Rename or move the folder ~/.claude/skills/tdd, then select Update target again.
- Detail: Maestro didn't create this folder, and it has the same name as a deployed skill.

## Update target · hand-made skill folders named

- Heading: Hand-made skill folder
- Body: Nothing was changed. Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Update target again.
- Detail: Maestro didn't create these folders, and they have the same names as deployed skills.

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

## Retry update · linked tool-folder

- Heading: Linked tool folder
- Whole run: Nothing was changed.
- Body: Replace the link ~/.claude/skills with a real folder, then select Retry update again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## Retry update · linked skill-folder

- Heading: Linked skill folder
- Whole run: Nothing was changed.
- Body: Run rm ~/.claude/skills/tdd and then select Retry update again.
- Detail: Deleting the link doesn't delete the folder it points to.

## Retry update · hand-made skill folder named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folder ~/.claude/skills/tdd, then select Retry update again.
- Detail: Maestro didn't create this folder, and it has the same name as a deployed skill.

## Retry update · hand-made skill folders named

- Heading: Hand-made skill folder
- Whole run: Nothing was changed.
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Retry update again.
- Detail: Maestro didn't create these folders, and they have the same names as deployed skills.

## Any surface · malformed request

- Heading: Maestro couldn't start the action
- Body: Maestro couldn't start this change. Reload the page, then try again.

## Remove skill · local edits in a former Claude Code folder

- Heading: Local edits
- Body: Global doesn't write to ~/.claude-work/skills because CLAUDE_CONFIG_DIR changed. Delete the copy yourself, or move it out of the folder to keep your edits. Then select Remove skill again.

## Remove skill · local edits in two former Claude Code folders

- Heading: Local edits
- Body: Global doesn't write to ~/.claude-old/skills and ~/.claude-work/skills because CLAUDE_CONFIG_DIR changed. Delete the copies yourself, or move them out of these folders to keep your edits. Then select Remove skill again.

## Remove skill · local edits in a former folder and an undetected tool's folder

- Heading: Local edits
- Body: Global doesn't write to ~/.agents/skills because its tool isn't detected, or to ~/.claude-work/skills because CLAUDE_CONFIG_DIR changed. Delete the copies yourself, or move them out of these folders to keep your edits. Then select Remove skill again.

## Deploy · deployed-diverged-from-lock · Edits in your clone

- Heading: Edits in your clone
- Body: Deploy this skill again to replace the edits with the latest release.

## Remove skill · deployed-diverged-from-lock · Edits in your clone

- Heading: Edits in your clone
- Body: The skill wasn't removed. First select Deploy skill to restore the released files.

## Remove skill · deployed-diverged-pinned-per-skill · Edits in your clone

- Heading: Edits in your clone
- Body: The skill wasn't removed. Save your changes, then restore the deployed files in your clone.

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

## Global update · no known code

- Heading: Update outcome unknown
- Body: Maestro couldn't confirm that the update finished.
- Detail: Some folders may have changed. Check them on the Deploy-state screen, then select Update target again.

## Bulk deploy held · one edited skill

- Heading: Local edits
- Body: code-review has local edits. Select Deploy commit-message again to replace its edits with the latest release.

## Bulk deploy held · several edited skills

- Heading: Local edits
- Body: code-review and docs have local edits. Select Deploy commit-message again to replace their edits with the latest release.

## Bulk deploy held · edited skills, the row's own among them

- Heading: Local edits
- Body: code-review and commit-message have local edits. Select Deploy commit-message again to replace their edits with the latest release.

## Bulk deploy held · one unverified skill

- Heading: Local edits unverifiable
- Body: code-review is unverified. Select Deploy commit-message again to replace its copy with the latest release.
- Detail: This copy predates content tracking, so any change in it is invisible.

## Bulk deploy held · several unverified skills

- Heading: Local edits unverifiable
- Body: code-review and docs are unverified. Select Deploy commit-message again to replace their copies with the latest release.
- Detail: These copies predate content tracking, so any change in them is invisible.

## Bulk deploy held · edited and unverified skills

- Heading: Local edits
- Body: code-review has local edits. docs is unverified. Select Deploy commit-message again to replace their copies with the latest release.
