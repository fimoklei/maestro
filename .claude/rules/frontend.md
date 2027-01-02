---
paths:
  - "packages/web/**"
---

# Frontend

- Import an SVG that `<use>` references with `?no-inline`, and check the mark in
  a browser: Chrome draws an inlined one empty while component tests pass.
- Server data lives in TanStack Query, never in `useState`. Define each resource
  once with `queryOptions` in its feature's factory, with an array key. A mutation
  invalidates every query it affects.
- Filter, Display and the open detail pane live in the URL, through
  `useViewOptions` and `useTableScreen`. Field text, search, selection, collapsed
  groups and dialogs are `useState`.
- Show no status before the server confirms it. Lock only what the server locks.
- Re-read unasked only on open, plus Deploy-state's rows on tab return and a
  target's deploy-state once after its update check. A dialog may poll a run it
  started or reattached to.
- A dialog's fields, checks and writes live in a component mounted only while it
  is open. The screen holds which dialog is open as one value: `null` or a union.
  A dialog that a landing read or write opens goes through `openUnlessStanding`.
- A `useEffect` only syncs with a system outside React.
