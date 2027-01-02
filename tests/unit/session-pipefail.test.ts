import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const run = (envFile: string | undefined) =>
  spawnSync(process.execPath, ["scripts/session-pipefail.mjs"], {
    encoding: "utf8",
    env: { ...process.env, CLAUDE_ENV_FILE: envFile },
  });

describe("the session start hook", () => {
  let envFile: string;

  beforeEach(() => {
    envFile = join(mkdtempSync(join(tmpdir(), "session-pipefail-")), "env.sh");
  });

  it("turns on pipefail in the session's env file", () => {
    expect(run(envFile).status).toBe(0);

    expect(readFileSync(envFile, "utf8").trim()).toBe("set -o pipefail");
  });

  it.each(["export OTHER=1\n", "export OTHER=1"])(
    "keeps what another hook wrote: %j",
    (written) => {
      writeFileSync(envFile, written);

      expect(run(envFile).status).toBe(0);

      expect(
        readFileSync(envFile, "utf8")
          .split("\n")
          .filter((line) => line !== ""),
      ).toEqual(["export OTHER=1", "set -o pipefail"]);
    },
  );

  it.each([undefined, ""])("does nothing without an env file: %j", (unset) => {
    const { status, stderr } = run(unset);

    expect({ status, stderr }).toEqual({ status: 0, stderr: "" });
    expect(existsSync(envFile)).toBe(false);
  });

  it("runs at every session start in this repo", () => {
    const { hooks } = JSON.parse(readFileSync(".claude/settings.json", "utf8"));

    expect(hooks.SessionStart).toContainEqual({
      hooks: [
        expect.objectContaining({
          command: expect.stringContaining("scripts/session-pipefail.mjs"),
        }),
      ],
    });
  });
});
