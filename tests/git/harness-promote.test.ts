// The remote is a bare repo on disk, so the whole suite is offline.
import { execFile } from "node:child_process";
import { access, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { HarnessGitAdapter, ReleasedContentReader } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { loseReplyAfterPush, writeGitCommand } from "../helpers/git-fixture";
import { usePromoteSandbox } from "../helpers/promote-sandbox";

const run = promisify(execFile);

const ORIGIN_URL = "git@github.com:acme/harness.git";

describe("promoting a skill", { timeout: 30_000 }, () => {
  const sandbox = usePromoteSandbox();
  const { git, writeSkill, promoter, promoted } = sandbox;

  it("pushes the edited skill to its own branch, and nothing else with it", async () => {
    // The promotion is built from the fetched tip, so neither can ride along.
    await writeFile(join(sandbox.root, "notes.md"), "mine\n", "utf8");
    await git(sandbox.root, "add", "notes.md");
    await git(sandbox.root, "commit", "-m", "local only");
    await writeFile(join(sandbox.root, "staged.md"), "staged\n", "utf8");
    await git(sandbox.root, "add", "staged.md");
    await writeSkill("tdd", "edited on disk");

    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toEqual({
      ok: true,
      branch: "maestro/tdd",
      pullRequestUrl: expect.stringContaining("/compare/main...maestro/tdd"),
    });

    // GitHub's compare page titles a one-commit request by its subject.
    expect(await promoted("tdd", "log", "-1", "--format=%s")).toBe(
      "Edit skill: tdd",
    );
    const files = await promoted("tdd", "ls-tree", "-r", "--name-only");
    expect(files.split("\n").sort()).toEqual([
      ".apm/skills/tdd/SKILL.md",
      "README.md",
    ]);
    expect(
      (
        await git(
          sandbox.remote,
          "show",
          "refs/heads/maestro/tdd:.apm/skills/tdd/SKILL.md",
        )
      ).stdout,
    ).toContain("edited on disk");
  });

  it("starts from the fetched tip, so a teammate's merged work is kept", async () => {
    const other = join(sandbox.base, "other");
    await run("git", ["clone", sandbox.remote, other]);
    await git(other, "config", "user.email", "mate@example.com");
    await git(other, "config", "user.name", "Mate");
    await writeFile(join(other, "theirs.md"), "theirs\n", "utf8");
    await git(other, "add", ".");
    await git(other, "commit", "-m", "team change");
    await git(other, "push", "origin", "HEAD:main");
    await writeSkill("tdd", "edited on disk");

    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toMatchObject({
      ok: true,
    });

    const files = await promoted("tdd", "ls-tree", "-r", "--name-only");
    expect(files).toContain("theirs.md");
    expect(
      (
        await git(sandbox.remote, "rev-parse", "refs/heads/maestro/tdd~1")
      ).stdout.trim(),
    ).toBe((await git(other, "rev-parse", "HEAD")).stdout.trim());
  });

  it("promotes a skill that exists only as untracked files on disk", async () => {
    await writeSkill("jobs", "brand new");

    await expect(
      promoter().execute({ type: "skill", name: "jobs" }),
    ).resolves.toMatchObject({
      ok: true,
      branch: "maestro/jobs",
    });

    const files = await promoted("jobs", "ls-tree", "-r", "--name-only");
    expect(files.split("\n").sort()).toEqual([
      ".apm/skills/jobs/SKILL.md",
      ".apm/skills/tdd/SKILL.md",
      "README.md",
    ]);
    expect(await promoted("jobs", "log", "-1", "--format=%s")).toBe(
      "Add skill: jobs",
    );
  });

  it("runs none of the clone's own hooks, which are the author's and not this push's", async () => {
    // A pre-push hook may write in the tree or fail after the remote took the
    // push; neither may touch the checkout.
    await writeFile(
      join(sandbox.root, ".git", "hooks", "pre-push"),
      "#!/bin/sh\necho hooked > hooked.md\n",
      { mode: 0o755 },
    );
    await writeSkill("tdd", "edited on disk");

    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toMatchObject({
      ok: true,
    });

    await expect(access(join(sandbox.root, "hooked.md"))).rejects.toThrow();
  });

  it("moves the skill into Pending review, so a refresh reads it back", async () => {
    await writeSkill("tdd", "edited on disk");

    await promoter().execute({ type: "skill", name: "tdd" });
    await new HarnessGitAdapter({
      released: new ReleasedContentReader(),
      platform: process.platform,
    }).fetch(sandbox.root);

    const trees = await new HarnessGitAdapter({
      released: new ReleasedContentReader(),
      platform: process.platform,
    }).readMovementTrees(sandbox.root);
    expect(trees?.skill.promote.tdd?.tree).toBe(trees?.skill.working.tdd);
    expect(trees?.skill.promote.tdd?.tree).not.toBe(trees?.skill.remote.tdd);
  });

  it("reports a skill the working harness does not have", async () => {
    await expect(
      promoter().execute({ type: "skill", name: "absent" }),
    ).resolves.toEqual({
      ok: false,
      error: "skill-missing",
    });
  });

  // A push that errors after the remote moved the branch; reported as a
  // failure, the retry's second commit would be refused (#577).
  it("reads a push that failed after the remote took the branch as pushed", async () => {
    await loseReplyAfterPush(sandbox.base, sandbox.root);
    await writeSkill("tdd", "edited on disk");

    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toEqual({
      ok: true,
      branch: "maestro/tdd",
      pullRequestUrl: expect.stringContaining("/compare/main...maestro/tdd"),
    });

    expect(
      (
        await git(
          sandbox.remote,
          "show",
          "refs/heads/maestro/tdd:.apm/skills/tdd/SKILL.md",
        )
      ).stdout,
    ).toContain("edited on disk");
  });

  it("refuses when the skill changes on disk while it is being read", async () => {
    // A clean filter that edits the file it filters, like an editor save
    // mid-read.
    const mutate = await writeGitCommand(sandbox.base, "mutate.sh", [
      "cat",
      "echo later >> $1",
    ]);
    await writeSkill("tdd", "edited on disk");
    await writeFile(
      join(sandbox.root, ".gitattributes"),
      ".apm/skills/tdd/* filter=mutate\n",
      "utf8",
    );
    await git(sandbox.root, "config", "filter.mutate.clean", `${mutate} %f`);

    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toEqual({
      ok: false,
      error: "source-changed",
    });

    await expect(
      git(sandbox.remote, "rev-parse", "--verify", "refs/heads/maestro/tdd"),
    ).rejects.toThrow();
  });

  it("refuses when the push would land in a repository the link never names", async () => {
    // A fork push-url over an upstream fetch-url would publish to `fork.git`
    // while the link points into origin.
    const fork = join(sandbox.base, "fork.git");
    await run("git", ["init", "--bare", "-b", "main", fork]);
    await git(sandbox.root, "config", "remote.origin.pushurl", fork);
    await writeSkill("tdd", "edited on disk");

    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toEqual({
      ok: false,
      error: "push-elsewhere",
    });

    expect(
      (await git(fork, "for-each-ref", "--format=%(refname)")).stdout.trim(),
    ).toBe("");
  });

  it("keeps a git failure behind a typed value, naming no path or git output", async () => {
    // `git add` stages nothing, so there is no tree; git's words stay with
    // git and the caller gets a class (#574).
    await writeFile(
      join(sandbox.root, ".gitignore"),
      ".apm/skills/draft/\n",
      "utf8",
    );
    await writeSkill("draft", "ignored on disk");

    const result = await promoter().execute({ type: "skill", name: "draft" });

    expect(result).toEqual({ ok: false, error: "promote-failed" });
    expect(JSON.stringify(result)).not.toContain(sandbox.root);
  });

  it("reports a remote that could not be reached, and records the failed fetch", async () => {
    // Only what git resolves the origin to is gone: unreachable, not unusable.
    await git(
      sandbox.root,
      "config",
      "--unset",
      `url.${sandbox.remote}.insteadOf`,
    );
    await git(
      sandbox.root,
      "config",
      `url.${join(sandbox.base, "gone.git")}.insteadOf`,
      ORIGIN_URL,
    );
    await writeSkill("tdd", "edited on disk");

    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toEqual({
      ok: false,
      error: "no-answer",
    });

    expect(sandbox.freshness.outcome).toBe("fetch-failed");
  });
});
