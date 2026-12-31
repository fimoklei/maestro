# 2443 — What keeps code reading from filling a build session's context window?

**Answer.** An Explore agent that finds the code first, together with a 16,000-character cap on shell output, left the window 28% smaller at the first code edit in two pilot runs. The pilot cannot say which of the two did it. The cap made one run miss project rules, so Maestro adopts the Explore agent and not the cap.

Measured 2026-12-30 with Claude Code 2.1.358 and Opus 5.6 at medium effort, on Windows.

## Starting point

19 build sessions, 24 to 30 December 2026, 400k window:

- Peak: median 216k tokens. Five sessions were compacted.
- At the first code edit: median 138k, of which code reading 43k.
- 32% of the code read was in files no later step edited or named. That does not prove it was useless.
- No session used the Explore agent.
- Code is read through `cat` and `sed`, so a tool that only watches Read misses most of it.

## Pilot

Ticket #2275 on the first parent of `cea3dc9b`, one headless session per run. The baseline runs had neither measure. Both pilot runs had both: `bashOutputMaxChars: 16000`, and a prompt line that asks for an Explore agent first, returning file paths with line ranges.

| | Baseline 1 | Baseline 2 | Pilot 1 | Pilot 2 |
| --- | --- | --- | --- | --- |
| Tokens at the first code edit | 207k | 172k | 134k | 139k |
| Of which code reading | 119k | 98k | 50k | 58k |
| Peak | 274k | 252k | 194k | 202k |
| Hidden tests failed, of 345 | 4 | 8 | 7 | 8 |
| Typecheck and lint | pass | pass | pass | pass |
| Cost | $3.97 | $3.96 | $4.43 | not recorded |

The pass line, set before the first run, was both runs below 172k and at most 8 hidden tests failed. Both met it.

- **Side effect.** Pilot 1 read several rule files in one `cat`. The cap cut the output, and the run never read the rest: before its first edit it had seen nothing of `LEARNINGS.md` and 97 of 108 lines of `CODING_STANDARDS.md`. Every other run saw both whole. `scripts/rule-read-guard.mjs` now sends both files to the Read tool, which the cap does not touch.
- **Pilot 2 was interrupted** after its first edit, when the computer ran out of memory, and was resumed. Its figure at the first edit predates that; its peak and tests come after it.

## Not shown

- What the Explore agent does without the cap, which is what Maestro now uses.
- Equal quality: two runs a side only show a large effect.
- The effect on tickets that already name their code.

Measure again after about five build sessions with the new rule.

## Looked at and not adopted

| Candidate | Why not |
| --- | --- |
| [context-mode](https://github.com/mksglu/context-mode) | Blocks `cat` of a large file but lets `sed` line ranges through. [An outside test](https://aiparabellum.com/context-mode-claude-code-tested/) saw a gain on large logs and none on small questions. First to try if Explore falls short. |
| [Serena](https://github.com/oraios/serena) | No independent measurement of window use found. |
| TypeScript language server plugin | The official plugin does not fit TypeScript 7, according to the maker of [tsgo-bridge](https://github.com/Treuwok/tsgo-bridge). |
| [rtk](https://github.com/rtk-ai/rtk) | [JetBrains](https://blog.jetbrains.com/ai/2026/07/rtk-claude-code-token-savings/) measured no cost saving. |
| [SWE-Pruner](https://arxiv.org/abs/2601.16746) | 23 to 38% fewer tokens on bug fixes, measured by its makers only. Needs a model of its own. |
| [CodeGraph](https://github.com/colbymchenry/codegraph) | Its README reports more retrieval context left in the window. |
| A rule to read by symbol | No effect in two earlier runs on the same ticket. |

[Microsoft's FastContext paper](https://arxiv.org/html/2606.14066v3) supports the Explore agent: with an explorer on the same model, the main agent used 12 to 21% fewer tokens on bug-fix benchmarks, with equal or higher scores. It counts tokens processed, not window use.
