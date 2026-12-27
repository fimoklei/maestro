# ADR-0041 — One path form with forward slashes, converted at the edges

- **Status:** Accepted
- **Date:** 2026-12-26 (spec [#2302](https://github.com/fimoklei/maestro/issues/2302))

## Context

Maestro is developed and used on macOS and on Windows. Code and tests joined
and compared paths as text with `/`, while Node on Windows returns `\`. On one
commit with green CI, 857 of 7967 tests failed on Windows, 696 of them in the
core lane for this one reason. Real Windows defects hid among them.

## Decision

1. **The form.** Inside Maestro every path uses `/`, on every system. A Windows
   path has an upper-case drive letter (`C:/Users/me/project`) and a network
   path starts with `//server/share`. A path has no trailing slash, except the
   root of a drive or of the file system. On macOS and Linux `\` is a legal
   character in a file name and stays as it is. The cockpit shows this form.
2. **One module owns it**, `packages/core/src/filesystem/path-form.ts`: plain
   functions, not a port. Only `fromSystem` knows about systems, and its
   `platform` is required. The other functions take paths already in the form,
   so every system can test a Windows path. `web` imports it as
   `@maestro/core/path-form`.
3. **The system is chosen once**, as `platform` beside `env` on the ports the
   use cases are composed from. Production passes the running system. No other
   product code reads the running system to handle a path.
4. **A path is converted where it enters, and nowhere else.** A new source of
   paths is added to this list:
   1. the adapters that read a real path from disk. They use the system's
      native variant, which returns the letter case on disk and the long form
      of a short name such as `RUNNER~1`;
   2. the home folder, the temp folder and environment variables that name a
      folder;
   3. every path git prints that may be absolute: the repository root, and the
      location of a file in the git folder;
   4. a path the operator types or picks in the **Folder chooser**;
   5. the stored config, in every field that contains a path, the key of an
      unfinished operation included;
   6. the lockfile apm writes.
5. **`relativeInside` is the one inside check.** The root itself gives an empty
   text and a path outside gives `null`, so a caller compares with `null`.
   `relativeBelow` is the same check with the root itself counted as outside.
   `join` and `resolveIn` stay apart, so an absolute path from input cannot
   replace the base unnoticed. Neither blocks `..`.
6. **No separate type for a converted path.** It would change the paths in most
   tests.

## Consequences

- Node and git on Windows accept `/`. An adapter that starts a program that
  needs the system's own form converts there.
- Without a separate type, the compiler does not find a forgotten conversion;
  only a test on Windows does. The Windows job in CI is part of this decision.
- A config stored with `\` is read in the form and written back in it at the
  next change. No repository is lost or doubled.
- `isAbsolute` accepts `C:/…` on every system, so on a Mac such input reads as
  not found instead of relative. `C:x`, relative to a drive's current folder,
  is not absolute.
- Text comparison is exact. Two spellings of one folder become equal only after
  the real path is read. Two places ignore letter case on Windows, through
  `packages/core/src/filesystem/letter-case.ts`: the check before a typed clone
  folder's real path is read, and a folder label in Import local edits.

## Rejected alternatives

- **Node's POSIX path functions everywhere.** They treat `C:/…` as relative and
  drop a slash from a network path.
- **The system's own form, compared with care.** Every place that handles a path
  has to know about separators, which is what failed.
