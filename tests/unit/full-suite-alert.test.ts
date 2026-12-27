import { describe, expect, it } from "vitest";
import {
  alertBody,
  failedJobs,
  MARKER,
  ownAlert,
} from "../../scripts/full-suite-alert.mjs";

const NO_RUNNER =
  "The job was not acquired by Runner of type hosted even after multiple attempts";

const job = (
  name: string,
  conclusion: string | null,
  steps: { name: string; conclusion: string | null }[] = [],
) => ({ id: name.length, name, conclusion, steps });

const passed = { name: "Install", conclusion: "success" };
const testFailed = { name: "Test", conclusion: "failure" };
const none = () => [];

describe("failedJobs", () => {
  it("leaves out a job that passed and the job that is still reporting", () => {
    expect(
      failedJobs(
        [job("windows (web 1/3)", "success"), job("report", null)],
        none,
      ),
    ).toEqual([]);
  });

  it("says a test failed when the Test step failed", () => {
    expect(
      failedJobs([job("macos", "failure", [passed, testFailed])], none),
    ).toEqual([{ name: "macos", cause: "a test failed" }]);
  });

  it("says no runner was free when GitHub cancelled a job no runner took", () => {
    expect(failedJobs([job("macos", "cancelled")], () => [NO_RUNNER])).toEqual([
      { name: "macos", cause: "no runner was free" },
    ]);
  });

  it("names the step that failed before the tests ran", () => {
    expect(
      failedJobs(
        [
          job("macos", "failure", [
            { name: "Run ./.github/actions/setup", conclusion: "failure" },
            { name: "Test", conclusion: "skipped" },
          ]),
        ],
        none,
      ),
    ).toEqual([
      {
        name: "macos",
        cause: 'the step "Run ./.github/actions/setup" failed',
      },
    ]);
  });

  it("gives GitHub's own conclusion when neither a step nor a missing runner explains it", () => {
    expect(
      failedJobs([job("macos", "cancelled", [passed])], () => ["Cancelled"]),
    ).toEqual([{ name: "macos", cause: "GitHub reports cancelled" }]);
  });
});

describe("alertBody", () => {
  it("names the commit, the run and the cause per job", () => {
    const body = alertBody({
      failed: [
        { name: "windows (git 1/4)", cause: "a test failed" },
        { name: "macos", cause: "no runner was free" },
      ],
      sha: "084661aa11111111111111111111111111111111",
      runUrl: "https://github.com/o/r/actions/runs/7",
    });

    expect(body).toBe(
      [
        MARKER,
        "The full suite failed on `main` at 084661aa: https://github.com/o/r/actions/runs/7",
        "",
        "- `windows (git 1/4)`: a test failed",
        "- `macos`: no runner was free",
        "",
        "Close this issue once the full suite passes on `main`. A failure while it is open adds a comment here.",
        "",
      ].join("\n"),
    );
  });
});

describe("ownAlert", () => {
  const issue = (number: number, login: string, body: string | null) => ({
    number,
    user: { login },
    body,
  });
  const bot = "github-actions[bot]";

  it("finds the open alert this workflow made", () => {
    expect(
      ownAlert([
        issue(1, "fimoklei", "text"),
        issue(2, bot, `${MARKER}\ntext`),
      ]),
    ).toBe(2);
  });

  it("ignores someone else's issue that carries the marker, and a pull request", () => {
    expect(
      ownAlert([
        issue(1, "someone", MARKER),
        { ...issue(2, bot, MARKER), pull_request: {} },
        issue(3, bot, null),
      ]),
    ).toBeNull();
  });

  it("refuses an answer that is not a list of issues", () => {
    expect(() => ownAlert({ message: "Not Found" })).toThrow(
      "unexpected open issues shape",
    );
  });
});
