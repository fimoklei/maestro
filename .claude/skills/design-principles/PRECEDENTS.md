# Precedents

How the operator chose when there was a real alternative. A precedent shows how a
rule was weighed in one situation; it sets no new rule.

## Priorities

### 1. Correct

- **A cheaper run that can miss the rules.** A pilot with an Explore agent and a
  cap on shell output left the context window 28% smaller at the first code edit,
  but the cap made one of two runs miss all of `LEARNINGS.md`.
  Chosen: leave the cap out. Over: taking both savings.
  [#2443](https://github.com/fimoklei/maestro/issues/2443),
  [a0272afe](https://github.com/fimoklei/maestro/commit/a0272afeb985828a1d02814e7fd8b22de5a67842)

### 2. Clear to the user

- **A question that refuses some answers.** Connecting by GitHub URL asked for a
  folder, then refused one outside the home folder.
  Chosen: drop the question, pick the location, show its full path afterwards.
  Over: accepting any folder. Accepted price: a less visible folder.
  [#2278](https://github.com/fimoklei/maestro/issues/2278), ADR-0042
- **A failed item in a list of results.** Three working prototypes.
  Chosen: the item's name first, the problem under it with a mark and a coloured
  heading. Over: the mark before the name, or rows grouped by reason.
  [#2283, Solution](https://github.com/fimoklei/maestro/issues/2283)

### 3. Simple

- **Several dialog texts about one run that are untrue or missing.**
  Chosen: one outcome per run that the dialog reads its texts from, by extending
  the existing types. Over: one outcome shape shared by every dialog.
  [#2424, Triage choices](https://github.com/fimoklei/maestro/issues/2424)
- **Who picks the form of a failure.** Eight Reports show a bar or rows.
  Chosen: the shared modules pick; a dialog hands over items and problems.
  Over: each dialog picks, which puts the rule in eight places. Also turned down:
  a separate module for a failure on a row.
  [#2283, Module design](https://github.com/fimoklei/maestro/issues/2283)

### 4. Fast to finish

- **A fix that reuses one existing word on several screens.**
  Chosen: no UI research and no screen design, because one existing word changes.
  [#2409, decision 3](https://github.com/fimoklei/maestro/issues/2409)

### 5. Polished

- **Proof of a new motion.** The still frames and the reduced-motion run were good;
  a video was missing because ffmpeg was not installed.
  Chosen: record both motions as video and judge the feel from it. Over: accepting
  the frames.
  [#2278, decision 4](https://github.com/fimoklei/maestro/issues/2278#issuecomment-8215691821),
  [#2286](https://github.com/fimoklei/maestro/issues/2286#issuecomment-8212979834)

## Anti-patterns

### No symptom repair

- **Skills reads empty after connecting a Harness.** Connecting did not fetch, and
  six readers took "never fetched" for "no release".
  Chosen: one module answers "what is the latest release?" and fetches when the
  clone was never read; connecting has no fetch step of its own. Accepted price:
  offline, each read of a never-read clone waits for a failed fetch.
  [#2279](https://github.com/fimoklei/maestro/issues/2279)

### No single-spot fix

- **The report names two screens, the fault is on more.** An unread release showed
  as **Not released yet** on Harness and in Settings.
  Chosen: fix every screen that shows the release, so also the sidebar, Skills and
  Prompts. Over: the two reported screens.
  [#2409, decision 1](https://github.com/fimoklei/maestro/issues/2409)
- **One Report states a failure badly.** The report was about Deploy skills on
  Global.
  Chosen: one rule for all 23 dialogs. Over: repairing that Report.
  [#2283, Solution](https://github.com/fimoklei/maestro/issues/2283)

### No silent fallbacks

- **The latest release cannot be read.** The skill rows read **Unknown**, their
  target still read **In sync**.
  Chosen: the target and its Global folders read **Unknown** too; **Behind** still
  wins when the update check finds a changed skill. Over: keeping **In sync**.
  [#2275](https://github.com/fimoklei/maestro/issues/2275#issuecomment-8191849486)

### No precedent yet

The anti-patterns on failing tests, excuse comments and new checks, and the rule on
a mistake corrected twice.
