import { execFile } from "node:child_process";
import { appendFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { HarnessGitAdapter, ReleasedContentReader } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  removeGitTempTree,
  stubGitConfig,
  stubMissingGitIdentity,
} from "../helpers/git-fixture";

const run = promisify(execFile);

describe("asking git whether it can name a commit's author", () => {
  let root: string;

  const config = (key: string, value: string) =>
    run("git", ["config", key, value], { cwd: root });

  const read = () =>
    new HarnessGitAdapter({
      released: new ReleasedContentReader(),
      platform: process.platform,
    }).readCommitIdentity(root);

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "maestro-commit-identity-"));
    await run("git", ["init", "-q", root]);
    stubMissingGitIdentity();
  });

  afterEach(async () => {
    await removeGitTempTree(root);
  });

  const named = (role: "AUTHOR" | "COMMITTER") => {
    vi.stubEnv(`GIT_${role}_NAME`, "Fixture");
    vi.stubEnv(`GIT_${role}_EMAIL`, "fixture@example.invalid");
  };

  it.each([
    ["nothing", async () => {}],
    ["only a name", () => config("user.name", "Fixture")],
    ["only an email", () => config("user.email", "fixture@example.invalid")],
    [
      "an empty name",
      async () => {
        await config("user.name", "");
        await config("user.email", "fixture@example.invalid");
      },
    ],
    [
      "a name of characters git drops",
      async () => {
        await config("user.name", "<>");
        await config("user.email", "fixture@example.invalid");
      },
    ],
    [
      "an empty GIT_AUTHOR_NAME",
      async () => {
        named("COMMITTER");
        vi.stubEnv("GIT_AUTHOR_NAME", "");
        vi.stubEnv("GIT_AUTHOR_EMAIL", "fixture@example.invalid");
      },
    ],
    ["an author without a committer", async () => named("AUTHOR")],
    ["a committer without an author", async () => named("COMMITTER")],
  ])("reads %s as missing", async (_, arrange) => {
    await arrange();

    expect(await read()).toBe("missing");
  });

  it.each([
    [
      "a name and an email in the config",
      async () => {
        await config("user.name", "Fixture");
        await config("user.email", "fixture@example.invalid");
      },
    ],
    [
      "an author and a committer in the GIT_* variables",
      async () => {
        named("AUTHOR");
        named("COMMITTER");
      },
    ],
    [
      "a config git can't parse, which says nothing about the author",
      () => appendFile(join(root, ".git", "config"), "[user\n"),
    ],
  ])("reads %s as set", async (_, arrange) => {
    await arrange();

    expect(await read()).toBe("set");
  });

  it("agrees with git on a computer where git guesses the author", async () => {
    stubGitConfig([["user.useConfigOnly", "false"]]);
    const { stdout: tree } = await run("git", ["write-tree"], { cwd: root });
    const commits = await run(
      "git",
      ["commit-tree", tree.trim(), "-m", "guessed"],
      { cwd: root },
    ).then(
      () => true,
      () => false,
    );

    expect(await read()).toBe(commits ? "set" : "missing");
  });
});
