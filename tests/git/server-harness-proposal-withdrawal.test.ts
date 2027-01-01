import { access, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  git,
  request,
  rowsOf,
  useHarnessStages,
} from "../helpers/harness-stages";

describe("withdrawing a proposal over HTTP", { timeout: 40_000 }, () => {
  const stages = useHarnessStages();
  const { writeSkill, makeApp, refresh, promote, proposalAction, answer } =
    stages;

  const skillFile = (name: string) =>
    join(stages.root, ".apm", "skills", name, "SKILL.md");
  const remoteBranches = async () =>
    (await git(stages.remote, "branch", "--list", "maestro/*")).stdout;

  it("withdraws a changed skill: the request closes, the branch goes, the folder equals main", async () => {
    const app = makeApp();
    await writeSkill("tdd", "edited on disk");
    await promote(app, "tdd");
    answer([request()]);

    const response = await proposalAction(app, "withdraw", {
      name: "tdd",
      number: 45,
      effect: "replaced",
    });

    expect(response.status).toBe(200);
    expect(stages.review.closed).toEqual([45]);
    expect(await remoteBranches()).toBe("");
    expect(await readFile(skillFile("tdd"), "utf8")).toContain("as published");
    answer([request({ state: "closed" })]);
    const state = await refresh(app);
    expect(rowsOf(state.stages.proposal)).toEqual([]);
    expect(rowsOf(state.stages.review)).toEqual([]);
  });

  it("withdraws an added skill: its folder leaves the Working Harness", async () => {
    const app = makeApp();
    await writeSkill("lint", "new skill");
    await promote(app, "lint");
    answer([request({ headBranch: "maestro/lint" })]);

    const response = await proposalAction(app, "withdraw", {
      name: "lint",
      number: 45,
      effect: "deleted",
    });

    expect(response.status).toBe(200);
    expect(await remoteBranches()).toBe("");
    await expect(
      access(join(stages.root, ".apm", "skills", "lint")),
    ).rejects.toThrow();
  });

  it("withdraws a deletion: the skill comes back from main", async () => {
    const app = makeApp();
    await rm(join(stages.root, ".apm", "skills", "tdd"), { recursive: true });
    const seenRemoteTree = (
      await git(stages.root, "rev-parse", "origin/HEAD:.apm/skills/tdd")
    ).stdout.trim();
    const pushed = await app.request("/api/harness/promote/deletion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "skill", name: "tdd", seenRemoteTree }),
    });
    expect(pushed.status).toBe(200);
    answer([request()]);

    const response = await proposalAction(app, "withdraw", {
      name: "tdd",
      number: 45,
      effect: "put-back",
    });

    expect(response.status).toBe(200);
    expect(await remoteBranches()).toBe("");
    expect(await readFile(skillFile("tdd"), "utf8")).toContain("as published");
  });

  it("names the files a withdrawal would lose before the press", async () => {
    const app = makeApp();
    await writeSkill("tdd", "edited on disk");
    await promote(app, "tdd");
    await writeSkill("tdd", "a further edit");

    const response = await app.request("/api/harness/proposal/withdraw/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "skill", name: "tdd" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      files: ["SKILL.md"],
      effect: "replaced",
    });
  });

  it("refuses a withdrawal confirmed against another effect, changing nothing", async () => {
    const app = makeApp();
    await writeSkill("lint", "new skill");
    await promote(app, "lint");
    answer([request({ headBranch: "maestro/lint" })]);

    const response = await proposalAction(app, "withdraw", {
      name: "lint",
      number: 45,
      effect: "replaced",
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "confirmation-stale" });
    expect(await remoteBranches()).not.toBe("");
    await expect(
      access(join(stages.root, ".apm", "skills", "lint")),
    ).resolves.toBeUndefined();
    expect(stages.review.closed).toEqual([]);
  });

  it("refuses a number the fresh read no longer matches to this skill", async () => {
    const app = makeApp();
    await writeSkill("tdd", "edited on disk");
    await promote(app, "tdd");
    answer([request({ number: 44 })]);

    const response = await proposalAction(app, "withdraw", {
      name: "tdd",
      number: 45,
      effect: "replaced",
    });

    expect(response.status).toBe(409);
    expect(stages.review.closed).toEqual([]);
  });

  it("acts on no request opened from another head or into another base", async () => {
    const app = makeApp();
    await writeSkill("tdd", "edited on disk");
    await promote(app, "tdd");
    answer([
      request({ headOwner: "someone-else" }),
      request({ number: 46, headOwner: null, headRepo: null }),
      request({ number: 47, baseBranch: "release" }),
    ]);

    const response = await proposalAction(app, "withdraw", {
      name: "tdd",
      number: 45,
      effect: "replaced",
    });

    expect(await response.json()).toEqual({ error: "request-gone" });
    expect(stages.review.closed).toEqual([]);
  });

  it("acts on a teammate's request over the same branch", async () => {
    const app = makeApp();
    await writeSkill("tdd", "edited on disk");
    await promote(app, "tdd");
    answer([request({ reviewers: [{ kind: "user", login: "ada" }] })]);

    const response = await proposalAction(app, "withdraw", {
      name: "tdd",
      number: 45,
      effect: "replaced",
    });

    expect(response.status).toBe(200);
    expect(stages.review.closed).toEqual([45]);
  });
});
