import { describe, expect, it } from "vitest";
import type { MainState } from "../../scripts/main-state.mjs";
import { issueStep } from "../../scripts/main-watch.mjs";

const TESTED = "bb66f0ad8de246b03509bd4c1ee1b74a6e39ed13";
const LATER = "3bdd24052f3a0f5e1c5f6f7a8b9c0d1e2f3a4b5c";

type System = MainState["macos"];

const works: System = {
  state: "works",
  judged: TESTED,
  failing: [],
  namesLeftOut: false,
  suspects: [],
  untested: [],
  underway: false,
  restart: null,
};
const unknown: System = { ...works, state: "unknown", restart: 7 };
const broken = (...failing: string[]): System => ({
  ...works,
  state: "broken",
  failing,
  suspects: [12, 13],
});
const state = (systems: Partial<MainState>): MainState => ({
  windows: works,
  macos: works,
  ...systems,
});

const openWith = (reported: MainState) => {
  const step = issueStep(reported, null);
  if (step.step !== "open") throw new Error(`no issue opened: ${step.step}`);
  return { number: 5, open: true, body: step.body, closingPulls: [] };
};
const updated = (
  issue: ReturnType<typeof openWith>,
  next: MainState,
): { body: string; comment: string | null } => {
  const step = issueStep(next, issue);
  if (step.step !== "update") throw new Error(`no update: ${step.step}`);
  return step;
};

describe("without an open issue", () => {
  it("opens one that names the failing tests and the merges since the last commit that worked", () => {
    expect(issueStep(state({ macos: broken("a > b", "c") }), null)).toEqual({
      step: "open",
      body: [
        "<!-- maestro:full-suite-alert -->",
        "`main` is broken on macOS.",
        "",
        "## macOS",
        "",
        `Broken at ${TESTED}. Failing tests:`,
        "",
        "- `a > b`",
        "- `c`",
        "",
        "Merged after the last commit that worked, up to this one: #12, #13.",
        "",
        "---",
        "",
        "Close this issue with the pull request that fixes the tests. A green run does not close it. A comment follows only when something new fails. Write notes in a comment, because this text is replaced.",
      ].join("\n"),
    });
  });

  it("names both systems in one issue", () => {
    const { body } = openWith(
      state({ windows: broken("a"), macos: broken("b") }),
    );

    expect(body).toContain("`main` is broken on Windows and macOS.\n");
    expect(body).toMatch(
      /## Windows\n[\s\S]+- `a`\n[\s\S]+## macOS\n[\s\S]+- `b`\n/,
    );
  });

  it.each([
    ["both systems work", state({})],
    ["a system is unknown", state({ windows: unknown, macos: unknown })],
  ])("opens none when %s", (_, main) => {
    expect(issueStep(main, null)).toEqual({ step: "nothing" });
  });

  it("leaves an unknown system out of the issue about a broken one", () => {
    const { body } = openWith(state({ windows: unknown, macos: broken("a") }));

    expect(body).not.toContain("Windows");
  });

  it("says GitHub names no failing test when a broken system has no names", () => {
    expect(openWith(state({ macos: broken() })).body).toContain(
      "Failing tests:\n\n- a failed test that GitHub does not name\n",
    );
  });

  it("says there may be more only when GitHub may have left out names", () => {
    const more = "There may be more: GitHub names at most 10 per job.";

    expect(
      openWith(state({ macos: { ...broken("a"), namesLeftOut: true } })).body,
    ).toContain(`- \`a\`\n\n${more}\n`);
    expect(openWith(state({ macos: broken("a") })).body).not.toContain(more);
  });

  it("says so when no commit worked yet, and when no pull request was merged in between", () => {
    const body = (suspects: number[] | null) =>
      openWith(state({ macos: { ...broken("a"), suspects } })).body;

    expect(body(null)).toContain(
      "No commit has worked here yet, so the merge that broke it is not known.\n",
    );
    expect(body([])).toContain(
      "No pull request was merged after the last commit that worked.\n",
    );
  });

  it("keeps a test name from mentioning a person or breaking the list", () => {
    const { body } = openWith(
      state({ macos: broken("uses `apm`\n## @someone", "`") }),
    );

    expect(body).toContain("- `` uses `apm` ## @someone ``\n- `` ` ``\n");
  });
});

