import { describe, expect, it } from "vitest";
import { mainState, textAndExitCode } from "../../scripts/main-state.mjs";
import {
  copiedFromAttempt,
  failedInstall,
  failedTest,
  githubMain,
  MACOS_SUITE,
  macosRun,
  noMachine,
  passed,
  run,
  SHARED_SUITE,
  WINDOWS_SUITE,
  waiting,
  windowsRun,
} from "../helpers/github-main";

const LINT_TEST =
  "[integration] lint-steps.test.ts > the lint run > ends with exit code 1 and names the failing step";

describe("mainState", () => {
  it("says a system works when every part passed", async () => {
    const works = {
      state: "works",
      judged: "c1",
      failing: [],
      namesLeftOut: false,
      suspects: [],
      untested: [],
      underway: false,
      restart: null,
    };

    expect(
      await mainState(
        githubMain({
          runs: [
            run(1, "c1", {
              "windows (web 1/3)": passed,
              "windows (git 1/4)": passed,
              macos: passed,
            }),
          ],
          commits: ["c1"],
        }),
      ),
    ).toEqual({ windows: works, macos: works });
  });

  it("says a system is broken when a test failed, and names each test once", async () => {
    const { windows, macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", {
            "windows (web 1/3)": passed,
            macos: failedTest(LINT_TEST, LINT_TEST),
          }),
        ],
        commits: ["c1"],
      }),
    );

    expect(macos).toMatchObject({
      state: "broken",
      judged: "c1",
      failing: [LINT_TEST],
      restart: null,
    });
    expect(windows).toMatchObject({ state: "works", failing: [] });
  });

  it.each([
    ["no machine was free", { macos: noMachine }],
    ["the install failed", { macos: failedInstall }],
    ["a newer run superseded it before it had jobs", {}],
  ])("says a system is unknown when %s", async (_, attempt) => {
    const { macos } = await mainState(
      githubMain({ runs: [run(1, "c1", attempt)], commits: ["c1"] }),
    );

    expect(macos).toEqual({
      state: "unknown",
      judged: null,
      failing: [],
      namesLeftOut: false,
      suspects: [],
      untested: [],
      underway: false,
      restart: 1,
    });
  });

  it("says a system is broken when one part failed a test and another had no machine", async () => {
    const { windows } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", {
            "windows (web 1/3)": noMachine,
            "windows (git 1/4)": failedTest("a git test"),
            macos: passed,
          }),
        ],
        commits: ["c1"],
      }),
    );

    expect(windows).toMatchObject({
      state: "broken",
      failing: ["a git test"],
      restart: null,
    });
  });

  it("keeps a system broken when a later run is unknown", async () => {
    const { macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", { macos: passed }),
          run(2, "c2", { macos: failedTest(LINT_TEST) }),
          run(3, "c3", { macos: noMachine }),
          run(4, "c4", { macos: noMachine }),
        ],
        commits: ["c1", "c2", "c3", "c4"],
      }),
    );

    expect(macos).toMatchObject({
      state: "broken",
      judged: "c2",
      failing: [LINT_TEST],
      restart: 4,
    });
  });

  it("keeps a system broken when its failed run was started again and got no machine", async () => {
    const { macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", { macos: failedTest(LINT_TEST) }, { macos: noMachine }),
        ],
        commits: ["c1"],
      }),
    );

    expect(macos).toMatchObject({ state: "broken", failing: [LINT_TEST] });
  });

  it("says a broken system works again once a later run passed", async () => {
    const { macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", { macos: failedTest(LINT_TEST) }),
          run(2, "c2", { macos: passed }),
        ],
        commits: ["c1", "c2"],
      }),
    );

    expect(macos).toMatchObject({ state: "works", judged: "c2", failing: [] });
  });

  it("says a system that worked is unknown after an unknown run, and names the last commit tested", async () => {
    const { macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", { macos: passed }),
          run(2, "c2", { macos: noMachine }),
        ],
        commits: ["c1", "c2"],
      }),
    );

    expect(macos).toMatchObject({ state: "unknown", judged: "c1", restart: 2 });
  });

  it("reads past the first page of runs", async () => {
    const { macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", { macos: failedTest(LINT_TEST) }),
          ...Array.from({ length: 120 }, (_, index) =>
            run(index + 2, "c2", { macos: noMachine }),
          ),
        ],
        commits: ["c1", "c2"],
      }),
    );

    expect(macos).toMatchObject({ state: "broken", judged: "c1" });
  });

  describe("when GitHub does not serve every run", () => {
    const servingOnly = (
      pages: number,
      main: Parameters<typeof githubMain>[0],
    ) => {
      const github = githubMain(main);
      return async (asked: string) => {
        const { pathname, searchParams } = new URL(
          asked,
          "https://github.test/",
        );
        return pathname.endsWith("/runs") &&
          Number(searchParams.get("page")) > pages
          ? { total_count: 0, workflow_runs: [] }
          : github(asked);
      };
    };
    const unknownRuns = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        run(index + 2, "c2", { "windows (web 1/3)": passed, macos: noMachine }),
      );

    it("answers when the runs it did serve hold the answer", async () => {
      const { macos } = await mainState(
        servingOnly(1, {
          runs: [
            run(1, "c1", { macos: failedTest("an old test") }),
            ...unknownRuns(120),
            run(122, "c3", { macos: passed }),
            run(123, "c4", { macos: failedTest(LINT_TEST) }),
          ],
          commits: ["c1", "c2", "c3", "c4"],
          pulls: [{ number: 14, commit: "c4" }],
        }),
      );

      expect(macos).toMatchObject({
        state: "broken",
        judged: "c4",
        suspects: [14],
      });
    });

    it.each([
      ["a page is missing", 1, 120],
      ["the runs go past the 1000 it serves", 10, 1100],
    ])("gives no state when %s before a result", async (_, pages, count) => {
      await expect(
        mainState(
          servingOnly(pages, {
            runs: [run(1, "c1", { macos: passed }), ...unknownRuns(count)],
            commits: ["c1", "c2"],
          }),
        ),
      ).rejects.toThrow("incomplete workflow runs list");
    });

    it("gives no state when a system is broken and the last run that worked is out of reach", async () => {
      await expect(
        mainState(
          servingOnly(1, {
            runs: [
              run(1, "c1", { macos: passed }),
              ...unknownRuns(120),
              run(122, "c3", { macos: failedTest(LINT_TEST) }),
            ],
            commits: ["c1", "c2", "c3"],
          }),
        ),
      ).rejects.toThrow("incomplete workflow runs list");
    });
  });

  it("answers from the last finished run while a newer one is in progress, and starts nothing again", async () => {
    const { macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", { macos: passed }),
          run(2, "c2", { macos: waiting }),
        ],
        commits: ["c1", "c2"],
      }),
    );

    expect(macos).toMatchObject({
      state: "works",
      judged: "c1",
      restart: null,
    });
  });

  it("answers for a system whose parts are done while the other waits for a machine", async () => {
    const { windows, macos } = await mainState(
      githubMain({
        runs: [run(1, "c1", { "windows (web 1/3)": passed, macos: waiting })],
        commits: ["c1"],
      }),
    );

    expect(windows).toMatchObject({ state: "works", judged: "c1" });
    expect(macos).toMatchObject({ state: "unknown", judged: null });
  });

  it("starts no run again in which the other system failed a test", async () => {
    const { macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", {
            "windows (web 1/3)": failedTest("a web test"),
            macos: noMachine,
          }),
        ],
        commits: ["c1"],
      }),
    );

    expect(macos).toMatchObject({ state: "unknown", restart: null });
  });

  it("starts nothing again while an older run is still in progress", async () => {
    const { macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", { macos: waiting }),
          run(2, "c2", { macos: noMachine }),
        ],
        commits: ["c1", "c2"],
      }),
    );

    expect(macos).toMatchObject({ state: "unknown", restart: null });
  });

  it("says both systems are unknown when nothing ran yet", async () => {
    const unknown = {
      state: "unknown",
      judged: null,
      failing: [],
      namesLeftOut: false,
      suspects: [],
      untested: [],
      underway: false,
      restart: null,
    };

    expect(await mainState(githubMain({ runs: [] }))).toEqual({
      windows: unknown,
      macos: unknown,
    });
  });

  it("names the pull requests merged after the commit each system was judged on", async () => {
    const commits = [
      "c1",
      "c2",
      ...Array.from({ length: 130 }, (_, index) => `branch-${index}`),
      "c3",
      "c4",
    ];
    const { windows, macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", { "windows (web 1/3)": passed, macos: passed }),
          run(2, "c2", { "windows (web 1/3)": passed, macos: noMachine }),
        ],
        commits,
        pulls: [
          { number: 11, commit: "c1" },
          { number: 12, commit: "c2" },
          { number: 13, commit: "c3" },
          { number: 14, commit: "c4" },
          { number: 15, commit: "c4", merged: false },
        ],
      }),
    );

    expect(windows).toMatchObject({ state: "works", untested: [13, 14] });
    expect(macos).toMatchObject({ state: "unknown", untested: [12, 13, 14] });
  });

  it("names every untested pull request when they fill more than one page", async () => {
    const commits = Array.from({ length: 131 }, (_, index) => `c${index}`);
    const { macos } = await mainState(
      githubMain({
        runs: [run(1, "c0", { macos: passed })],
        commits,
        pulls: commits.map((commit, index) => ({ number: index + 1, commit })),
      }),
    );

    expect(macos.untested).toEqual(
      Array.from({ length: 130 }, (_, index) => index + 2),
    );
  });

  describe("the merges that may have broken a system", () => {
    const pulls = [
      { number: 11, commit: "c1" },
      { number: 12, commit: "c2" },
      { number: 13, commit: "c3" },
      { number: 14, commit: "c4" },
    ];
    const commits = ["c1", "c2", "c3", "c4"];

    it("are the ones after the last commit that worked, the broken one included", async () => {
      const { macos } = await mainState(
        githubMain({
          runs: [
            run(1, "c1", { macos: passed }),
            run(2, "c2", { macos: noMachine }),
            run(3, "c3", { macos: failedTest(LINT_TEST) }),
          ],
          commits,
          pulls,
        }),
      );

      expect(macos).toMatchObject({ suspects: [12, 13], untested: [14] });
    });

    it("keep the first broken merge when a later one is broken too", async () => {
      const { macos } = await mainState(
        githubMain({
          runs: [
            run(1, "c1", { macos: passed }),
            run(2, "c2", { macos: failedTest(LINT_TEST) }),
            run(3, "c3", { macos: failedTest("another test") }),
          ],
          commits,
          pulls,
        }),
      );

      expect(macos.suspects).toEqual([12, 13]);
    });

    it("are not known when no commit worked yet", async () => {
      const { macos } = await mainState(
        githubMain({
          runs: [run(1, "c1", { macos: failedTest(LINT_TEST) })],
          commits,
          pulls,
        }),
      );

      expect(macos.suspects).toBeNull();
    });
  });

  it("says GitHub may have left out test names once one job has ten", async () => {
    const titles = (count: number) =>
      Array.from({ length: count }, (_, index) => `test ${index}`);
    const { windows, macos } = await mainState(
      githubMain({
        runs: [
          run(1, "c1", {
            "windows (web 1/3)": failedTest(...titles(9)),
            "windows (git 1/4)": failedTest("a git test", "another git test"),
            macos: failedTest(...titles(9), "test 8"),
          }),
        ],
        commits: ["c1"],
      }),
    );

    expect(windows).toMatchObject({ namesLeftOut: false });
    expect(windows.failing).toHaveLength(11);
    expect(macos).toMatchObject({ namesLeftOut: true });
    expect(macos.failing).toHaveLength(9);
  });

  describe("when another job of the run was started again by hand", () => {
    const failed = failedTest("a web test");

    it("names the failing tests of the attempt in which the job ran", async () => {
      const { windows } = await mainState(
        githubMain({
          runs: [
            run(
              1,
              "c1",
              {
                "windows (git 1/4)": passed,
                "windows (web 1/3)": failed,
                macos: noMachine,
              },
              {
                "windows (web 1/3)": copiedFromAttempt(1, failed),
                macos: noMachine,
              },
              {
                "windows (web 1/3)": copiedFromAttempt(1, failed),
                macos: passed,
              },
            ),
          ],
          commits: ["c1"],
        }),
      );

      expect(windows).toMatchObject({
        state: "broken",
        failing: ["a web test"],
      });
    });

    it("gives no names of an earlier attempt to a job that ran again and has none", async () => {
      const { windows } = await mainState(
        githubMain({
          runs: [
            run(
              1,
              "c1",
              { "windows (web 1/3)": failed },
              { "windows (web 1/3)": failedTest() },
            ),
          ],
          commits: ["c1"],
        }),
      );

      expect(windows).toMatchObject({ state: "broken", failing: [] });
    });
  });

  describe("with a workflow for each system", () => {
    it("reads the state of each system from its own workflow", async () => {
      const { windows, macos } = await mainState(
        githubMain({
          runs: [
            windowsRun(1, "c1", { "windows (web 1/3)": passed }),
            macosRun(2, "c1", { macos: failedTest(LINT_TEST) }),
          ],
          commits: ["c1"],
        }),
      );

      expect(windows).toMatchObject({ state: "works", judged: "c1" });
      expect(macos).toMatchObject({ state: "broken", failing: [LINT_TEST] });
    });

    it.each([
      ["waits for a machine", waiting],
      ["failed a test", failedTest(LINT_TEST)],
    ])(
      "starts an unknown Windows run again while the Mac %s",
      async (_, mac) => {
        const { windows } = await mainState(
          githubMain({
            runs: [
              windowsRun(1, "c1", { "windows (web 1/3)": noMachine }),
              macosRun(2, "c1", { macos: mac }),
            ],
            commits: ["c1"],
          }),
        );

        expect(windows).toMatchObject({ state: "unknown", restart: 1 });
      },
    );

    it.each([
      ["is in progress", waiting],
      ["failed a test", failedTest("a web test")],
    ])("starts an unknown Mac run again while Windows %s", async (_, part) => {
      const { macos } = await mainState(
        githubMain({
          runs: [
            macosRun(1, "c1", { macos: noMachine }),
            windowsRun(2, "c1", { "windows (web 1/3)": part }),
          ],
          commits: ["c1"],
        }),
      );

      expect(macos).toMatchObject({ state: "unknown", restart: 1 });
    });

    it("keeps a system broken by an older run of the shared workflow", async () => {
      const { windows, macos } = await mainState(
        githubMain({
          runs: [
            run(1, "c1", { "windows (web 1/3)": passed, macos: passed }),
            run(2, "c2", {
              "windows (web 1/3)": passed,
              macos: failedTest(LINT_TEST),
            }),
            windowsRun(3, "c3", { "windows (web 1/3)": passed }),
            macosRun(4, "c3", { macos: noMachine }),
          ],
          commits: ["c1", "c2", "c3"],
          pulls: [
            { number: 12, commit: "c2" },
            { number: 13, commit: "c3" },
          ],
        }),
      );

      expect(windows).toMatchObject({ state: "works", judged: "c3" });
      expect(macos).toMatchObject({
        state: "broken",
        judged: "c2",
        suspects: [12],
        untested: [13],
        restart: 4,
      });
    });

    it("answers from the new workflows when GitHub no longer has the runs of the shared one", async () => {
      const { windows, macos } = await mainState(
        githubMain({
          workflows: [WINDOWS_SUITE, MACOS_SUITE],
          runs: [
            windowsRun(1, "c1", { "windows (web 1/3)": passed }),
            macosRun(2, "c1", { macos: passed }),
          ],
          commits: ["c1"],
        }),
      );

      expect(windows.state).toBe("works");
      expect(macos.state).toBe("works");
    });

    it("gives no state when the older runs of the shared workflow cannot be read", async () => {
      const github = githubMain({
        runs: [windowsRun(1, "c1", { "windows (web 1/3)": passed })],
        commits: ["c1"],
      });

      await expect(
        mainState(async (asked) => {
          if (asked.includes(`/${SHARED_SUITE}/runs`))
            throw new Error("GitHub answered HTTP 502");
          return github(asked);
        }),
      ).rejects.toThrow("HTTP 502");
    });

    it("gives no state when a system's own workflow has no runs to read", async () => {
      const github = githubMain({
        runs: [run(1, "c1", { "windows (web 1/3)": passed, macos: passed })],
        commits: ["c1"],
      });

      await expect(
        mainState(async (asked) => {
          if (asked.includes(`/${MACOS_SUITE}/runs`))
            throw new Error("HTTP 404");
          return github(asked);
        }),
      ).rejects.toThrow("HTTP 404");
    });
  });

  it("gives no state when GitHub cannot be reached", async () => {
    await expect(
      mainState(async () => {
        throw new Error("offline");
      }),
    ).rejects.toThrow("offline");
  });

  it.each([
    ["the runs", /\/runs\?/],
    ["the jobs", /\/jobs\?/],
    ["the failing tests", /\/annotations\?/],
    ["the commits", /\/compare\//],
    ["the pull requests", /\/pulls\?/],
  ])("gives no state when %s come in an unexpected shape", async (_, path) => {
    const github = githubMain({
      runs: [run(1, "c1", { macos: failedTest(LINT_TEST) })],
      commits: ["c1", "c2"],
      pulls: [{ number: 12, commit: "c2" }],
    });

    await expect(
      mainState(async (asked) =>
        path.test(asked) ? { message: "Not Found" } : github(asked),
      ),
    ).rejects.toThrow(/^unexpected .+ shape$/);
  });

  it("gives no state when GitHub leaves jobs out of its list", async () => {
    const github = githubMain({
      runs: [run(1, "c1", { macos: passed })],
      commits: ["c1"],
    });

    await expect(
      mainState(async (asked) =>
        asked.includes("/jobs?") ? { total_count: 9, jobs: [] } : github(asked),
      ),
    ).rejects.toThrow("incomplete jobs list");
  });
});

