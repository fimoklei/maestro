# deploy-state/remove-edits-notice-copy.ts

## Restore the released files

First select Deploy skill to restore the released files.

## Other skills edited

Other skills have local edits

## Other skills edited step

Removing would overwrite their edits. On Deploy-state, select Import local edits first.

## Pinned per skill edits step

Save your changes, then restore the deployed files in your clone.

## Unverified copy kept · one skill on a repository

- Heading: Overwrites an unverified skill
- Body: Removing a skill also redeploys existing skills. commit-message-conventions is unverified, so any edits in its copy will be lost.
- Detail: Maestro holds no record of this copy's deployed files. To keep any edits, copy its folder elsewhere before you remove the skill.

## Unverified copy kept · several skills on a repository

- Heading: Overwrites 2 unverified skills
- Body: Removing a skill also redeploys existing skills. commit-message-conventions and prototype are unverified, so any edits in their copies will be lost.
- Detail: Maestro holds no record of these copies' deployed files. To keep any edits, copy their folders elsewhere before you remove the skill.

## Unverified copy kept · one skill in one Global folder

- Heading: Overwrites an unverified skill
- Body: Removing a skill also redeploys existing skills. commit-message-conventions is unverified in ~/.claude/skills, so any edits in that copy will be lost.
- Detail: Maestro holds no record of this copy's deployed files. To keep any edits, copy its folder elsewhere before you remove the skill.

## Unverified copy kept · one skill in both Global folders

- Heading: Overwrites an unverified skill
- Body: Removing a skill also redeploys existing skills. commit-message-conventions is unverified in ~/.claude/skills and ~/.agents/skills, so any edits in those copies will be lost.
- Detail: Maestro holds no record of these copies' deployed files. To keep any edits, copy their folders elsewhere before you remove the skill.

## Unverified copy kept · several skills in one shared folder

- Heading: Overwrites 2 unverified skills
- Body: Removing a skill also redeploys existing skills. commit-message-conventions and prototype are unverified in ~/.claude/skills, so any edits in their copies will be lost.
- Detail: Maestro holds no record of these copies' deployed files. To keep any edits, copy their folders elsewhere before you remove the skill.

## Unverified copy kept · several skills in different folders

- Heading: Overwrites 2 unverified skills
- Body: Removing a skill also redeploys existing skills. These skills are unverified, so any edits in their copies will be lost:
- Detail: Maestro holds no record of these copies' deployed files. To keep any edits, copy their folders elsewhere before you remove the skill.
- Items:
  - commit-message-conventions in ~/.claude/skills
  - prototype in ~/.claude/skills and ~/.agents/skills

## Unwritten folder step · one undetected tool

Global doesn't write to ~/.agents/skills because its tool isn't detected. Delete the copy yourself. Then select Remove skill again.

## Unwritten folder step · two undetected tools

Global doesn't write to ~/.agents/skills and ~/.gemini/skills because their tools aren't detected. Delete the copies yourself. Then select Remove skill again.

## Unwritten folder step · one former folder

Global doesn't write to ~/.claude/skills because CLAUDE_CONFIG_DIR changed. Delete the copy yourself, or move it out of the folder to keep your edits. Then select Remove skill again.

## Unwritten folder step · two former folders

Global doesn't write to ~/.claude/skills and ~/.claude-old/skills because CLAUDE_CONFIG_DIR changed. Delete the copies yourself, or move them out of these folders to keep your edits. Then select Remove skill again.

## Unwritten folder step · one undetected tool and a former folder

Global doesn't write to ~/.agents/skills because its tool isn't detected, or to ~/.claude/skills because CLAUDE_CONFIG_DIR changed. Delete the copies yourself, or move them out of these folders to keep your edits. Then select Remove skill again.

## Unwritten folder step · two undetected tools and a former folder

Global doesn't write to ~/.agents/skills and ~/.gemini/skills because their tools aren't detected, or to ~/.claude/skills because CLAUDE_CONFIG_DIR changed. Delete the copies yourself, or move them out of these folders to keep your edits. Then select Remove skill again.
