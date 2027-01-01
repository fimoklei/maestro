// The remote is a bare repo on disk, so the whole suite is offline.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  HarnessFetchGate,
  type HarnessFreshness,
  HarnessGitAdapter,
  InFlightLocks,
  PromoteDeletion,
  ReleasedContentReader,
} from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { removeGitTempTree } from "../helpers/git-fixture";
import { preparedTree } from "../helpers/prepared-tree";
import { unavailableHarnessReview } from "../helpers/stub-review";

const run = promisify(execFile);

const AT = new Date("2026-08-18T12:00:00.000Z");

const ORIGIN_URL = "git@github.com:acme/harness.git";

describe("promoting a skill deletion", { timeout: 30_000 }, () => {
  let base: string;
  let remote: string;
  let root: string;
  let freshness: HarnessFreshness;

  const git = (cwd: string, ...args: string[]) => run("git", args, { cwd });

  const writeSkill = async (name: string, body: string) => {
    await mkdir(join(root, ".apm", "skills", name), { recursive: true });
    await writeFile(
      join(root, ".apm", "skills", name, "SKILL.md"),
      `---\ndescription: ${body}\n---\n`,
      "utf8",
    );
  };

  const deleter = () =>
    new PromoteDeletion({
      resolveRoot: async () => root,
      git: new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }),
      fetchGate: new HarnessFetchGate({
        git: new HarnessGitAdapter({
          released: new ReleasedContentReader(),
          platform: process.platform,
        }),
        freshness: {
          read: async () => freshness,
          record: async (_root, next) => {
            freshness = next;
          },
        },
        now: () => AT,
        fetched: () => {},
      }),
      locks: new InFlightLocks(),
      review: unavailableHarnessReview(),
    });

  const seenTree = async (skill: string) =>
    (
      await new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }).readMovementTrees(root)
    )?.skill.remote[skill] as string;

  const prepare = preparedTree();

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "maestro-harness-deletion-"));
    remote = join(base, "remote.git");
    root = join(base, "clone");
    freshness = { outcome: null, lastFetchedAt: null };
    await prepare(base, async () => {
      await run("git", ["init", "--bare", "-b", "main", remote]);
      await git(remote, "config", "user.email", "remote@example.com");
      await git(remote, "config", "user.name", "Remote");
      await run("git", ["clone", remote, root]);
      await git(root, "config", "user.email", "test@example.com");
      await git(root, "config", "user.name", "Test");
      // git rewrites the GitHub origin to the bare repo next door, so the suite
      // stays offline.
      await git(root, "config", `url.${remote}.insteadOf`, ORIGIN_URL);
      await git(root, "remote", "set-url", "origin", ORIGIN_URL);
      await writeSkill("tdd", "as published");
      await writeSkill("jobs", "kept");
      await writeFile(join(root, "README.md"), "harness\n", "utf8");
      await git(root, "add", ".");
      await git(root, "commit", "-m", "two skills");
      await git(root, "push", "origin", "HEAD:main");
      await new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }).fetch(root);
    });
  }, 30_000);

  afterEach(async () => {
    await removeGitTempTree(base);
  });

  const promoted = async (skill: string, ...args: string[]) =>
    (await git(remote, ...args, `refs/heads/maestro/${skill}`)).stdout.trim();

  const deleteOnDisk = async (skill: string) =>
    rm(join(root, ".apm", "skills", skill), { recursive: true, force: true });

  it("removes exactly that skill's subtree from the fetched tip, and nothing else", async () => {
    const seen = await seenTree("tdd");
    await deleteOnDisk("tdd");

    await expect(
      deleter().execute({ type: "skill", name: "tdd" }, seen),
    ).resolves.toEqual({
      ok: true,
      branch: "maestro/tdd",
      pullRequestUrl: expect.stringContaining("/compare/main...maestro/tdd"),
    });

    const files = await promoted("tdd", "ls-tree", "-r", "--name-only");
    expect(files.split("\n").sort()).toEqual([
      ".apm/skills/jobs/SKILL.md",
      "README.md",
    ]);
    expect(await promoted("tdd", "log", "-1", "--format=%s")).toBe(
      "Delete skill: tdd",
    );
  });

  it("answers a commit git can't build as commit-failed, and pushes nothing", async () => {
    const seen = await seenTree("tdd");
    await deleteOnDisk("tdd");
    vi.stubEnv("GIT_AUTHOR_DATE", "no date");

    await expect(
      deleter().execute({ type: "skill", name: "tdd" }, seen),
    ).resolves.toEqual({ ok: false, error: "commit-failed" });
    await expect(promoted("tdd", "rev-parse")).rejects.toThrow();
  });

  it("moves the skill into Pending review, so a refresh reads it back", async () => {
    const seen = await seenTree("tdd");
    await deleteOnDisk("tdd");

    await deleter().execute({ type: "skill", name: "tdd" }, seen);
    await new HarnessGitAdapter({
      released: new ReleasedContentReader(),
      platform: process.platform,
    }).fetch(root);

    const trees = await new HarnessGitAdapter({
      released: new ReleasedContentReader(),
      platform: process.platform,
    }).readMovementTrees(root);
    // A branch with no tree for this skill proposes its deletion, which is not
    // the same fact as having no branch at all.
    expect(Object.hasOwn(trees?.skill.promote ?? {}, "tdd")).toBe(true);
    expect(trees?.skill.promote.tdd?.tree ?? null).toBeNull();
    expect(trees?.skill.remote.tdd).toBe(seen);
  });

  it("leaves HEAD, the real index, and the working tree exactly as they were", async () => {
    const seen = await seenTree("tdd");
    await writeFile(join(root, "staged.md"), "staged\n", "utf8");
    await git(root, "add", "staged.md");
    await deleteOnDisk("tdd");
    const head = (await git(root, "rev-parse", "HEAD")).stdout.trim();
    const status = (await git(root, "status", "--porcelain")).stdout;
    const branches = (await git(root, "branch", "--list")).stdout;

    await deleter().execute({ type: "skill", name: "tdd" }, seen);

    expect((await git(root, "rev-parse", "HEAD")).stdout.trim()).toBe(head);
    expect((await git(root, "status", "--porcelain")).stdout).toBe(status);
    expect((await git(root, "branch", "--list")).stdout).toBe(branches);
  });

  it("refuses a confirmation a teammate's merged change has moved past", async () => {
    const seen = await seenTree("tdd");

    const other = join(base, "other");
    await run("git", ["clone", remote, other]);
    await git(other, "config", "user.email", "mate@example.com");
    await git(other, "config", "user.name", "Mate");
    await writeFile(
      join(other, ".apm", "skills", "tdd", "SKILL.md"),
      "---\ndescription: their edit\n---\n",
      "utf8",
    );
    await git(other, "commit", "-am", "their edit");
    await git(other, "push", "origin", "HEAD:main");
    await deleteOnDisk("tdd");

    await expect(
      deleter().execute({ type: "skill", name: "tdd" }, seen),
    ).resolves.toEqual({
      ok: false,
      error: "confirmation-stale",
    });

    await expect(
      git(remote, "rev-parse", "--verify", "refs/heads/maestro/tdd"),
    ).rejects.toThrow();
  });

  it("refuses a skill that is still on disk, which is an edit and not a removal", async () => {
    const seen = await seenTree("tdd");

    await expect(
      deleter().execute({ type: "skill", name: "tdd" }, seen),
    ).resolves.toEqual({
      ok: false,
      error: "not-deleted",
    });

    await expect(
      git(remote, "rev-parse", "--verify", "refs/heads/maestro/tdd"),
    ).rejects.toThrow();
  });

  // Real git lists no link, so the folder reads as deleted; a link that
  // points nowhere must still count as something on disk.
  it("refuses a skill whose folder became a dangling link", async () => {
    const seen = await seenTree("tdd");
    await deleteOnDisk("tdd");
    await symlink(join(base, "nowhere"), join(root, ".apm", "skills", "tdd"));

    await expect(
      deleter().execute({ type: "skill", name: "tdd" }, seen),
    ).resolves.toEqual({ ok: false, error: "source-changed" });

    await expect(
      git(remote, "rev-parse", "--verify", "refs/heads/maestro/tdd"),
    ).rejects.toThrow();
  });

  it("refuses a name local HEAD never tracked, so an untracked name is no deletion", async () => {
    const seen = await seenTree("tdd");

    await expect(
      deleter().execute({ type: "skill", name: "absent" }, seen),
    ).resolves.toEqual({
      ok: false,
      error: "not-deleted",
    });
  });

  describe("an ambiguous working tree", () => {
    const refuses = async (error: string) => {
      const seen = await seenTree("tdd");
      await deleteOnDisk("tdd");

      await expect(
        deleter().execute({ type: "skill", name: "tdd" }, seen),
      ).resolves.toEqual({
        ok: false,
        error,
      });

      await expect(
        git(remote, "rev-parse", "--verify", "refs/heads/maestro/tdd"),
      ).rejects.toThrow();
    };

    it("refuses while the checkout is sparse", async () => {
      await git(root, "sparse-checkout", "init");
      await refuses("sparse-checkout");
    });

    it("refuses while sparse checkout is switched on by a config value of 1", async () => {
      await git(root, "config", "core.sparseCheckout", "1");
      await refuses("sparse-checkout");
    });

    it("refuses while a merge is in progress", async () => {
      await conflictingBranch();
      await git(root, "merge", "theirs").catch(() => {});
      await refuses("merge-in-progress");
    });

    it("refuses while a rebase is in progress", async () => {
      await conflictingBranch();
      await git(root, "rebase", "theirs").catch(() => {});
      await refuses("rebase-in-progress");
    });

    it("refuses while a conflict is left unresolved", async () => {
      await conflictingBranch();
      await git(root, "merge", "theirs").catch(() => {});
      // `--quit` drops MERGE_HEAD and leaves the conflicted entries standing.
      await git(root, "merge", "--quit");
      await refuses("unresolved-conflicts");
    });

    const prepareConflict = preparedTree();

    // The conflict is outside the skills tree.
    const conflictingBranch = () =>
      prepareConflict(base, async () => {
        await git(root, "checkout", "-b", "theirs");
        await writeFile(join(root, "README.md"), "theirs\n", "utf8");
        await git(root, "commit", "-am", "theirs");
        await git(root, "checkout", "main");
        await writeFile(join(root, "README.md"), "mine\n", "utf8");
        await git(root, "commit", "-am", "mine");
      });
  });
});
