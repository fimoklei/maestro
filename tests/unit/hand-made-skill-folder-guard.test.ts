import type { DeployTarget } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { deployWorld, HOME, lockfilePath } from "../helpers/deploy-world";

const REPO = "/work/app";
const repo: DeployTarget = { kind: "repo", repoPath: REPO };
const global: DeployTarget = { kind: "global" };

const cases = [
  { label: "a consuming repo", target: repo, root: REPO },
  { label: "Global", target: global, root: HOME },
] as const;

async function worldWith(target: DeployTarget, root: string) {
  const w = deployWorld({ released: ["tdd", "grill", "caveman"] });
  await w.register(REPO);
  const deployed = await w.post("/api/deploy/bulk", {
    names: ["tdd", "grill"],
    target,
  });
  expect(deployed.status).toBe(200);
  expect(await deployed.json()).toMatchObject({ failed: [], attention: [] });
  const lock = lockfilePath(target);
  w.disk.write(
    lock,
    (w.disk.read(lock)?.toString("utf8") ?? "")
      .split("\n")
      .filter((line) => !line.includes(".agents/skills/tdd/"))
      .join("\n"),
  );
  w.disk.remove(`${root}/.agents/skills/tdd`);
  const handMake = (folder: string) =>
    w.disk.write(`${root}/${folder}/SKILL.md`, "local\n");
  const writes = () => w.installs.length + w.uninstalls.length;
  return { ...w, handMake, writes };
}

const refusal = (...folders: string[]) => ({
  error: "hand-made-skill-folder",
  handMade: folders,
});

describe.each(cases)(
  "a hand-made skill folder in $label",
  ({ target, root }) => {
    const tddCodex = `${root}/.agents/skills/tdd`;

    it("refuses Deploy before apm runs, naming every hand-made folder", async () => {
      const w = await worldWith(target, root);
      w.handMake(".agents/skills/tdd");
      w.handMake(".claude/skills/caveman");
      const before = w.writes();

      const res = await w.post("/api/deploy", {
        type: "skill",
        name: "caveman",
        target,
      });

      expect(res.status).toBe(409);
      expect(await res.json()).toEqual(
        refusal(tddCodex, `${root}/.claude/skills/caveman`),
      );
      expect(w.writes()).toBe(before);
    });

    it("refuses Update before apm runs, naming the folder", async () => {
      const w = await worldWith(target, root);
      w.handMake(".agents/skills/tdd");
      const before = w.writes();

      const res = await w.post("/api/deploy/update/preflight", { target });

      expect(res.status).toBe(409);
      expect(await res.json()).toEqual(refusal(tddCodex));
      expect(w.writes()).toBe(before);
    });

    it("refuses a Remove that re-installs a name with a hand-made folder", async () => {
      const w = await worldWith(target, root);
      w.handMake(".agents/skills/tdd");
      const before = w.writes();

      const res = await w.post("/api/deploy/remove", {
        type: "skill",
        name: "grill",
        target,
      });

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject(refusal(tddCodex));
      expect(w.writes()).toBe(before);
    });

    it("removes a skill whose own name has a hand-made folder and leaves that folder", async () => {
      const w = await worldWith(target, root);
      w.handMake(".agents/skills/tdd");
      const preflight = await w.post("/api/deploy/remove/preflight", {
        type: "skill",
        name: "tdd",
        target,
      });
      const { receipt } = (await preflight.json()) as { receipt: string };

      const res = await w.post("/api/deploy/remove", {
        type: "skill",
        name: "tdd",
        target,
        confirmedRemovalReceipt: receipt,
      });

      expect(res.status).toBe(200);
      expect(w.disk.read(`${tddCodex}/SKILL.md`)?.toString("utf8")).toBe(
        "local\n",
      );
    });

    it("refuses Retry before apm runs, naming the folder", async () => {
      const w = await worldWith(target, root);
      w.answers.installRefusal = { ok: false, reason: "failed" };
      const failed = await w.post("/api/deploy", {
        type: "skill",
        name: "caveman",
        target,
      });
      expect(failed.status).toBe(502);
      w.answers.installRefusal = null;
      w.handMake(".agents/skills/tdd");
      const before = w.writes();

      const res = await w.post("/api/deploy/retry", { target });

      expect(res.status).toBe(409);
      expect(await res.json()).toEqual(refusal(tddCodex));
      expect(w.writes()).toBe(before);
    });

    it("names a folder made between the check and the install from its own re-check", async () => {
      const w = await worldWith(target, root);
      w.answers.deploySkill = async () => {
        w.handMake(".claude/skills/caveman");
        return { ok: false, reason: "unmanaged-conflict" };
      };

      const res = await w.post("/api/deploy", {
        type: "skill",
        name: "caveman",
        target,
      });

      expect(res.status).toBe(409);
      expect(await res.json()).toEqual(
        refusal(`${root}/.claude/skills/caveman`),
      );
    });
  },
);
