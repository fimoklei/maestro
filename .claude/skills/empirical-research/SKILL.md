---
name: empirical-research
description: "Test a proposal for Maestro with real evidence and return a verdict. Call this first, before any other tool, when a decision in Maestro (a new feature or rough idea, an architecture choice, adopting a dependency or tool, \"should we do X?\") rests on an unverified assumption, being wrong would be costly, and evidence could change the choice. Skip when existing evidence or a direct lookup settles it, for low-risk decisions that are easily reversed, and for small mechanical edits (rename, typo)."
---

# Empirical research

Take the proposed change from the request or current discussion. Compare it with keeping the current behavior. A verdict grants no extra permission to implement, deploy, or change policy.

## When to run

**Would knowing the answer change what I am about to do?** Yes: research it. No: go on.

Research when **all** of these hold:

- A decision depends on an unverified assumption.
- Being wrong would materially affect scope, architecture, user experience, correctness, cost or implementation effort.
- Obtaining evidence could change the decision.

Skip when **any** of these holds:

- Existing evidence already settles the question.
- A direct lookup resolves the uncertainty.
- The decision is low-risk and easily reversible.
- The result would not change the decision.

## 1. Find the decision criteria

- Load `/design-principles` and `/project-goals` and follow their references. Check both project-wide goals and those of the affected subsystem.
- If either is thin on the question, check `AGENTS.md`, `docs/jobs.md`, `docs/adr/`, `docs/research/` and the tests. Cite the file and section or line for each criterion. Separate explicit commitments from inferred conventions. Use existing behavior as a baseline. Never promote it to a requirement without support.
- Distinguish hard constraints from preferences. Use documented priorities. If the project gives no usable criteria, test the explicit outcome in the request. Mark other assumptions as provisional and leave missing targets or conflicts visible. Continue with checks that hold across plausible interpretations.

## 2. Decide what would settle it

Before testing, write down the choice, who or what it affects, and the observable difference that would justify changing course. Name a result that would rule the proposal out.

Set a small budget in checks, time, or cost. Reserve one check to challenge the provisional result. Stop after that challenge when the criteria settle the choice, or at the budget limit. A limit on research supplies no evidence for either side.

## 3. Try to rule it out cheaply

Run the least expensive authorized check that could disprove the key claim. Choose evidence that answers the actual question.

- For behavior, run a failing case or a disposable prototype against the baseline and proposal on identical inputs.
- For performance, compare representative workloads under the same conditions. Repeat noisy measurements and report the spread.
- For compatibility, identify the version from the lockfile or runtime. Check the matching primary docs, release notes, or source. Test the integration if the docs leave room for doubt.
- For precedent, inspect the relevant diff, tests, and reason for a change or revert. Check whether those conditions still hold.

Test only where nothing of the operator's can change:

- **git behavior:** a throwaway real clone.
- **apm behavior:** the real `apm` with a throwaway home folder and target (`.claude/rules/apm-driver.md`).
- **the cockpit:** the smoke sandbox, `pnpm smoke` (the `verify-in-smoke` skill).

Never test on the operator's own Harness or home folder.

Record the command and input, commit and path, or source URL and version alongside the observation. Keep inferences separate. A failed lookup is **unknown**. Report absence only within a scope you successfully checked.

## 4. Challenge the provisional verdict

Name the strongest case for reversing it. Actually try it, even if the first result looked decisive. For example, replay an edge case, remove a benchmark confounder, or test the smallest fix for a rejected proposal.

If recommending a fix, test the new failure mode it introduces. Keep an unverified fix as a follow-up to the original verdict.

Record what changed, including conflicting results. If blocked, report the untested claim and how it limits the decision. Never report a planned check as evidence.

## 5. Make the call

For each relevant principle and goal, give its citation, **supports / violates / untouched / unknown**, and a reason tied to evidence. Use **untouched** for a demonstrated lack of impact. Show how any proposed variant changes the assessment. A tally cannot override a hard constraint.

When the rules omit a decision criterion or conflict, cite the case that exposes it. Propose exact wording and a destination in `design-principles` or `project-goals`, or the document that owns the rule. State which future decision it would settle. Leave the edit unapplied and decide under the current rules. Keep implementation details of a proposed fix out of project policy.

Put the result on the issue, as `docs/agents/issue-tracker.md` says, and return it: a short record of the decision, criteria, checks, strongest counterevidence, remaining unknowns, and any proposed edits. End with one verdict, confidence (high, medium, or low) with a reason, and the specific observation or policy change that would reverse it.

- **Adopt** when the proposal meets the stated bar and respects the constraints.
- **Adapt** when a specific tested revision meets the bar. Say exactly what changes.
- **Reject** when evidence rules out the proposal as stated or shows it misses a required benefit.
- **Escalate to the human** when a material tradeoff, missing authority, or unresolved fact could change the choice and no permitted check within budget can settle it. Ask one focused question and explain how the answer changes the call.

Decide without asking when the same verdict holds across the remaining uncertainty. If no empirical check succeeded, escalate and name the smallest check needed.

See [EXAMPLE.md](EXAMPLE.md) for the shape of a finished record.

Adapted from [DannyMac180/skills](https://github.com/DannyMac180/skills/blob/c664d65d44b9a222ff0e928cd814f8627957166e/empirical-research/SKILL.md), MIT ([LICENSE](LICENSE)).
