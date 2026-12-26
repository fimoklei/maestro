import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import config from "../../vitest.config";
import { removeGitTempTree } from "../helpers/git-fixture";
import { requireSymlinkRights } from "../helpers/require-symlink-rights";

const repo = resolve(import.meta.dirname, "../..");

const failing = (code: string) => async () => {
  throw Object.assign(new Error(`${code}: symlink`), { code });
};

describe("the right to create symlinks", () => {
  it("names Developer Mode when Windows refuses a symlink", async () => {
    await expect(
      requireSymlinkRights({
        env: {},
        platform: "win32",
        createSymlink: failing("EPERM"),
      }),
    ).rejects.toThrow("Turn on Developer Mode");
  });

  it("lets a Windows account that may create symlinks start", async () => {
    await expect(
      requireSymlinkRights({
        env: {},
        platform: "win32",
        createSymlink: async () => {},
      }),
    ).resolves.toBeUndefined();
  });

  it("passes on a failure that is not about rights", async () => {
    await expect(
      requireSymlinkRights({
        env: {},
        platform: "win32",
        createSymlink: failing("ENOSPC"),
      }),
    ).rejects.toThrow("ENOSPC: symlink");
  });

  it.each([
    { where: "on macOS", env: {}, platform: "darwin" as const },
    { where: "on Linux", env: {}, platform: "linux" as const },
    { where: "in CI", env: { CI: "true" }, platform: "win32" as const },
  ])("asks for nothing $where", async ({ env, platform }) => {
    await expect(
      requireSymlinkRights({ env, platform, createSymlink: failing("EPERM") }),
    ).resolves.toBeUndefined();
  });

  it("comes first in the test run's own setup", () => {
    expect(config.test?.globalSetup?.[0]).toBe(
      "./tests/helpers/require-symlink-rights.ts",
    );
  });
});

describe("a test run without the right to create symlinks", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "maestro-symlink-rights-"));
  });

  afterEach(async () => {
    await removeGitTempTree(root);
  });

  it("stops before the first test with the message alone", async () => {
    const helper = pathToFileURL(
      join(repo, "tests/helpers/require-symlink-rights.ts"),
    ).href;
    await writeFile(
      join(root, "refused.mjs"),
      `import { requireSymlinkRights } from ${JSON.stringify(helper)};
export const setup = () => requireSymlinkRights({
  env: {},
  platform: "win32",
  createSymlink: async () => {
    throw Object.assign(new Error("EPERM: symlink"), { code: "EPERM" });
  },
});
`,
    );
    await writeFile(
      join(root, "vitest.config.mjs"),
      'export default { test: { globals: true, globalSetup: ["./refused.mjs"] } };\n',
    );
    await writeFile(
      join(root, "probe.test.mjs"),
      'it("probe", () => { console.log("the first test ran"); });\n',
    );

    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [join(repo, "node_modules/vitest/vitest.mjs"), "run", "--root", root],
      { cwd: root, encoding: "utf8" },
    );

    expect(status).toBe(1);
    expect(stderr).toContain("Turn on Developer Mode");
    expect(stderr).not.toMatch(/EPERM|require-symlink-rights/);
    expect(stdout).not.toContain("the first test ran");
  });
});
