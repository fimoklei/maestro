# ADR-0038 — A release writes the Maestro skill in one commit before the tag

- **Status:** Accepted
- **Date:** 2026-12-18 (job #2247)

## Context

#2247 has an AI coding assistant suggest the fitting prompt while the person
works. The suggestion comes from a model-invoked skill that carries an index
of the released prompts and each prompt's full text. That content must reach
every machine at the release the machine follows.

Until now a release was a tag on the tip of the default branch and wrote no
file (ADR-0003, ADR-0023). Prompts live where APM never delivers them
(ADR-0019 §8).

## Decision

**At every release Maestro writes the Maestro skill `maestro-suggest-prompt`
into `.apm/skills/`, pushes it as one commit to the default branch with no
pull request, and tags that commit.** APM delivers the skill like any other;
it is part of a target's Selection.

1. Maestro builds the whole folder from the prompts at the commit the
   confirmation read: the skill file, an index with one line per prompt (name
   and description), and one file per prompt with its full text and Example.
   A release without prompts still gets the skill, which then stays silent.
2. The push holds a lease on that tip (ADR-0023). The tag lands on the new
   commit. When the folder already equals what Maestro would write, there is
   no commit and the tag lands on the tip.
3. A refused push (a protected default branch) never stops the release and
   never falls back to a pull request: the tag lands on the tip the
   confirmation read, the skill stays as the previous release left it, and
   the operator gets a warning.
4. After the push Maestro moves the local branch to the new commit, as
   Withdraw from release does (ADR-0035).
5. Nobody edits the folder by hand; the next release overwrites a hand edit.
   A release refuses when the Harness contains a skill of that name that
   Maestro did not write.

## Consequences

- Derived content reaches the default branch unreviewed. Every line of it
  comes from prompts that were reviewed and merged.
- A release that changes a prompt makes `maestro-suggest-prompt` a changed
  skill in the Update target preview.
- A Harness whose default branch is protected keeps a stale Maestro skill.
- The skill follows the Target release: a target on an older release suggests
  that release's prompts until Update target.

## Rejected alternatives

- **Maestro writes the skill folder into each tool's skills folder itself.**
  It reimplements delivery, removal and freshness that APM owns (ADR-0001),
  and a teammate would get nothing through Update target.
- **Each prompt proposal carries its own index line.** Two open proposals
  conflict on one file.
- **The skill reads `.maestro/prompts/` in the Harness clone.** The clone
  shows the Working harness, and a teammate may have no clone.
- **A hook instead of a skill.** A script cannot recognise a goal, and Maestro
  deploys no hooks (#1282).
