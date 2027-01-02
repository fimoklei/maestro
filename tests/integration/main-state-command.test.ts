import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { ghThatAnswers } from "../helpers/fake-gh";

const UNREADABLE =
  "main:state could not read GitHub, so the state of main is not known";

const mainStateWith = (env: Record<string, string>, ...options: string[]) =>
  spawnSync(process.execPath, ["scripts/main-state.mjs", ...options], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });

describe("pnpm main:state", () => {
  it("says so and exits with 2 when GitHub cannot be read", () => {
    const { status, stderr, stdout } = mainStateWith({ PATH: "", Path: "" });

    expect(stderr).toContain(UNREADABLE);
    expect(stdout).toBe("");
    expect(status).toBe(2);
  });

  it("takes --merge, and still exits with 2 when GitHub cannot be read", () => {
    const { status, stderr } = mainStateWith({ PATH: "", Path: "" }, "--merge");

    expect(stderr).toContain(UNREADABLE);
    expect(status).toBe(2);
  });

  it("refuses an option it does not know, so a typing error never answers for a release", () => {
    const { status, stderr, stdout } = mainStateWith(
      { PATH: "", Path: "" },
      "--merg",
    );

    expect(stderr).toBe("usage: pnpm main:state [--merge]\n");
    expect(stdout).toBe("");
    expect(status).toBe(2);
  });

  it.each([
    [
      "GitHub refuses the request",
      {
        stdout: '{"message":"secret-body"}',
        stderr: "gh: secret-token is not allowed (HTTP 403)\n",
        exitCode: 1,
      },
      "GitHub answered HTTP 403",
    ],
    [
      "gh fails before GitHub answers",
      { stderr: "secret-token was rejected\n", exitCode: 4 },
      "gh failed with exit code 4",
    ],
    [
      "the answer is no JSON",
      { stdout: "secret-body", exitCode: 0 },
      "GitHub's answer is not JSON",
    ],
  ])("gives the reason without gh's own output when %s", (_, gh, reason) => {
    const { status, stderr, stdout } = mainStateWith(ghThatAnswers(gh));

    expect(stderr).toBe(`${UNREADABLE}: ${reason}\n`);
    expect(stdout).toBe("");
    expect(status).toBe(2);
  });
});
