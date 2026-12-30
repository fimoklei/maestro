# ADR-0042 — Maestro owns the location of a Harness it clones

- **Status:** Accepted
- **Date:** 2026-12-25 (spec [#2278](https://github.com/fimoklei/maestro/issues/2278))
- **Changes** the decisions of [#555](https://github.com/fimoklei/maestro/issues/555)
  and amends ADR-0032 (the places that open the folder chooser).

## Context

Connecting a Harness by its GitHub URL asked for a second value: the folder the
clone goes in. #555 let the reader choose it, inside the home folder only. That
limit came from the in-app folder browser (ADR-0009), which could list nothing
else. ADR-0032 replaced that browser with the operating system's chooser, which
opens any folder, so **Browse** let the reader pick a folder Maestro then
refused.

The question itself was the problem: a reader who pastes a URL has not come to
choose a folder.

## Decision

1. **Maestro chooses the location.** A Harness connected by URL is cloned into
   `harnesses/<owner>/<repo>` inside Maestro's own folder (`~/.maestro`, or
   `MAESTRO_HOME` when set). Owner and repository are written in lower case, so
   every casing of one URL reaches one clone.
2. **The address may not leave that folder.** An owner or repository that is not
   a plain GitHub name, or a URL with a backslash, is refused before git runs.
   So is, on Windows only, a name Windows cannot use for a folder: one that ends
   in a dot, or a device name such as `con`.
   A link at the location, or at a folder above it inside Maestro's folder, is
   refused and never followed.
3. **A finished clone of the same repository is used again**, also when the
   repository has no commit yet. Anything else at the location, or a folder that
   cannot be read, is refused and left as it is; the refusal names its full
   path. Only an empty folder that was there before the clone counts as free:
   the clone takes its place.
4. **The location exists only once the clone is complete.** Maestro clones into
   a temporary folder beside the location, `<repo>~clone-<process>-<random>`,
   and moves it into place. A GitHub name contains no `~`, so the name never
   matches a finished clone. Something that lands at the location meanwhile is
   refused and left as it is.
5. **Only temporary clone folders are deleted:** its own after an attempt, and
   leftovers of the same repository when the next attempt starts. A leftover
   whose process still runs stays, since another Maestro may be cloning in it.
   A link is never followed.
6. **A place of the reader's own goes through the folder.** They clone it there
   and connect that folder, anywhere on the computer.
7. **The full path is shown** once connected, and in Settings.
8. **GitHub is read before a set-up offer.** When the clone at the location has
   no Harness or no default branch, connecting by URL reads the repository
   first. So it does when the clone is on the default branch and its last known
   state of that branch on GitHub lacks the Harness; a Harness on any other
   branch connects without a read. Maestro fast-forwards the clone, on the
   branch it is on, and connects the Harness GitHub has. Without one it offers the set-up, and a set-up commit
   that never reached GitHub is pushed as it is. A clone that cannot
   fast-forward, because a commit or a file in it would be lost, is refused with
   its full path. A clone that connects without this, and a connect by folder,
   read nothing from GitHub.

What this changes in #555:

| #555 | Now |
| --- | --- |
| The reader changes the parent folder with the picker | No folder choice |
| An occupied destination offers another parent folder | The reader moves or renames the folder in the way |
| Nothing is ever deleted | Maestro may delete a temporary clone folder it made itself, and nothing else |

Its other decisions stand: the same origin is reused, nothing is renamed or
suffixed, and no git output is shown.

## Consequences

- **The clone sits in a less visible folder.** A reader who edits skills by hand
  has to find it through the path Maestro shows. That is the price of not
  asking.
- The Working harness rules of ADR-0021 apply to the clone unchanged: it holds
  the reader's own work, so Maestro never treats it as a cache.
- An older clone in the home folder is neither looked for nor changed. It stays
  connected if it was connected; connecting its URL again makes a second clone.
- Deleting Maestro's folder now also deletes the clones in it, unproposed work
  included.

## Rejected alternatives

- **Allow any folder as the parent.** Fixes the refusal, and keeps the question
  nobody came to answer.
- **Keep cloning into the home folder without asking.** A new folder among the
  reader's own files, and a name taken by any folder called the same.
- **Look for a clone in the home folder first.** The result then depends on what
  happens to be there.
