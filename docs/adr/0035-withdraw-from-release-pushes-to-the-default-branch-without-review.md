# ADR-0035 — Withdraw from release pushes to the default branch without review

- **Status:** Accepted
- **Date:** 2026-10-30 (spec #1727, ticket #1729)
- **Supersedes:** #1642 stories 8 ("no change reaches the default branch
  unreviewed") and 11 ("nothing committed or pushed by the withdrawal itself")
- **Amended:** 2026-12-06, [#2065](https://github.com/fimoklei/maestro/issues/2065) — point 1: a clone whose `HEAD` is not the tip refuses when it already holds the merged change, narrowing the 2026-12-02 amendment of [#2055](https://github.com/fimoklei/maestro/issues/2055).

## Context

#1642 built **Withdraw from release** as a local write: the Working Harness got
the latest release's copy, and the author then proposed that change. On
`fimoklei/harness` the item stayed under **Pending release** and **Create a
release** still published it. Taking a merged change back cost a second review
of a change that was never released.

## Decision

**The withdrawal pushes one commit to the default branch, with no pull
request.** The commit makes only the withdrawn names equal to the latest
release. The Working Harness is never written, so the author's copy then reads
as *Not yet proposed*.

1. One port method, `withdrawOnDefaultBranch`, owns the whole git side: it
   builds the commit in a throwaway index, pushes with a lease on the tip the
   confirmation read (the pattern of ADR-0023), settles an unclear answer by
   asking the remote, and then moves the local branch and resets only the
   withdrawn paths in the index. The working tree is never touched. This is
   the one write that moves the clone (ADR-0021 point 14): without it, the
   author's copy equals Base and leaves Pending proposal, and their next pull
   overwrites it. So, while `HEAD` is not that tip, it refuses before building
   anything when `HEAD` holds a withdrawn name differently from the latest
   release: the clone already has the merged change, and only a pull makes the
   move possible (#2065). A clone that never got the change withdraws without
   moving; the author's copy stays a local change under Pending proposal and
   survives the next pull. Maestro never pulls for the operator (#2055).
2. A refused push never falls back to a pull request.
3. The commit names the merged pull request when the review read knows it.

## Consequences

- A merged change was reviewed once; taking it back before release needs no
  second review. The latest release stays the only quality promise (ADR-0021).
- Anyone who can push to the default branch can withdraw; GitHub decides who
  may push. A protected default branch refuses the press.
- A fast-forward catch-up after the push was rejected: it deletes the author's
  copy of an added item, which is unmodified against the old `HEAD`.
