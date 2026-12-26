import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { HarnessGitAdapter, ReleasedContentReader } from "@maestro/core";
import { describe, expect, it } from "vitest";
import {
  git,
  type HarnessStagesApp,
  request,
  rowsOf,
  useHarnessStages,
} from "../helpers/harness-stages";

describe("harness stages over HTTP", { timeout: 40_000 }, () => {
  const stages = useHarnessStages();
  const {
    writeSkill,
    makeApp,
    refresh,
    promote,
    proposalAction,
    branchTree,
    answer,
  } = stages;

  // A deletion takes the same stages as a change, with no shortcut past review (#847).
  describe("a deletion through the journey", () => {
    const deletion = (
      app: HarnessStagesApp,
      name: string,
      seenRemoteTree: string,
    ) =>
      app.request("/api/harness/promote/deletion", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "skill", name, seenRemoteTree }),
      });

    const primitiveNames = async (app: HarnessStagesApp): Promise<string[]> => {
      const body = (await (
        await app.request("/api/inventory/primitives")
      ).json()) as { primitives: { name: string }[] };
      return body.primitives.map((each) => each.name);
    };

    // Local HEAD still tracks it, which makes this a deletion.
    const deleteOnDisk = async (name: string) =>
      await rm(join(stages.root, ".apm", "skills", name), {
        recursive: true,
        force: true,
      });

    const proposeDeletion = async (app: HarnessStagesApp) => {
      await deleteOnDisk("tdd");
      const before = await refresh(app);
      const [proposed] = rowsOf(before.stages.proposal);
      const response = await deletion(app, "tdd", proposed?.remoteTree ?? "");
      expect(response.status).toBe(200);
      answer([request()]);
      return proposed;
    };

    it("moves a local deletion into review as a deletion of its own", async () => {
      const app = makeApp();

      const proposed = await proposeDeletion(app);

      expect(proposed).toMatchObject({
        status: "not-yet-proposed",
        change: "deletion",
      });
      expect(stages.review.created).toEqual([
        {
          head: "maestro/tdd",
          base: "main",
          title: "Delete skill: tdd",
          body: "Deletes tdd from the Harness. Targets keep the skill until each one runs Update target after the next release.",
        },
      ]);
      const state = await refresh(app);
      expect(rowsOf(state.stages.proposal)).toEqual([]);
      expect(rowsOf(state.stages.review)).toMatchObject([
        { name: "tdd", status: "waiting-for-review", change: "deletion" },
      ]);
    });

    it("titles Create pull request on a pushed deletion branch Delete skill", async () => {
      const app = makeApp();
      await proposeDeletion(app);
      answer([]);
      stages.review.created.length = 0;

      const response = await proposalAction(app, "create", { name: "tdd" });

      expect(response.status).toBe(200);
      expect(stages.review.created).toMatchObject([
        { head: "maestro/tdd", title: "Delete skill: tdd" },
      ]);
    });

    it("retitles the open change request the deletion is pushed onto", async () => {
      const app = makeApp();
      answer([request({ title: "Promote skill: tdd (v2)" })]);

      await proposeDeletion(app);

      expect(stages.review.created).toEqual([]);
      expect(stages.review.edited).toEqual([
        { number: 45, title: "Delete skill: tdd" },
      ]);
    });

    it("sends a restored skill to the same proposal through Update proposal", async () => {
      const app = makeApp();
      await proposeDeletion(app);
      stages.review.created.length = 0;
      await writeSkill("tdd", "as published");

      const waiting = await refresh(app);
      expect(rowsOf(waiting.stages.proposal)).toMatchObject([
        { name: "tdd", status: "new-local-work", change: "edit" },
      ]);

      expect((await promote(app, "tdd")).status).toBe(200);

      expect(stages.review.created).toEqual([]);
      const state = await refresh(app);
      expect(rowsOf(state.stages.proposal)).toEqual([]);
      expect(rowsOf(state.stages.review)).toMatchObject([
        { name: "tdd", status: "waiting-for-review", change: "edit" },
      ]);
    });

    it("withdraws a deletion proposal the way it withdraws a change", async () => {
      const app = makeApp();
      await proposeDeletion(app);

      const response = await proposalAction(app, "withdraw", {
        name: "tdd",
        number: 45,
        effect: "put-back",
      });

      expect(response.status).toBe(200);
      expect(stages.review.closed).toEqual([45]);
      // Withdrawing gives the deletion up: the branch goes, the skill returns (#1638).
      await expect(branchTree("tdd")).rejects.toThrow();
      await expect(
        access(join(stages.root, ".apm", "skills", "tdd", "SKILL.md")),
      ).resolves.toBeUndefined();
    });

    it("blocks a deletion where two requests match the branch", async () => {
      const app = makeApp();
      await deleteOnDisk("tdd");
      const before = await refresh(app);
      answer([request({ number: 41 }), request({ number: 44 })]);

      const response = await deletion(
        app,
        "tdd",
        rowsOf(before.stages.proposal)[0]?.remoteTree ?? "",
      );

      expect(await response.json()).toEqual({ error: "extra-requests" });
      expect(stages.review.created).toEqual([]);
    });

    it("drops the Inventory row once the deletion is released, leaving deployed copies alone", async () => {
      const app = makeApp();
      const consumer = join(stages.base, "consumer");
      const deployed = join(consumer, ".claude", "skills", "tdd", "SKILL.md");
      await mkdir(join(consumer, ".claude", "skills", "tdd"), {
        recursive: true,
      });
      await mkdir(join(consumer, ".git"));
      await writeFile(deployed, "deployed copy\n", "utf8");
      expect(
        (
          await app.request("/api/registry/repos", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ path: consumer }),
          })
        ).status,
      ).toBe(201);
      expect(await primitiveNames(app)).toEqual(["tdd"]);

      await deleteOnDisk("tdd");
      await git(stages.root, "add", "-A");
      await git(stages.root, "commit", "-m", "delete tdd");
      await git(stages.root, "push", "origin", "HEAD:main");
      await new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }).fetch(stages.root);

      const merged = await refresh(app);
      expect(rowsOf(merged.stages.release)).toMatchObject([
        { name: "tdd", status: "not-yet-released", change: "deletion" },
      ]);
      // Merged is not released.
      expect(await primitiveNames(app)).toEqual(["tdd"]);

      await git(stages.root, "tag", "v0.2.0");
      await git(stages.root, "push", "--tags", "origin", "HEAD:main");
      await new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }).fetch(stages.root);

      const released = await refresh(app);
      expect(await primitiveNames(app)).toEqual([]);
      expect(rowsOf(released.stages.release)).toEqual([]);
      await expect(readFile(deployed, "utf8")).resolves.toBe("deployed copy\n");
    });
  });
});
