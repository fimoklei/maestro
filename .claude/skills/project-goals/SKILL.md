---
name: project-goals
description: "What success is for Maestro and for each of its parts, and the proof that work is done. Call this first, before any other tool, when a task in Maestro builds, fixes or changes what the product does or shows, or asks whether something is worth doing, good enough or finished; use its proof contract before you call the work done. Skip for small mechanical edits (rename, typo)."
---

# Project goals

## 1. Main outcome

- Primary goal: **the operator sees in one glance what the Harness contains and
  what is deployed where, at which version, and changes it from Maestro**. The
  measure is the kill question in `docs/jobs.md`: a yes or no, no count.
- Each job states an **expected outcome** and its **validation**: what the
  operator can do afterwards, and the real session that shows it. The operator
  judges both when the job closes. Ask what the operator notices: does it work
  without a manual step, is the next action clear from the screen, is Maestro
  trusted enough to skip a manual check, how many steps does the task take?
- The scorecards below prove that the work is correct. They never prove that the
  job is done.
- Non-goals: **rebuilding what APM does**, **team features (roles, approvals,
  dashboards)**, **a third AI tool beside Claude Code and Codex**. Reasons:
  `docs/jobs.md` → Out of scope.

## 2. Scorecards

| Subsystem | Target metric | Pass bar | Eval command |
| --- | --- | --- | --- |
| **Connect a Harness** | Skills and prompts shown after connecting | Within 6 seconds, the median of five runs per route, network excluded; 0 attempts blocked by an earlier failure | `pnpm smoke:connect-time`, `pnpm test:git` |
| **Show state** | Untrue statements on screen | 0; an unchecked reading says `Unknown` | `pnpm test:core`, `pnpm test:integration` |
| **Deploy, Update, Remove** | Disk against what Maestro reports | 0 differences; 0 local edits lost unasked | `pnpm apm:gate` |
| **Change and release the Harness** | Work lost; unchosen changes pushed | 0; 0 | `pnpm test:git` |
| **The screen** | Layout and contrast | 0 clipped at 390px and at 200% zoom; WCAG AA in both themes | `pnpm test:web`, the `verify-ui` skill |

- Grade only the subsystems the change touches, with the matching test files by
  name. A command in the table names the lane; the full lanes run in CI, as
  `CODING_STANDARDS.md` → Checks says. `pnpm smoke:connect-time` runs in no lane:
  run it by hand while `pnpm smoke` runs.
- Every bar holds on Windows and macOS.

## 3. Done contract

- Claim "done" only with raw proof: passing test logs, before/after runs, or
  live screenshots. "Should work" is no claim.
- Match the proof to the risk:

  | The change | Proof |
  | --- | --- |
  | **Can cost work** (deploy, remove, push) | A test that fails first, on a real clone or real APM |
  | **Changes a status or other behaviour** | A test that fails first |
  | **Changes looks only** | A test that fails first; after screenshots of every changed state, judged against the approved design; one before screenshot of the reported case, reused when it exists |
  | **Changes nothing for the user** | The existing tests pass |

- `CODING_STANDARDS.md` owns when a failing test must come first. Where it asks
  for more than this table, do what it asks.
- A change meant to improve a number is measured before and after with the same
  command, and both figures go on the issue. A change that improves no number needs
  no measurement.

## 4. Zero regression

- Reject any edit that improves one subsystem while silently breaking another.
- Behaviour that changes outside the spec goes to the operator before the merge.

## 5. Autonomy threshold

- The operator approves every merge. The one exception is the apm bump, which
  `CODING_STANDARDS.md` → Checks owns.
- After **10 merges in a row** without a correction in work that changes nothing
  for the user, propose to merge that kind unattended. Count from the merged pull
  requests when proposing. A correction is a requested change at the merge stop, a
  revert or a follow-up fix.
- Propose the same for a subsystem once real-browser tests cover its flows
  cleanly: **connect by URL, connect by folder, register a repository, deploy,
  update, remove, import, propose, release, copy a prompt**.
- Releases, visible texts, new behaviour and these skills always stay with the
  operator. One bad merge takes the freedom back.
