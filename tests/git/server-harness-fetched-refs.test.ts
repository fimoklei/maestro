import { HarnessGitAdapter, ReleasedContentReader } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { git, rowsOf, useHarnessStages } from "../helpers/harness-stages";

describe("shared Harness states read from fetched refs", {
  timeout: 40_000,
}, () => {
  const stages = useHarnessStages();
  const { writeSkill, makeApp, refresh, promote } = stages;

  const out = async (...args: string[]) =>
    (await git(stages.root, ...args)).stdout.trim();

  const clone = async () => ({
    branch: await out("symbolic-ref", "--short", "HEAD"),
    head: await out("rev-parse", "HEAD"),
    index: await out("ls-files", "--stage"),
    status: await out("status", "--porcelain", "--untracked-files=all"),
  });

  const mergeOnGitHub = (name: string) =>
    git(
      stages.remote,
      "update-ref",
      "refs/heads/main",
      `refs/heads/maestro/${name}`,
    );

  const commitAll = async (message: string) => {
    await git(stages.root, "add", ".");
    await git(stages.root, "commit", "-m", message);
  };

  it("drops a change merged on GitHub from Pending proposal while local main lags, and moves nothing", async () => {
    const app = makeApp();
    await writeSkill("tdd", "carried back");
    await promote(app, "tdd");
    await mergeOnGitHub("tdd");
    const before = await clone();

    const state = await refresh(app);

    expect(rowsOf(state.stages.proposal)).toEqual([]);
    expect(rowsOf(state.stages.release)).toMatchObject([{ name: "tdd" }]);
    expect(state.cloneSync).toBe("current");
    expect(await clone()).toEqual(before);
  });

  it("keeps a re-edit of the author's own merged change free of a teammate warning while local main lags", async () => {
    const app = makeApp();
    await writeSkill("tdd", "first change");
    await promote(app, "tdd");
    await mergeOnGitHub("tdd");
    await writeSkill("tdd", "second change");

    const state = await refresh(app);

    expect(rowsOf(state.stages.proposal)).toMatchObject([
      { name: "tdd", concurrentChange: false },
    ]);
    expect((await promote(app, "tdd")).status).toBe(200);
  });

  it("warns of a teammate's change merged on GitHub while local main lags", async () => {
    const app = makeApp();
    const before = await out("rev-parse", "HEAD");
    await writeSkill("tdd", "a teammate's change");
    await commitAll("teammate");
    await git(
      stages.root,
      "-c",
      "user.email=teammate@example.com",
      "commit",
      "--amend",
      "--no-edit",
      "--reset-author",
    );
    await git(stages.root, "push", "origin", "HEAD:main");
    await git(stages.root, "reset", "-q", "--hard", before);
    await writeSkill("tdd", "my change");

    const state = await refresh(app);

    expect(rowsOf(state.stages.proposal)).toMatchObject([
      { name: "tdd", concurrentChange: true },
    ]);
  });

  it("shows a change committed on a branch with no upstream in Pending proposal, without a clone notice", async () => {
    const app = makeApp();
    await git(stages.root, "checkout", "-q", "-b", "feature");
    await writeSkill("tdd", "committed on a feature branch");
    await commitAll("edit tdd");
    const before = await clone();

    const state = await refresh(app);

    expect(state.cloneSync).toBe("current");
    expect(rowsOf(state.stages.proposal)).toMatchObject([
      { name: "tdd", status: "not-yet-proposed", change: "edit" },
    ]);
    expect(await clone()).toEqual(before);
  });

  it("reads every stage on a diverged branch, without a clone notice", async () => {
    const app = makeApp();
    const forked = await out("rev-parse", "HEAD");
    await writeSkill("review", "merged on GitHub");
    await commitAll("add review");
    await git(stages.root, "push", "origin", "HEAD:main");
    await git(stages.root, "reset", "-q", "--hard", forked);
    await writeSkill("grill", "a local commit");
    await commitAll("add grill");
    await new HarnessGitAdapter({
      released: new ReleasedContentReader(),
      platform: process.platform,
    }).fetch(stages.root);
    const before = await clone();

    const state = await refresh(app);

    expect(state.cloneSync).toBe("current");
    expect(rowsOf(state.stages.proposal)).toMatchObject([
      { name: "grill", change: "addition" },
    ]);
    expect(rowsOf(state.stages.release)).toMatchObject([{ name: "review" }]);
    expect(await clone()).toEqual(before);
  });
});
