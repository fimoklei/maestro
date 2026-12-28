import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const watchWithoutGitHub = (env: Record<string, string>) =>
  spawnSync(process.execPath, ["scripts/main-watch.mjs"], {
    encoding: "utf8",
    env: { ...process.env, PATH: "", Path: "", ...env },
  });

describe("the main watch command", () => {
  it("fails when GitHub cannot be read", () => {
    const { status, stdout } = watchWithoutGitHub({
      OPERATOR: "fimoklei",
      START_AGAIN: "true",
    });

    expect(status).toBe(1);
    expect(stdout).toBe("");
  });

  it("names the setting that is missing", () => {
    const { status, stderr } = watchWithoutGitHub({
      OPERATOR: "fimoklei",
      START_AGAIN: "",
    });

    expect(stderr).toContain("main-watch: START_AGAIN is not set");
    expect(status).toBe(2);
  });
});
