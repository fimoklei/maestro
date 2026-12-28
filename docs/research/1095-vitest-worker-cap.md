# 1095 — Does a vitest worker cap speed up the suite?

Measured 2026-09-23 on macOS 26.6.2 (8 cores: 4 performance, 4 efficiency),
vitest 4.1.11, Node 24.18.0, after #1093's git-lane fix.

## Finding

No. Every cap below the default made a lone suite slower, and no cap made two
concurrent suites meaningfully faster. `vitest.config.ts` keeps the default
on mains power.

Update 2026-10-22 (#1610, vitest 5.0.3): on battery power a run is capped at
4 workers, to save the battery. On battery the cap cost no time: core, web
and integration lanes took 53 s capped, 58–59 s uncapped.

Update 2026-12-26 (vitest 5.1.2, Windows 11, 16 threads, 16 GB): on Windows a
run gets the threads divided by the test slots, here 8, to save memory.
`--project core --project web --shard 1/3`, one run each on a busy machine:
8 workers took 93 s and peaked at 2.2 GB, 15 took 73 s and 4.0 GB.

Update 2026-12-27 (vitest 5.1.2, same computer): one run at a time, still
capped at 8 workers. Two full suites started together from two worktrees on
35ed837b, three times per variant in the order A B B A A B, one sample per
second (`Win32_Process`, private bytes of both process trees). A is two slots, B
is one. Times count from the shared start.

| Run | Peak memory | Mean end | Last end | Wait of the second run | Failed runs |
|---|---|---|---|---|---|
| 1 A | 4.80 GB | 962 s | 963 s | 1 s | 1 of 2 |
| 2 B | 2.70 GB | 854 s | 1128 s | 578 s | 0 of 2 |
| 3 B | 2.79 GB | 627 s | 837 s | 415 s | 0 of 2 |
| 4 A | 5.14 GB | 856 s | 856 s | 0 s | 2 of 2 |
| 5 A | 5.09 GB | 792 s | 792 s | 0 s | 0 of 2 |
| 6 B | 2.84 GB | 658 s | 877 s | 438 s | 0 of 2 |
| Median A | 5.09 GB | 856 s | 856 s | | |
| Median B | 2.79 GB | 658 s | 877 s | | |

Another vitest process ran for part of runs 1 to 4 (549, 416, 3 and 711
samples), so their times are less certain than those of runs 5 and 6. A process
tree at times shows 9 to 11 fork processes: some tests start a small vitest of
their own. Counted per vitest process in the integration lane (46 samples), the
run itself never had more than 8.

The committed queue, three more pairs: the two suites never had workers in the
same sample, all six passed, the peak was 2.80 to 3.04 GB, and one named test
file finished in 2 s beside a full run each time. The second run waited 455, 515
and 554 s; a game took 12.8 GB during the third pair.

A Mac keeps two slots, the operator's choice: these pairs ran on Windows only.

The queue lets a run start anyway after 30 minutes. No second run reached the
earlier limit of 10 minutes, but a third would have: both runs before it took
837 to 1128 s together.

Update 2026-12-28 (vitest 5.1.2, GitHub's 4-core machines): CI gives each core a
worker, 4 instead of vitest's default of 3. Mean over runs in rotating order on
the same machines, [run 52333221821](https://github.com/fimoklei/maestro/actions/runs/52333221821):

| Tests | 3 workers | 4 workers | 6 workers |
|---|---|---|---|
| Windows, git shard 3/4, 3 machines | 81 s | 68 s | 70 s |
| Windows, core + integration, 4 machines | 69 s | 64 s | 65 s, one test failed on 2 machines |
| Linux, git, 2 machines | 61 s | 55 s | 48 s |
| Linux, web shard 1/3, 2 machines | 63 s | 60 s | 60 s |
| Linux, core + integration, 2 machines | 37 s | 34 s | 33 s |

The premise was that the four lanes each start a worker pool and together
oversubscribe the CPU. They do not: vitest 4.1 runs all projects in one pool
of `availableParallelism() - 1` workers (7 here), unless a project sets its
own `maxWorkers` (`resolveMaxWorkers` in `vitest/dist/chunks/cli-api.*.js`).
A root `maxWorkers` would apply to every lane.

`pnpm smoke` is no load: its Vite and Hono servers sit idle. The slow runs the
issue cites came from sibling worktrees running suites at the same time.

## Numbers

Full suite wall time, 3718 tests, all green in every run. One run per cell;
the machine also served other sessions, so treat differences under ~10% as
noise. A `—` cell was not run: the trend was already clear.

| Condition | default (7) | 6 | 4 | 3 | 2 |
|---|---|---|---|---|---|
| Idle | 117 s | 142 s | 201 s | 190 s | 387 s |
| `pnpm smoke` running | 73 s | 103 s | 110 s | 119 s | — |
| Two suites at once, each | 182 s | — | 175 s | 217 s | — |

The slowest single test stayed at or under 4.9 s in every run, including two
concurrent suites at the default. That is close enough to vitest's 5 s default
that the lanes' raised `testTimeout` stays.

## Commands

```sh
# one cell: <label> is the condition, <w> the cap or "default"
./node_modules/.bin/vitest run --maxWorkers=<w> \
  --reporter=json --outputFile=<label>-<w>.json   # wall time: shell clock around it
# under smoke: `pnpm smoke` in another shell first
# two at once: start the same command twice in parallel, then `wait`
node -e 'const r=require(process.argv[1]);let m=0;for(const f of r.testResults)
  for(const t of f.assertionResults)m=Math.max(m,t.duration);console.log(m/1000)' <out>.json
```
