import { describe, expect, it } from "vitest";
import { watch } from "../../scripts/main-watch.mjs";
import {
  failedTest,
  githubMain,
  macosRun,
  noMachine,
  passed,
  run,
  waiting,
  windowsRun,
} from "../helpers/github-main";

const MARKER = "<!-- maestro:full-suite-alert -->";
const BOT = "github-actions[bot]";

type Issue = {
  number: number;
  state: "open" | "closed";
  closed_at: string | null;
  user: { login: string } | null;
  body: string | null;
  pull_request?: object;
  title?: string;
  labels?: string[];
  assignees?: string[];
  comments: string[];
  closedBy: number[];
};

const issue = (number: number, fields: Partial<Issue> = {}): Issue => ({
  number,
  state: "open",
  closed_at: null,
  user: { login: BOT },
  body: MARKER,
  comments: [],
  closedBy: [],
  ...fields,
});

function repository(
  main: Parameters<typeof githubMain>[0],
  issues: Issue[] = [],
) {
  const read = githubMain(main);
  const restarted: number[] = [];
  const written: string[] = [];
  const issueOf = (number: string | undefined) => {
    const found = issues.find((each) => each.number === Number(number));
    if (!found) throw new Error(`no issue ${number}`);
    return found;
  };
  return {
    issues,
    restarted,
    written,
    github: {
      read: async (path: string) => {
        const url = new URL(path, "https://api.github.com/");
        if (!url.pathname.endsWith("/issues")) return read(path);
        const size = Number(url.searchParams.get("per_page") ?? 30);
        const start = (Number(url.searchParams.get("page") ?? 1) - 1) * size;
        const state = url.searchParams.get("state") ?? "open";
        return issues
          .filter((each) => state === "all" || each.state === state)
          .slice(start, start + size);
      },
      closingPulls: async (number: number) => issueOf(String(number)).closedBy,
      write: async (method: string, path: string, body: object) => {
        written.push(`${method} ${path}`);
        const rerun = path.match(/runs\/(\d+)\/rerun-failed-jobs$/);
        const comment = path.match(/issues\/(\d+)\/comments$/);
        const edit = path.match(/issues\/(\d+)$/);
        if (rerun) restarted.push(Number(rerun[1]));
        else if (comment)
          issueOf(comment[1]).comments.push((body as { body: string }).body);
        else if (edit) Object.assign(issueOf(edit[1]), body);
        else if (path.endsWith("/issues"))
          issues.push(issue(900 + issues.length, body));
        else throw new Error(`no write for ${path}`);
      },
    },
  };
}

const options = { operator: "fimoklei", startAgain: true };
const brokenMac = {
  runs: [
    run(1, "c1", { macos: passed }),
    run(2, "c2", { macos: failedTest("a test") }),
  ],
  commits: ["c1", "c2"],
  pulls: [{ number: 12, commit: "c2" }],
};