describe("textAndExitCode", () => {
  const works = {
    state: "works" as const,
    judged: "bb66f0ad8de246b03509bd4c1ee1b74a6e39ed13",
    failing: [],
    namesLeftOut: false,
    suspects: [],
    untested: [],
    underway: false,
    restart: null,
  };

  it("allows a release when both systems work and every merge is tested", () => {
    expect(textAndExitCode({ windows: works, macos: works })).toEqual({
      text: [
        "windows: works at bb66f0ad",
        "  Every merged pull request is tested.",
        "macos: works at bb66f0ad",
        "  Every merged pull request is tested.",
        "Merge: no system is broken.",
        "Release: ready.",
      ].join("\n"),
      exitCode: 0,
    });
  });

  it("names the failing tests and the untested merges, and allows no release", () => {
    expect(
      textAndExitCode({
        windows: { ...works, untested: [2383, 2384] },
        macos: {
          ...works,
          state: "broken",
          failing: [LINT_TEST],
        },
      }),
    ).toEqual({
      text: [
        "windows: works at bb66f0ad",
        "  Merged but not tested yet: #2383, #2384",
        "macos: broken at bb66f0ad",
        "  Failing tests:",
        `  - ${LINT_TEST}`,
        "  Every merged pull request is tested.",
        "Merge: macos is broken, so the operator decides.",
        "Release: not ready, so this command exits with 1.",
      ].join("\n"),
      exitCode: 1,
    });
  });

  it("names each broken system beside the merge", () => {
    const broken = { ...works, state: "broken" as const };

    expect(textAndExitCode({ windows: broken, macos: broken }).text).toContain(
      "\nMerge: windows and macos are broken, so the operator decides.\n",
    );
  });

  it("allows no release while Windows does not work or has a merge untested", () => {
    for (const windows of [
      { ...works, untested: [2384] },
      { ...works, state: "unknown" as const },
      { ...works, state: "broken" as const, failing: [LINT_TEST] },
    ])
      expect(textAndExitCode({ windows, macos: works }).exitCode).toBe(1);
  });

  it.each([
    ["is unknown", { ...works, state: "unknown" as const, untested: [2384] }],
    [
      "has no result yet",
      { ...works, state: "unknown" as const, judged: null },
    ],
    ["works with a merge untested", { ...works, untested: [2384] }],
  ])("allows a release while the Mac %s, and says so", (_, macos) => {
    const { text, exitCode } = textAndExitCode({ windows: works, macos });

    expect(exitCode).toBe(0);
    expect(text).toMatch(
      /\nA release does not wait for macOS, which is not fully tested\.$/,
    );
  });

  it("allows no release while the Mac is broken, also by an older run", () => {
    const macos = { ...works, state: "broken" as const, untested: [2384] };
    const { text, exitCode } = textAndExitCode({ windows: works, macos });

    expect(exitCode).toBe(1);
    expect(text).not.toContain("A release does not wait");
  });

  it("names the last tested commit of an unknown system, or says there is none", () => {
    const { text, exitCode } = textAndExitCode({
      windows: { ...works, state: "unknown" },
      macos: { ...works, state: "unknown", judged: null },
    });

    expect(text).toBe(
      [
        "windows: unknown, last tested at bb66f0ad",
        "  Every merged pull request is tested.",
        "macos: unknown, no commit tested yet",
        "Merge: no system is broken.",
        "Release: not ready, so this command exits with 1.",
      ].join("\n"),
    );
    expect(exitCode).toBe(1);
  });

  describe("when asked about a merge", () => {
    it("passes while no system is broken, and leaves the release out", () => {
      expect(
        textAndExitCode(
          {
            windows: { ...works, untested: [2384] },
            macos: { ...works, state: "unknown", judged: null },
          },
          { forMerge: true },
        ),
      ).toEqual({
        text: [
          "windows: works at bb66f0ad",
          "  Merged but not tested yet: #2384",
          "macos: unknown, no commit tested yet",
          "Merge: no system is broken.",
        ].join("\n"),
        exitCode: 0,
      });
    });

    it.each(["windows", "macos"])("fails while %s is broken", (system) => {
      const { text, exitCode } = textAndExitCode(
        {
          windows: works,
          macos: works,
          [system]: { ...works, state: "broken" as const },
        },
        { forMerge: true },
      );

      expect(exitCode).toBe(1);
      expect(text.split("\n").at(-1)).toBe(
        `Merge: ${system} is broken, so the operator decides.`,
      );
    });
  });

  it("says more tests may fail when GitHub may have left out names", () => {
    const failing = (count: number) => ({
      ...works,
      state: "broken" as const,
      failing: Array.from({ length: count }, (_, index) => `test ${index}`),
    });
    const { text } = textAndExitCode({
      windows: failing(11),
      macos: { ...failing(10), namesLeftOut: true },
    });

    expect(text.match(/There may be more/g)).toHaveLength(1);
    expect(text).toMatch(
      /- test 9\n {2}There may be more: GitHub names at most 10 per job\.\n/,
    );
  });

  it("says so when GitHub names no failing test", () => {
    const { text } = textAndExitCode({
      windows: { ...works, state: "broken" },
      macos: works,
    });

    expect(text).toContain(
      "windows: broken at bb66f0ad\n  GitHub does not name the failing tests.\n",
    );
  });
});
