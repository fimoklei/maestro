# deploy-state/removal-notice-copy.ts

## unsupported-primitive-type

- Heading: Skills only
- Whole run: Nothing was removed.
- Body: Maestro removes skills only. Select a skill, then remove again.

## invalid-name

- Heading: Unusable skill name
- Whole run: Nothing was removed.
- Body: A skill name uses lowercase letters, digits and single hyphens.

## repo-not-registered

- Heading: Repository not registered
- Body: Select Register repository on the Repositories screen, then remove again.

## no-supported-tool

- Heading: No supported tool
- Body: Neither Claude Code nor Codex is on this machine. There is nothing here to remove.

## deployed-diverged-from-lock

- Heading: Local edits
- Whole run: The skill wasn't removed.
- Body: First select Deploy skill to restore the released files.

## not-deployed

- Heading: Nothing deployed here
- Whole run: Nothing was removed.
- Body: Select Re-read Deploy-state on the Deploy-state screen to read the list again.

## lockfile-malformed

- Heading: Couldn't read the deployment record
- Body: Repair or delete apm.lock.yaml in the target, then remove again.

## ref-unresolvable

- Heading: Deployed version unknown
- Body: A removal could delete the wrong package. Deploy the skill again to restore a readable entry.

## deployed-unreadable

- Heading: Couldn't read the deployed copy
- Body: Nothing can say what a removal would delete. Make the deployed copy readable, then remove again.

## deployed-diverged-pinned-per-skill

- Heading: Local edits
- Whole run: The skill wasn't removed.
- Body: Save your changes, then restore the deployed files in your clone.

## kept-diverged-from-lock

- Heading: Other skills have local edits
- Whole run: Nothing was removed.
- Body: Removing would overwrite their edits. On Deploy-state, select Import local edits first.

## cost-not-acknowledged

- Heading: Removal not confirmed
- Whole run: Nothing was removed.
- Body: A copy changed after the check. Read the list again, then select Remove skill.

## remove-in-progress

- Heading: Target busy
- Body: A removal is still running on this target. Wait for it to finish.

## remove-incomplete

- Heading: Removal incomplete
- Body: The skill's files are still in the target. Select Retry removal to run the same removal again.

## remove-timed-out

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. On the Deploy-state screen, select Retry removal.
- Detail: Some of the skill's files may still be in the target.

## remove-timed-out-unrecorded

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. Select Remove skill to start it again.
- Detail: Some of the skill's files may still be in the target.

## remove-failed

- Heading: Removal outcome unknown
- Body: The copy may be gone or may still be there. Confirm the removal again to delete whatever is left.

## preflight-failed

- Heading: Deployed files not checked
- Body: Make the deployed copy readable, then start the removal again.

## manifest-not-recognised

- Heading: Manifest not recognised
- Whole run: Nothing was removed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then remove the skill again.

## manifest-legacy-entry

- Heading: Per-skill dependencies in apm.yml
- Whole run: Nothing was removed.
- Body: Delete each per-skill dependency on the Harness from apm.yml, then remove the skill again.
- Detail: A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.

## operation-unfinished

- Heading: Unfinished operation
- Body: An earlier change on this target didn't finish. Open the target on the Deploy-state screen and finish that change, then remove the skill again.

## destination-symlinked

- Heading: Linked folder
- Whole run: Nothing was removed.
- Body: One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, then select Remove skill again.

## hand-made-skill-folder

- Heading: Hand-made skill folder
- Whole run: Nothing was removed.
- Body: Rename or move the folder that has the skill's name in your tools' skills folders, then select Remove skill again.
- Detail: Maestro didn't create this folder, and it has the same name as a skill that stays on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.

## deployment-receipt-refused

- Heading: Outdated apm file
- Whole run: Nothing was removed.
- Body: Move the file that names this target's folder as root out of ~/.apm/deployment-receipts, then select Retry removal on the Deploy-state screen.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy.

## no known code

- Heading: Removal outcome unknown
- Body: Nothing confirmed the removal. Check the target on the Deploy-state screen to see whether the skill is still deployed.

## linked tool-folder

