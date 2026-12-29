import { execFile } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { isRepositoryRoot } from "@maestro/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { initGitClone, removeGitTempTree } from "../helpers/git-fixture";

const run = promisify(execFile);

describe("isRepositoryRoot", () => {
  let base: string;

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), "maestro-repository-root-"));
    const repository = join(base, "repository");
    await mkdir(join(repository, "docs"), { recursive: true });
    await mkdir(join(base, "plain"));
    await initGitClone(repository);
    await run("git", ["init", "--bare", join(base, "bare.git")]);
    await run(
      "git",
      ["worktree", "add", "--detach", join(base, "worktree"), "origin/main"],
      { cwd: repository },
    );
  });

  afterAll(async () => {
    await removeGitTempTree(base);
  });

  it.each([
    ["the root of a repository", "repository"],
    ["the root of a linked worktree", "worktree"],
  ])("recognises %s", async (_, folder) => {
    expect(await isRepositoryRoot(join(base, folder))).toBe(true);
  });

  it.each([
    ["a subdirectory of a repository", "repository/docs"],
    ["the .git folder", "repository/.git"],
    ["a bare repository", "bare.git"],
    ["a folder outside any repository", "plain"],
  ])("refuses %s", async (_, folder) => {
    expect(await isRepositoryRoot(join(base, folder))).toBe(false);
  });
});
