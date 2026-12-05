---
paths:
  - "packages/core/src/harness/gh-*"
  - "docs/research/806-gh-pull-request-status.md"
---

# `gh` driver rules

Imperatives for reading and writing GitHub through the `gh` CLI — rules only.
The observed behavior behind them is in `docs/research/806-gh-pull-request-status.md`
(measured against `gh` 2.86.0).

## Grounding

- Never guess `gh` behavior — read the research file, or measure it and record
  it there with the command that produced the capture.
- Build fixtures from real `--json` captures, never retyped.

## Writing

- Recheck identity and the request itself against a fresh read before every
  write. A number the browser sent is a claim, never an authorisation.
- Never write while more than one open request matches the branch.

## Classifying output

- Never separate an absent repository from a private one — GitHub answers both
  the same way.
- Never claim absence from a bounded or incomplete answer; report the unknown
  reading instead.
- Degrade the review capability alone. A `gh` failure never blocks git or
  release facts, known links, or local files.
- Sort matching requests explicitly; never take `[0]`. One branch can carry
  several requests.

## Division of labour

- Read content from git tree hashes; read what the team did with it from `gh`.
- Never use `gh` to decide what a skill's content is, and never use refs to
  decide whether a pull request exists.

## Testing

- Keep real `gh` out of every test lane. Drive the adapter with captured
  responses and controlled process outcomes (`testing.md`).
