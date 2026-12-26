import type { HarnessState } from "@maestro/core";
import { describe, expect, it, vi } from "vitest";
import { git, rowsOf, useHarnessStages } from "../helpers/harness-stages";

describe("a Harness read by a running server", { timeout: 60_000 }, () => {
  const stages = useHarnessStages();
  const { writeSkill, makeApp, read, refresh } = stages;

  const commitAll = async (cwd: string, message: string) => {
    await git(cwd, "add", ".");
    await git(cwd, "commit", "-m", message);
  };

  const names = (stage: HarnessState["stages"]["proposal"]) =>
    rowsOf(stage).map((row) => row.name);

  const readTwice = async (app: ReturnType<typeof makeApp>) => {
    await read(app);
    return await read(app);
  };

  it("shows a new commit on the next request", async () => {
    const app = makeApp();
    const before = await readTwice(app);

    await writeSkill("grill", "committed here");
    await commitAll(stages.root, "add grill");
    const after = await read(app);

    expect(names(before.stages.proposal)).toEqual([]);
    expect(names(after.stages.proposal)).toEqual(["grill"]);
    expect(after.localHeadCommit).toBe(
      (await git(stages.root, "rev-parse", "HEAD")).stdout.trim(),
    );
    expect(after.localHeadCommit).not.toBe(before.localHeadCommit);
  });

  it("shows a moved branch on the next request", async () => {
    const app = makeApp();
    await refresh(app);
    const before = await readTwice(app);

    await writeSkill("review", "merged on GitHub");
    await commitAll(stages.root, "add review");
    await git(
      stages.root,
      "update-ref",
      "refs/remotes/origin/main",
      "refs/heads/main",
    );
    const after = await read(app);

    expect(before.releaseState).toBe("released");
    expect(names(before.stages.release)).toEqual([]);
    expect(after.releaseState).toBe("pending-release");
    expect(names(after.stages.release)).toEqual(["review"]);
    expect(names(after.stages.proposal)).toEqual([]);
  });

  it("shows a moved tag on the next request", async () => {
    const app = makeApp();
    await writeSkill("review", "not released yet");
    await commitAll(stages.root, "add review");
    await git(stages.root, "push", "origin", "HEAD:main");
    await refresh(app);
    const before = await readTwice(app);

    await git(stages.root, "update-ref", "refs/maestro/tags/v0.1.0", "HEAD");
    const after = await read(app);

    expect(names(before.stages.release)).toEqual(["review"]);
    expect(names(after.stages.release)).toEqual([]);
    expect(after.releaseState).toBe("released");
  });

  it("shows an edited file, and the edit taken back, on the next request", async () => {
    const app = makeApp();
    const before = await readTwice(app);

    await writeSkill("tdd", "edited here");
    const edited = await read(app);
    await writeSkill("tdd", "as published");
    const restored = await read(app);

    expect(names(before.stages.proposal)).toEqual([]);
    expect(names(edited.stages.proposal)).toEqual(["tdd"]);
    expect(names(restored.stages.proposal)).toEqual([]);
  });

  it("recovers on the next request from a read git could not answer", async () => {
    const app = makeApp();
    await refresh(app);
    await writeSkill("tdd", "edited here");
    vi.stubEnv("PATH", stages.base);
    await app.request("/api/harness");
    vi.unstubAllEnvs();

    expect(names((await read(app)).stages.proposal)).toEqual(["tdd"]);
  });
});