describe("with an open issue", () => {
  it("does nothing when nothing changed, also after GitHub returned the text with Windows line ends", () => {
    const main = state({ macos: broken("a") });
    const issue = openWith(main);

    expect(issueStep(main, issue)).toEqual({ step: "nothing" });
    expect(
      issueStep(main, { ...issue, body: issue.body.replaceAll("\n", "\r\n") }),
    ).toEqual({ step: "nothing" });
  });

  it("updates the text without a comment when the same test fails on a later commit", () => {
    const issue = openWith(state({ macos: broken("a") }));
    const { body, comment } = updated(
      issue,
      state({ macos: { ...broken("a"), judged: LATER, suspects: [12, 14] } }),
    );

    expect(body).toContain(`Broken at ${LATER}.`);
    expect(body).toContain("#12, #14.");
    expect(comment).toBeNull();
  });

  it("adds a comment that names only the test the issue does not name yet", () => {
    const issue = openWith(state({ macos: broken("a") }));
    const { body, comment } = updated(
      issue,
      state({ macos: { ...broken("a", "b"), judged: LATER } }),
    );

    expect(body).toContain("- `a`\n- `b`\n");
    expect(comment).toBe(`New failure on macOS at ${LATER}:\n\n- \`b\``);
  });

  it("adds no comment when a test it names for one system fails on the other too", () => {
    const issue = openWith(state({ macos: broken("a") }));

    expect(
      updated(issue, state({ windows: broken("a"), macos: broken("a") })),
    ).toMatchObject({ comment: null });
  });

  it("stays open and keeps the names when a run turns green", () => {
    const issue = openWith(state({ macos: broken("a") }));
    const { body, comment } = updated(
      issue,
      state({ macos: { ...works, judged: LATER } }),
    );

    expect(body).toContain(
      "`main` is not broken now. The tests below failed before and no fix closed this issue, so they may be unstable.\n",
    );
    expect(body).toContain(
      `Works at ${LATER}.\n\nFailed before, not named in the last result:\n\n- \`a\`\n`,
    );
    expect(comment).toBeNull();
  });

  it("adds no comment when a test it named before fails again", () => {
    const issue = openWith(state({ macos: broken("a") }));
    const green = updated(issue, state({}));
    const again = updated(
      { ...issue, body: green.body },
      state({ macos: { ...broken("a"), judged: LATER } }),
    );

    expect(again.comment).toBeNull();
    expect(again.body).not.toContain("Failed before");
  });

  it("says what is known of a system that is unknown after it worked again", () => {
    const issue = openWith(state({ macos: broken("a") }));

    expect(updated(issue, state({ macos: unknown })).body).toContain(
      `Unknown, last tested at ${TESTED}.\n`,
    );
    expect(
      updated(issue, state({ macos: { ...unknown, judged: null } })).body,
    ).toContain("Unknown, no commit tested yet.\n");
  });

  describe("and a failure GitHub does not name", () => {
    it("adds no comment while that failure stays, on a later commit too", () => {
      const issue = openWith(state({ macos: broken() }));

      expect(
        updated(issue, state({ macos: { ...broken(), judged: LATER } }))
          .comment,
      ).toBeNull();
    });

    it("adds no comment when the issue already names a test of that system", () => {
      const issue = openWith(state({ macos: broken("a") }));

      expect(updated(issue, state({ macos: broken() })).comment).toBeNull();
    });

    it("adds a comment when that system had no failure in the issue", () => {
      const issue = openWith(state({ macos: broken("a") }));

      expect(
        updated(issue, state({ windows: broken(), macos: broken("a") }))
          .comment,
      ).toBe(
        `New failure on Windows at ${TESTED}:\n\n- a failed test that GitHub does not name`,
      );
    });

    it("adds a comment once GitHub names the test, and drops the line without a name", () => {
      const issue = openWith(state({ macos: broken() }));
      const { body, comment } = updated(issue, state({ macos: broken("a") }));

      expect(comment).toContain("- `a`");
      expect(body).not.toContain("does not name\n");
    });
  });

  it("takes over an issue of the old alert, which names no test", () => {
    const old = {
      number: 5,
      open: true,
      closingPulls: [],
      body: "<!-- maestro:full-suite-alert -->\nThe full suite failed on `main` at 87605733: https://github.com/o/r/actions/runs/7\n\n- `macos`: no runner was free\n",
    };

    expect(issueStep(state({}), old)).toEqual({ step: "nothing" });
    expect(updated(old, state({ macos: broken("a") }))).toMatchObject({
      body: openWith(state({ macos: broken("a") })).body,
      comment: expect.stringContaining("- `a`"),
    });
  });
});

describe("after a pull request closed the issue", () => {
  const closedBy = (pull: number) => ({
    ...openWith(state({ macos: broken("a") })),
    open: false,
    closingPulls: [pull],
  });

  it("opens no second one while that fix is not tested yet", () => {
    expect(
      issueStep(
        state({ macos: { ...broken("a"), untested: [14, 15] } }),
        closedBy(15),
      ),
    ).toEqual({ step: "nothing" });
  });

  it("opens one when the fix is tested and the system is still broken", () => {
    expect(
      issueStep(
        state({ macos: { ...broken("a"), judged: LATER, untested: [16] } }),
        closedBy(15),
      ).step,
    ).toBe("open");
  });

  it("opens one when a test fails that the closed issue does not name", () => {
    expect(
      issueStep(
        state({ macos: { ...broken("b"), untested: [15] } }),
        closedBy(15),
      ).step,
    ).toBe("open");
  });

  it("opens one when someone closed it by hand and the system is still broken", () => {
    expect(
      issueStep(state({ macos: { ...broken("a"), untested: [15] } }), {
        ...closedBy(15),
        closingPulls: [],
      }).step,
    ).toBe("open");
  });
});