describe("watch", () => {
  it("opens one issue for the operator when main breaks, and no second one on the next pass", async () => {
    const { github, issues } = repository(brokenMac);

    await watch(github, options);
    await watch(github, options);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      title: "Tests fail on main",
      body: expect.stringMatching(/- `a test`\n[\s\S]+: #12\./),
      labels: ["bug", "needs-triage"],
      assignees: ["fimoklei"],
      comments: [],
    });
  });

  it("updates its open issue and adds the comment for a new failure", async () => {
    const { github, issues } = repository(brokenMac, [issue(5)]);

    await watch(github, options);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      number: 5,
      state: "open",
      title: "Tests fail on main",
      body: expect.stringContaining("- `a test`\n"),
      comments: [expect.stringContaining("- `a test`")],
    });
  });

  it("leaves someone else's issue with the marker and a pull request alone", async () => {
    const { github, issues } = repository(brokenMac, [
      issue(5, { user: { login: "someone" } }),
      issue(6, { pull_request: {} }),
      issue(7, { body: null }),
      issue(8, { user: null }),
    ]);

    await watch(github, options);

    expect(issues.map(({ comments }) => comments.length)).toEqual([
      0, 0, 0, 0, 0,
    ]);
    expect(issues.at(-1)?.title).toBe("Tests fail on main");
  });

  it("finds its open issue past the first page and before a closed one", async () => {
    const { github, issues } = repository(brokenMac, [
      issue(200, { state: "closed", closed_at: "2026-12-27T10:00:00Z" }),
      ...Array.from({ length: 120 }, (_, index) =>
        issue(index + 10, { pull_request: {} }),
      ),
      issue(5),
    ]);

    await watch(github, options);

    expect(issues).toHaveLength(122);
    expect(issues.at(-1)?.comments).toHaveLength(1);
  });

  it("opens no new issue while the pull request that closed the last one is untested", async () => {
    const fixed = {
      ...brokenMac,
      commits: ["c1", "c2", "c3"],
      pulls: [...brokenMac.pulls, { number: 13, commit: "c3" }],
    };
    const { github, issues } = repository(fixed);
    await watch(github, options);
    const [reported] = issues;
    if (!reported) throw new Error("no issue");
    Object.assign(reported, {
      state: "closed",
      closed_at: "2026-12-27T12:00:00Z",
      closedBy: [13],
    });
    issues.unshift(
      issue(1, { state: "closed", closed_at: "2026-12-20T12:00:00Z" }),
    );

    await watch(github, options);

    expect(issues).toHaveLength(2);
  });

  it("starts the newest unknown run again once, and opens no issue for it", async () => {
    const { github, issues, restarted } = repository({
      runs: [
        run(1, "c1", { "windows (web 1/3)": noMachine, macos: noMachine }),
        run(2, "c2", { "windows (web 1/3)": noMachine, macos: noMachine }),
      ],
      commits: ["c1", "c2"],
    });

    await watch(github, options);

    expect(restarted).toEqual([2]);
    expect(issues).toEqual([]);
  });

  it.each([
    ["a test failed", { macos: failedTest("a test") }],
    ["a run is in progress", { macos: waiting }],
    ["everything passed", { "windows (web 1/3)": passed, macos: passed }],
  ])("starts nothing again when %s", async (_, attempt) => {
    const { github, restarted } = repository({
      runs: [run(1, "c1", attempt)],
      commits: ["c1"],
    });

    await watch(github, options);

    expect(restarted).toEqual([]);
  });

  it("starts the unknown run of the other system again when GitHub refuses the first, and still fails", async () => {
    const { github, restarted } = repository({
      runs: [
        windowsRun(1, "c1", { "windows (web 1/3)": noMachine }),
        macosRun(2, "c1", { macos: noMachine }),
      ],
      commits: ["c1"],
    });

    await expect(
      watch(
        {
          ...github,
          write: async (method, path, body) => {
            if (path.includes("/runs/1/")) throw new Error("HTTP 403");
            await github.write(method, path, body);
          },
        },
        options,
      ),
    ).rejects.toThrow("GitHub refused to start run 1 again");
    expect(restarted).toEqual([2]);
  });

  it("starts nothing again when it was not asked to", async () => {
    const { github, restarted } = repository({
      runs: [run(1, "c1", { macos: noMachine })],
      commits: ["c1"],
    });

    await watch(github, { ...options, startAgain: false });

    expect(restarted).toEqual([]);
  });

  it.each([
    ["the runs", "/runs?"],
    ["the issues", "/issues?"],
  ])("writes nothing when %s cannot be read", async (_, path) => {
    const { github, written } = repository(brokenMac);

    await expect(
      watch(
        {
          ...github,
          read: async (asked) =>
            asked.includes(path)
              ? { message: "Not Found" }
              : github.read(asked),
        },
        options,
      ),
    ).rejects.toThrow(/^unexpected .+ shape$/);
    expect(written).toEqual([]);
  });
});