- Heading: Linked tool folder
- Whole run: Nothing was removed.
- Body: Replace the link ~/.claude/skills with a real folder, then select Remove skill again.
- Detail: First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.

## linked skill-folder

- Heading: Linked skill folder
- Whole run: Nothing was removed.
- Body: Run rm ~/.claude/skills/tdd and then select Remove skill again.
- Detail: Deleting the link doesn't delete the folder it points to.

## hand-made skill folder named

- Heading: Hand-made skill folder
- Whole run: Nothing was removed.
- Body: Rename or move the folder ~/.claude/skills/tdd, then select Remove skill again.
- Detail: Maestro didn't create this folder, and it has the same name as a skill that stays on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.

## hand-made skill folders named

- Heading: Hand-made skill folder
- Whole run: Nothing was removed.
- Body: Rename or move the folders ~/.claude/skills/tdd and ~/.agents/skills/caveman, then select Remove skill again.
- Detail: Maestro didn't create these folders, and they have the same names as skills that stay on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.

## deployment receipt named, copy still there

- Heading: Outdated apm file
- Whole run: Nothing was removed.
- Body: Move aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.json out of ~/.apm/deployment-receipts, then select Retry removal on the Deploy-state screen.
- Detail: apm uses this file to recognize your home or project folder. That folder seems to have been recreated since the last deploy. The skill is still there.

## local edits in a former Claude Code folder

- Heading: Local edits
- Body: Global doesn't write to ~/.claude-work/skills because CLAUDE_CONFIG_DIR changed. Delete the copy yourself, or move it out of the folder to keep your edits. Then select Remove skill again.

## local edits in two former Claude Code folders

- Heading: Local edits
- Body: Global doesn't write to ~/.claude-old/skills and ~/.claude-work/skills because CLAUDE_CONFIG_DIR changed. Delete the copies yourself, or move them out of these folders to keep your edits. Then select Remove skill again.

## local edits in a former folder and an undetected tool's folder

- Heading: Local edits
- Body: Global doesn't write to ~/.agents/skills because its tool isn't detected, or to ~/.claude-work/skills because CLAUDE_CONFIG_DIR changed. Delete the copies yourself, or move them out of these folders to keep your edits. Then select Remove skill again.

## deployed-diverged-from-lock, Edits in your clone

- Heading: Edits in your clone
- Whole run: The skill wasn't removed.
- Body: First select Deploy skill to restore the released files.

## deployed-diverged-pinned-per-skill, Edits in your clone

- Heading: Edits in your clone
- Whole run: The skill wasn't removed.
- Body: Save your changes, then restore the deployed files in your clone.

## remove-failed, copy still there

- Heading: Removal outcome unknown
- Body: Select Remove skill on the Deploy-state screen to start the removal again.
- Detail: The skill is still there.

## remove-failed, copy gone

- Heading: Removal outcome unknown
- Body: Select Re-read Deploy-state on the Deploy-state screen to read the list again.
- Detail: The skill is gone.

## remove-incomplete, copy still there

- Heading: Removal incomplete
- Body: On the Deploy-state screen, select Retry removal.

## remove-incomplete, copy gone

- Heading: Removal incomplete
- Body: On the Deploy-state screen, select Retry removal.
- Detail: The skill is gone.

## remove-timed-out, copy still there

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. On the Deploy-state screen, select Retry removal.
- Detail: The skill is still there.

## remove-timed-out, copy gone

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. On the Deploy-state screen, select Retry removal.
- Detail: The skill is gone.

## remove-timed-out-unrecorded, copy still there

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. Select Remove skill to start it again.
- Detail: The skill is still there.

## remove-timed-out-unrecorded, copy gone

- Heading: Removal timed out
- Body: The removal stopped after 5 minutes. Select Remove skill to start it again.
- Detail: The skill is gone.

## manifest-not-recognised, copy still there

- Heading: Manifest not recognised
- Whole run: Nothing was removed.
- Body: Leave one dependency on the Harness with a skills list in apm.yml, then remove the skill again.
- Detail: Maestro edits that list only, and it found another shape. The skill is still there.
