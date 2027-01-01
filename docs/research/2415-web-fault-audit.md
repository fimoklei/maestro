# 2415 — Do the web tests catch deliberate faults?

**Answer.** Mostly. The web tests caught 25 of 30 faults. One missed fault has no visible effect; the other four are real gaps. Of the behaviour faults that have an effect they caught 17 of 20 (85%), below the 90% bar set in the issue. Recommendation: **fill the four gaps, trim nothing**.

Measured 2027-01-01 at `ec4ed2e1`, on Windows 11, Node 24.24.0, Vitest 5.1.2. One measurement, no score in CI.

## Method

- The 30 faults were written down before any test ran: six per screen, 21 behaviour and 9 presentation. They were chosen from the product code. The chooser had seen some test titles in an earlier search for duplicate tests, so the choice was not fully blind.
- `scripts/mutate.mjs` ran them one at a time in a clone, with a command that saves Vitest's full JSON report instead of stopping at the first failure.
- Each fault ran against every web test file that imports the changed module, directly or through other modules, plus the tests that scan the source: 26 to 194 files per fault.
- Baseline without a fault: 202 files, 3,631 tests, 0 failed. So a red run comes from the fault, flakiness aside; no fault was run twice.
- Each missed fault was then judged. Where the effect could be seen on screen, a throwaway probe test passed on the clean code and failed with the fault.

## Results

Paths are under `packages/web/src/`. B is behaviour, P is presentation.

| Id | Kind | File | Fault | Files run | Caught by |
| --- | --- | --- | --- | --- | --- |
| S1 | B | `skills/skills-view.tsx` | Remove from all offered for one target | 27 | `skills-view`, `table-screen-contract` |
| S2 | B | `skills/use-deployment-targets.ts` | A failed Global read counts as answered | 26 | **missed** |
| S3 | B | `skills/bulk-remove-skill-action.tsx` | Bulk remove drops its receipts | 29 | `bulk-remove-skill-action` |
| S4 | B | `skills/bulk-remove-skill-action.tsx` | No re-read after bulk remove | 29 | `bulk-remove-skill-action` |
| S5 | P | `skills/skills-columns.tsx` | Targets column sorts reversed | 28 | **missed** |
| S6 | P | `skills/skill-detail-pane.tsx` | Pane hides that targets were not read | 28 | `skill-detail-pane`, `skills-view` |
| D1 | B | `skills/plan-bulk-deploy.ts` | Skips a skill that is clean in one folder only | 34 | `bulk-deploy-action` |
| D2 | B | `skills/bulk-deploy-action.tsx` | A row's Deploy again drops its receipt | 32 | `bulk-deploy-action` |
| D3 | B | `skills/bulk-deploy-action.tsx` | Footer Deploy again stays enabled while it runs | 32 | **missed** |
| D4 | B | `skills/held-deploy-view.ts` | A hold accepts a row without a receipt | 34 | **missed** |
| D5 | B | `skills/bulk-deploy-report-view.ts` | A failed request reads as a run | 33 | `bulk-deploy-action` |
| D6 | P | `skills/bulk-deploy-report-view.ts` | Report heading leaves out failed skills | 33 | `bulk-deploy-action`, `bulk-deploy-report-view`, `bulk-deploy-written-to` |
| T1 | B | `deploy-state/use-retry-operation.ts` | No re-read after a retry | 50 | `deploy-state-view-retry` |
| T2 | B | `deploy-state/remove-skill-flow.tsx` | Remove drops its receipt | 54 | `remove-skill-row`, `remove-skill-row-global` |
| T3 | B | `deploy-state/remove-skill-flow.tsx` | A failed removal states nothing | 54 | `remove-skill-flow`, `remove-skill-row-outcome`, `remove-skill-row-retry` |
| T4 | B | `deploy-state/use-remove-preflight.ts` | An unreadable remove check reads as clean | 194 | `remove-skill-flow`, `use-remove-preflight` |
| T5 | P | `deploy-state/target-status.ts` | Behind reads In sync | 194 | `deploy-state-view-new-release`, `smoke-scenario-reading`, `target-status` |
| T6 | P | `deploy-state/skill-list-row.ts` | Latest version stands before the deployed one | 54 | `deploy-state-view-new-release`, `selected-skills`, `name-contract` |
| H1 | B | `harness/row-actions.ts` | Discard change stays enabled while writes are closed | 119 | `harness-row-menu` |
| H2 | B | `harness/harness-view-model.ts` | Release opens after a failed fetch | 61 | `harness-freshness`, `harness-view-model` |
| H3 | B | `harness/use-propose-run.ts` | No re-read after a propose run | 69 | `harness-propose-batch-flow` |
| H4 | B | `harness/propose-batch-view.ts` | A batch deletion drops the confirmed tree | 69 | `harness-propose-batch-flow` |
| H5 | P | `harness/harness-view-model.ts` | No Review status unavailable | 61 | `harness-freshness`, `harness-home-base` |
| H6 | P | `harness/propose-batch-view.ts` | Deletions come first in the confirmation | 69 | `harness-propose-batch-flow` |
| P1 | B | `harness/use-edit-prompt-flow.ts` | An invalid edit is sent | 68 | `prompts-edit-flow` |
| P2 | B | `harness/use-edit-prompt-flow.ts` | Edit prompt stays enabled while the category is saved | 68 | **missed** |
| P3 | B | `harness/use-edit-prompt-flow.ts` | A category that failed after the edit states nothing | 68 | `prompts-edit-flow` |
| P4 | B | `harness/use-edit-prompt-flow.ts` | The edit sends its own text as the text it read | 68 | `prompts-edit-flow`, `harness-edit-prompt-flow`, `harness-edit-prompt-paste` |
| P5 | P | `prompts/prompts-columns.tsx` | An invalid name shows no mark | 27 | `prompts-panel` |
| P6 | P | `prompts/prompt-text.tsx` | The copy icon always names the prompt text | 27 | `prompts-panel` |

