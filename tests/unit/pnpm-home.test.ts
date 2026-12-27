import { describe, expect, it } from "vitest";
import { pnpmHomeEnv } from "../../scripts/lib/pnpm-home.mjs";

const home = "/people/me";

describe("the pnpm folder a redirected HOME keeps", () => {
  it.each([
    ["darwin", "/people/me/Library/pnpm"],
    ["linux", "/people/me/.local/share/pnpm"],
  ])("is pnpm's own default folder on %s", (platform, folder) => {
    expect(pnpmHomeEnv({ platform, env: {}, home })).toEqual({
      PNPM_HOME: folder,
    });
  });

  it.each([
    ["PNPM_HOME", { PNPM_HOME: "/tools/pnpm" }],
    ["XDG_DATA_HOME", { XDG_DATA_HOME: "/data" }],
  ])("stays the one %s already names", (_name, env) => {
    expect(pnpmHomeEnv({ platform: "darwin", env, home })).toEqual({});
  });

  it("needs nothing on Windows, where pnpm reads no HOME", () => {
    expect(pnpmHomeEnv({ platform: "win32", env: {}, home })).toEqual({});
  });
});
