# ADR-0021 — The harness is writable in the working tree, deployable only from a tag

- **Status:** Accepted
- **Date:** 2026-08-01 (issue #352, closing write-up of the authoring-side map #343)
- **Amended:** 2026-09-06, [What Inventory says in each of its three states, now that it carries released skills only](https://github.com/fimoklei/maestro/issues/812).
- **Amended:** 2026-09-08, [What the three stages mean](https://github.com/fimoklei/maestro/issues/808) — point 10.
- **Amended:** 2026-09-10, [Keep the Harness author journey honest after a merge and a hand-made commit](https://github.com/fimoklei/maestro/issues/890) — points 11 and 12.
- **Amended:** 2026-10-04, [Delete a released skill from the Harness, from the cockpit](https://github.com/fimoklei/maestro/issues/1370) — point 13.
- **Amended:** 2026-10-12 ([#1475](https://github.com/fimoklei/maestro/issues/1475)) — the screen this record calls Inventory is now **Skills**, the first Inventory view, at `/inventory/skills`. **Inventory** names the whole collection and its sidebar heading. Its re-read control is **Re-read Skills**.
- **Amended:** 2026-10-20, [Keep, find and copy prompts in the Harness](https://github.com/fimoklei/maestro/issues/1590) — points 2, 4 and 13: the Harness also holds prompts, which are copied, never deployed.
- **Amended:** 2026-12-02, [Read the shared Harness states from fetched refs](https://github.com/fimoklei/maestro/issues/2055) — point 14, replacing #978's catch-up.

## Context

Maestro shipped consumer-only: connect a local clone of the central inventory,
deploy skills out of it. Two statements were bound on the strength of that, and
the authoring route breaks both.

- `GLOSSARY.md` → *Inventory source*: **"Read-only; Maestro never writes back to
  it."**
- ADR-0015 point 2 puts the same no-write promise on the connect gate's success
  state and calls that the product's strongest moment.

The authoring route (#399) has Maestro commit, push and tag inside that same
repo. So the promise is not a wording slip; it is a decision that has to be
reversed on the record, in every place the repo treats as binding.

The reversal is narrower than it first looks. Maestro writes in the **working
tree** and consumers deploy from a **tag** (ADR-0003). Those are two different
states of one repo, and only the first is writable. Nothing in the consumer's
experience changes.

Three inputs arrived from tickets that closed before this one:

- **#360** — the harness shape is a single constant, `.apm/skills/<name>`, and a
  harness is recognised by `apm.yml` in the repo root. The operator's earlier Harness repository is retired
  rather than migrated, so no repo carries two shapes. #360 ruled that the shape
  belongs in *this* ADR, not in ADR-0003.
- **#347** — the states had to be visible on a screen before they could be
  named. The Harness view shows movements in three tables: *Pending release*,
  *Pending review*, *Pending promotion*.
- **ADR-0019 §4** — "harness" means the agent platform in APM's glossary and the
  inventory repo here, recorded there as **drift** and explicitly left for this
  ADR to settle.

## Decision

**The harness is one repo in two states. Maestro writes in the working state;
consumers deploy or copy only from the released state.**

1. **Working harness** — the repo as it stands right now, uncommitted edits
   included. Maestro writes here, and only here. It carries no quality promise.
2. **Released harness** — the harness at its latest published tag. The only
   thing consumers deploy or copy from, and the only state the curated bar applies to.
3. **The curated bar moves, it does not disappear.** `GLOSSARY.md`'s
   *Curated / Production-ready* rule now attaches to the released harness.
   "Central" keeps meaning curated, because a consumer never sees anything else.
4. **The harness shape is `.apm/skills/<name>` for skills and
   `.maestro/prompts/<name>.md` for prompts**, and a harness is recognised by
   `apm.yml` in the repo root — APM's own marker, never a skills directory.
   Grounds and rejected alternatives are in #360; ADR-0019 §8 covers the
   prompts folder.
5. **"Harness" is this repo's name**, in the glossary as well as on the screen.
   `GLOSSARY.md` gains it as a term with an *Avoid* line naming APM's opposite
   meaning. This resolves ADR-0019 §4 from drift to a decision.
6. **`Harness` and `Central inventory` both stand.** They are the same repo seen
   from two sides — the author's and the consumer's. Neither is renamed.
7. **Inventory reads the latest published release**, including skill names and
   descriptions. A never-released skill is absent. Local edits do not change
   its released description; a local deletion does not hide it until released.
8. **Empty and unreadable are different outcomes.** A confirmed empty Inventory
   shows the approved empty state with **Open Harness**. A failed read shows
   **Inventory not read**, "Re-read Inventory to try again." and
   **Re-read Inventory**. It shows no skill list, deploy actions or zero count,
   including when an earlier read is cached. A read failure never means the
   Harness is not configured.
9. **A successful release refreshes Inventory automatically.** If that read
   fails, the unreadable state applies. Zero skills is a valid result for
   connection checks and tests; it must be established by a successful read.
10. **Stage memberships are independent.** Each of *Pending proposal*, *Pending
    review* and *Pending release* answers its own question about a different
    piece of work, so one skill may sit in several stages at once, with one row
    per stage. This replaces #518's rule that a skill appears in at most one
    table — a rule no ADR ever recorded, held only by `classify-movement.ts`.
    Membership is per stage, and so is a deletion fact: deleting locally never
    relabels an earlier change in another stage. Where a stage's read failed,
    its membership is unknown, never empty.
11. **A proposal ends at its merged pull request, not at content equality.**
    A `maestro/<skill>` branch whose tip is the head commit of a merged request
    is spent: it counts in no stage, whatever later happens to that skill on
    the default branch. The branch may stay on GitHub; Maestro never deletes
    it. Without a pull-request check the end is invisible and the branch reads
    as before (content compared with the default branch), which *Review status
    unavailable* already declares. The scaffold's `CONTRIBUTING.md` asks the
    Harness owner to enable GitHub's automatic head-branch deletion.
12. **Skill content excludes repository internals and operating-system files.**
    `.git`, `.DS_Store`, `._*`, `Thumbs.db` and `desktop.ini` are never skill
    content: Import leaves them behind, counted with the entries it already
    skips, and the scaffold writes a `.gitignore` naming them so no working
    hash or proposal carries them. A file of that kind already committed on the
    default branch stays visible: it is what consumers install, and one commit
    removes it. Maestro never writes that `.gitignore` into an existing Harness.
13. **Inventory may start an author action, but the work always lands on the
    Harness view.** **Delete skill** and **Delete prompt** are the only such
    actions: each starts on its Inventory view, Skills or Prompts, and after
    its first step the cockpit opens the Harness view with the **Deleted
    locally** row selected.
14. **Shared states come from fetched refs; the checkout is only the Working
    harness.** A Read fetches the default branch and the tags and never moves
    the clone. The operator's own change is a three-way read per item: Base is
    `merge-base HEAD <shared ref>`, Shared is the fetched default branch (or
    the tag, for Deploy), Working is the Working harness. An own change differs
    from both Base and Shared; a concurrent change is a Shared that differs
    from Base and whose newest commit on that item is not the operator's
    (`user.email`). Which branch is checked out, and whether it tracks or lags
    anything, is the operator's Git tool's concern. Only an unreadable `HEAD`
    shows a clone notice.

## Consequences

- **ADR-0015 is amended, not superseded.** Its headline — first run is a connect
  gate, not a wizard — is untouched. Its read-only promise is rewritten to the
  narrower one that is true.
- **ADR-0003 gets a correction, not an amendment.** Its decision (tag-pinned
  refs) never changed; its examples describe the retired Harness repository shape
  and its *Decision* never fixed the subpath.
- **Drift is unchanged.** ADR-0005 and ADR-0007 measure a target against tags,
  which apm resolves. A target that is current with the released harness is not
  drifted, however far the working harness has moved on. That gap is the
  *Pending release* table (#347), not a third drift facet.
- **ADR-0016 still governs Inventory's presentation.** This amendment defines
  which Harness state supplies its collection and how empty and failed reads
  differ; it does not redesign the existing list or detail pane.
- **Point 10 costs the exclusive classifier.** `classifyMovement` returns one
  state per skill; the read model has to return a membership per stage instead.
  Whether a request exists for a proposal is read through `gh` (ADR-0029), while
  content comparisons stay on tree hashes.
- Issue #557 makes the connect gate's success copy outcome-specific: found keeps
  the deploy no-write promise, while joined and scaffolded describe their
  writes and landings honestly.
- A newcomer who reads APM first meets "harness" twice, at opposite ends of the
  pipe. The *Avoid* line is the whole mitigation; the word is on a screen and a
  glossary cannot outvote that.

## Rejected alternatives

- **One name for the repo — retire "Central inventory".** Tidier glossary. It
  costs about fifty occurrences across eight files including user-facing
  connect-gate copy and its tests, which is build work, and this ticket's own
  terms forbid deciding build questions here.
- **New nouns for the two states — `draft` / `catalogue`, or `published`.**
  Rejected on two counts: `GLOSSARY.md` already lists "published" under *Avoid*,
  and #347 put a **release** button on the screen. The screen word wins. Two
  adjectives on one noun also add no vocabulary at all.
- **A third drift facet for unreleased work.** It collapses two questions that
  live on two screens — *is my repo behind?* and *is the team's work out yet?*
- **Rename the Harness view to keep `harness` reserved for APM.** Aligns with the
  engine, re-opens #347, and puts two entries reading "Inventory" in one sidebar
  — the outcome #347 rejected.
- **GitHub's auto-delete setting alone (#890).** One minute and no code, but
  Maestro scaffolds Harnesses it cannot configure on GitHub, and every skill
  promoted before the setting keeps its stale branch. Kept as advice only.
- **Ignoring operating-system files in the tree reader (#890).** Would hide a
  `.DS_Store` already on the default branch, which consumers install; the
  visible row is what gets it removed.
- **Maestro writing `.gitignore` into an existing Harness (#890).** An unasked,
  uncommitted change in the author's clone; against the working-tree promise
  that Maestro writes only through an action the author pressed.
- **Keep #978's catch-up for a clone on the default branch (#2055).** It
  still warned on every feature branch, diverged branch and local commit, and
  moved files the operator never asked Maestro to touch.
- **A separate ADR for the harness shape.** Rejected on #360: nobody looks for a
  directory constant in an ADR of its own, and ADR-0003 is consumer-side.