## The missed faults

| Id | Verdict | Evidence |
| --- | --- | --- |
| D3 | Real gap, write path | Probe: a second press sent a second `/api/deploy/again` request. |
| P2 | Real gap, write path | Probe: a second press sent a second `/api/categories/assign` request. |
| S2 | Real gap, state shown | Probe: with a failed Global read, the pane no longer says "Some targets couldn't be read." |
| S5 | Real gap, presentation | Probe: one press on Targets sorts the highest count first while the header says ascending. |
| D4 | No visible effect | Read from code: `core/src/deploy/deploy-skill.ts:666` sends `copyReceipt` and `blockingCopies` together or neither, and the next condition already asks for `blockingCopies`. The server also refuses a receipt that is not 64 hex characters (`server/src/request-bodies.ts:159`). |

Counting D4 as a miss gives 17 of 21 behaviour faults (81%). Both counts stay under 90%. Presentation: 8 of 9.

## Can test files go?

This measurement supports no trimming.

- 14 of the 25 caught faults were caught by one test file only.
- The issue asks to name files that catch the same fault and nothing else. These pairs did: `remove-skill-row` and `remove-skill-row-global` (T2); `remove-skill-row-outcome` and `remove-skill-row-retry` (T3); `smoke-scenario-reading` and `target-status` (T5); `harness-edit-prompt-flow` and `harness-edit-prompt-paste` (P4); `bulk-deploy-report-view` and `bulk-deploy-written-to` (D6).
- One shared fault does not show that two files repeat each other: every file here also makes claims no fault touched. Calling a pair duplicate needs faults aimed at each claim in it.
- Test files that caught nothing are not proven useless either. The 30 faults touch 21 modules.

## What would change this

A second sample, chosen by someone who has not read the tests, that catches at least 90% of behaviour faults and misses none in a write, removal or consent path.
