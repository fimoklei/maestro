import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { HarnessGitAdapter, ReleasedContentReader } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { loseReplyAfterPush, writeGitCommand } from "../helpers/git-fixture";
import { usePromoteSandbox } from "../helpers/promote-sandbox";

const run = promisify(execFile);

describe("promoting a skill again", { timeout: 30_000 }, () => {
  const sandbox = usePromoteSandbox();
  const { git, writeSkill, promoter, promoted } = sandbox;

  it("appends a second promotion onto the existing branch, keeping both commits", async () => {
    await writeSkill("tdd", "first edit");
    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toMatchObject({
      ok: true,
    });
    const first = await promoted("tdd", "rev-parse");

    const other = join(sandbox.base, "other");
    await run("git", ["clone", sandbox.remote, other]);
    await git(other, "config", "user.email", "mate@example.com");
    await git(other, "config", "user.name", "Mate");
    await writeFile(join(other, "theirs.md"), "theirs\n", "utf8");
    await git(other, "add", ".");
    await git(other, "commit", "-m", "team change");
    await git(other, "push", "origin", "HEAD:main");
    await writeSkill("tdd", "second edit");

    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toMatchObject({
      ok: true,
      branch: "maestro/tdd",
    });

    const second = await promoted("tdd", "rev-parse");
    expect(second).not.toBe(first);
    expect(
      (
        await git(sandbox.remote, "rev-parse", "refs/heads/maestro/tdd~1")
      ).stdout.trim(),
    ).toBe(first);
    expect(
      (
        await git(
          sandbox.remote,
          "rev-list",
          "--count",
          "main..refs/heads/maestro/tdd",
        )
      ).stdout.trim(),
    ).toBe("2");
    const files = await promoted("tdd", "ls-tree", "-r", "--name-only");
    expect(files.split("\n").sort()).toEqual([
      ".apm/skills/tdd/SKILL.md",
      "README.md",
      "theirs.md",
    ]);
    expect(
      (
        await git(
          sandbox.remote,
          "show",
          "refs/heads/maestro/tdd:.apm/skills/tdd/SKILL.md",
        )
      ).stdout,
    ).toContain("second edit");
  });

  it("settles a second promotion whose reply was lost, without stacking a duplicate commit", async () => {
    await writeSkill("tdd", "first edit");
    await promoter().execute({ type: "skill", name: "tdd" });
    const first = await promoted("tdd", "rev-parse");

    await loseReplyAfterPush(sandbox.base, sandbox.root);
    await writeSkill("tdd", "second edit");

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
          "rev-list",
          "--count",
          "main..refs/heads/maestro/tdd",
        )
      ).stdout.trim(),
    ).toBe("2");
    expect(
      (
        await git(sandbox.remote, "rev-parse", "refs/heads/maestro/tdd~1")
      ).stdout.trim(),
    ).toBe(first);
  });

  it("publishes no new commit when a press finds the branch already carries its content", async () => {
    await writeSkill("tdd", "edited on disk");
    await promoter().execute({ type: "skill", name: "tdd" });
    const first = await promoted("tdd", "rev-parse");

    await expect(
      promoter().execute({ type: "skill", name: "tdd" }),
    ).resolves.toMatchObject({
      ok: true,
      branch: "maestro/tdd",
    });

    expect(await promoted("tdd", "rev-parse")).toBe(first);
    expect(
      (
        await git(
          sandbox.remote,
          "rev-list",
          "--count",
          "main..refs/heads/maestro/tdd",
        )
      ).stdout.trim(),
    ).toBe("1");
  });

  it("never reports a no-op press as pushed when another actor moved the branch after the fetch", async () => {
    const git2 = new HarnessGitAdapter({
      released: new ReleasedContentReader(),
      platform: process.platform,
    });
    const head = (await git(sandbox.remote, "rev-parse", "main")).stdout.trim();
    await writeSkill("tdd", "first edit");
    await expect(
      git2.pushPromotion(
        sandbox.root,
        { type: "skill", name: "tdd" },
        head,
        "edit",
      ),
    ).resolves.toBe("pushed");
    const first = await promoted("tdd", "rev-parse");

    const other = join(sandbox.base, "other");
    await run("git", ["clone", sandbox.remote, other]);
    await git(other, "config", "user.email", "mate@example.com");
    await git(other, "config", "user.name", "Mate");
    await git(other, "checkout", "maestro/tdd");
    await writeFile(
      join(other, ".apm", "skills", "tdd", "SKILL.md"),
      "---\ndescription: concurrent edit\n---\n",
      "utf8",
    );
    await git(other, "commit", "-am", "concurrent edit");
    await git(other, "push", "origin", "HEAD:refs/heads/maestro/tdd");
    const concurrent = await promoted("tdd", "rev-parse");

    await writeSkill("tdd", "first edit");

    await expect(
      git2.pushPromotion(
        sandbox.root,
        { type: "skill", name: "tdd" },
        head,
        "edit",
      ),
    ).resolves.toBe("pushed");

    expect(await promoted("tdd", "rev-parse")).not.toBe(concurrent);
    expect(
      (
        await git(sandbox.remote, "rev-parse", "refs/heads/maestro/tdd~1")
      ).stdout.trim(),
    ).toBe(concurrent);
    expect(
      (
        await git(sandbox.remote, "rev-parse", "refs/heads/maestro/tdd~2")
      ).stdout.trim(),
    ).toBe(first);
    expect(
      (
        await git(
          sandbox.remote,
          "show",
          "refs/heads/maestro/tdd:.apm/skills/tdd/SKILL.md",
        )
      ).stdout,
    ).toContain("first edit");
  });

  it("refuses a no-op press when the skill mutates again while it is being re-verified", async () => {
    await writeSkill("tdd", "stable content");
    await promoter().execute({ type: "skill", name: "tdd" });

    const mutate = await writeGitCommand(sandbox.base, "mutate.sh", [
      "cat",
      "echo later >> $1",
    ]);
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

    expect(
      (
        await git(
          sandbox.remote,
          "rev-list",
          "--count",
          "main..refs/heads/maestro/tdd",
        )
      ).stdout.trim(),
    ).toBe("1");
  });

  it("settles a promote whose reply was lost even when another actor fast-forwards it first", async () => {
    await writeSkill("tdd", "first edit");
    await promoter().execute({ type: "skill", name: "tdd" });
    const first = await promoted("tdd", "rev-parse");

    await loseReplyAfterPush(sandbox.base, sandbox.root, [
      'REPO="$1"',
      'TIP=$(git -C "$REPO" rev-parse refs/heads/maestro/tdd)',
      'TREE=$(git -C "$REPO" rev-parse "$TIP^{tree}")',
      'NEXT=$(echo "advanced by a teammate" | git -C "$REPO" commit-tree "$TREE" -p "$TIP")',
      'git -C "$REPO" update-ref refs/heads/maestro/tdd "$NEXT"',
    ]);
    await writeSkill("tdd", "second edit");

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
          "rev-list",
          "--count",
          "main..refs/heads/maestro/tdd",
        )
      ).stdout.trim(),
    ).toBe("3");
    expect(
      (
        await git(sandbox.remote, "rev-parse", "refs/heads/maestro/tdd~2")
      ).stdout.trim(),
    ).toBe(first);
  });
});
