import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { ghThatAnswers } from "../helpers/fake-gh";

const watchWithoutGitHub = (env: Record<string, string>) =>
  spawnSync(process.execPath, ["scripts/main-watch.mjs"], {
    encoding: "utf8",
    env: { ...process.env, PATH: "", Path: "", ...env },
  });

describe("the main watch command", () => {
  it("fails when GitHub cannot be read", () => {
    const { status, stdout } = watchWithoutGitHub({
      OPERATOR: "fimoklei",
      SCHEDULED: "true",
    });

    expect(status).toBe(1);
    expect(stdout).toBe("");
  });

  it("gives the reason without gh's own output when GitHub refuses", () => {
    const { status, stderr, stdout } = watchWithoutGitHub({
      OPERATOR: "fimoklei",
      SCHEDULED: "true",
      ...ghThatAnswers({
        stdout: '{"message":"secret-body"}',
        stderr: "gh: secret-token is not allowed (HTTP 403)\n",
        exitCode: 1,
      }),
    });

    expect(stderr).toContain("GitHub answered HTTP 403");
    expect(stdout + stderr).not.toContain("secret-");
    expect(status).toBe(1);
  });

  it("names the setting that is missing", () => {
    const { status, stderr } = watchWithoutGitHub({
      OPERATOR: "fimoklei",
      SCHEDULED: "",
    });

    expect(stderr).toContain("main-watch: SCHEDULED is not set");
    expect(status).toBe(2);
  });
});
