import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("pnpm main:state", () => {
  it("says so and exits with 2 when GitHub cannot be read", () => {
    const { status, stderr, stdout } = spawnSync(
      process.execPath,
      ["scripts/main-state.mjs"],
      { encoding: "utf8", env: { ...process.env, PATH: "", Path: "" } },
    );

    expect(stderr).toContain(
      "main:state could not read GitHub, so the state of main is not known",
    );
    expect(stdout).toBe("");
    expect(status).toBe(2);
  });
});
