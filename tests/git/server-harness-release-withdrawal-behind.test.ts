import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { git, type HarnessStagesApp, rowsOf } from "../helpers/harness-stages";
import { preparedTree } from "../helpers/prepared-tree";
import { useReleaseWithdrawal } from "../helpers/release-withdrawal";

describe("Withdraw from release over HTTP", { timeout: 40_000 }, () => {
  const { stages, post, confirmationOf, skillText, remoteSkill } =
    useReleaseWithdrawal();
  const { writeSkill, makeApp, refresh } = stages;

  describe("on a clone behind the default branch", () => {
    let teammate = "";

    const prepare = preparedTree();

    beforeEach(async () => {
      teammate = stages.teammatePath;
      await prepare(stages.base, async () => {
        await stages.cloneTeammate();
      });
    });

    const pushFromTeammate = async (name: string, body: string) => {
      await git(teammate, "pull", "-q", "origin", "main");
      await mkdir(join(teammate, ".apm", "skills", name), {
        recursive: true,
      });
      await writeFile(
        join(teammate, ".apm", "skills", name, "SKILL.md"),
        `---\ndescription: ${body}\n---\n`,
      );
      await git(teammate, "add", "-A");
      await git(teammate, "commit", "-qm", `merge ${name}`);
      await git(teammate, "push", "-q", "origin", "HEAD:main");
    };

    const withdrawTdd = async (app: HarnessStagesApp) =>
      post(app, "/api/harness/release/withdraw", {
        name: "tdd",
        confirmation: await confirmationOf(
          await post(app, "/api/harness/release/withdraw/check", {
            name: "tdd",
          }),
        ),
      });

    it("withdraws while the clone lacks the merge, and the author's copy survives the next pull", async () => {
      const app = makeApp();
      await writeSkill("tdd", "merged after the release");
      await pushFromTeammate("tdd", "merged after the release");
      await refresh(app);

      const response = await withdrawTdd(app);

      expect(response.status).toBe(200);
      expect(await remoteSkill()).toContain("as published");
      const after = await refresh(app);
      expect(
        rowsOf(after.stages.proposal).map((row) => [row.name, row.status]),
      ).toEqual([["tdd", "not-yet-proposed"]]);
      expect(rowsOf(after.stages.release)).toEqual([]);
      await git(stages.root, "pull", "-q", "--ff-only", "origin", "main");
      expect(await skillText()).toContain("merged after the release");
    });

    it("refuses while the clone already holds the merged change, and pushes nothing", async () => {
      const app = makeApp();
      await pushFromTeammate("tdd", "merged after the release");
      await git(stages.root, "pull", "-q", "--ff-only", "origin", "main");
      await pushFromTeammate("grill", "a teammate's skill");
      await refresh(app);

      const response = await withdrawTdd(app);

      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "clone-not-current" });
      expect(await remoteSkill()).toContain("merged after the release");
    });
  });
});
