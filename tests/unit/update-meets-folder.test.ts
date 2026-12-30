import type { DeployTarget } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { deployWorld, HOME, lockfilePath } from "../helpers/deploy-world";

const REPO = "/work/app";

const cases: { label: string; target: DeployTarget; root: string }[] = [
  {
    label: "a consuming repo",
    target: { kind: "repo", repoPath: REPO },
    root: REPO,
  },
  { label: "Global", target: { kind: "global" }, root: HOME },
];

async function deployedWorld(target: DeployTarget) {
  const w = deployWorld({ released: ["tdd", "grill"] });
  await w.register(REPO);
  const deployed = await w.post("/api/deploy/bulk", {
    names: ["tdd", "grill"],
    target,
  });
  expect(await deployed.json()).toMatchObject({ failed: [], attention: [] });
  const update = async () => {
    const preflight = await w.post("/api/deploy/update/preflight", { target });
    const { preview } = (await preflight.json()) as {
      preview: { token: string };
    };
    return w.post("/api/deploy/update", { target, token: preview.token });
  };
  const retry = () => w.post("/api/deploy/retry", { target });
  return { ...w, update, retry };
}

describe.each(cases)(
  "a folder apm meets after the check, in $label",
  ({ target, root }) => {
    const folder = `${root}/.claude/skills/grill`;

    const refusedForLink = async () => ({
      ok: false as const,
      reason: "destination-symlinked" as const,
    });
    const link = (w: Awaited<ReturnType<typeof deployedWorld>>) => async () => {
      w.disk.remove(folder);
      w.disk.symlink(folder, "/elsewhere/grill");
      return refusedForLink();
    };

    it("names the linked folder beside the report of an update", async () => {
      const w = await deployedWorld(target);
      w.answers.deploySkill = link(w);

      const res = await w.update();

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({
        error: "destination-symlinked",
        linked: { kind: "skill-folder", path: folder },
        report: { places: expect.any(Array) },
      });
    });

    it("names the linked folder a retry meets", async () => {
      const w = await deployedWorld(target);
      w.answers.deploySkill = refusedForLink;
      await w.update();
      w.answers.deploySkill = link(w);

      const res = await w.retry();

      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({
        error: "destination-symlinked",
        linked: { kind: "skill-folder", path: folder },
      });
    });

    it("gives no path when no folder is a link any more", async () => {
      const w = await deployedWorld(target);
      w.answers.deploySkill = refusedForLink;

      const updated = await (await w.update()).json();
      const retried = await (await w.retry()).json();

      expect(updated).toMatchObject({ error: "destination-symlinked" });
      expect(updated).not.toHaveProperty("linked");
      expect(retried).toEqual({ error: "destination-symlinked" });
    });

    it("names the hand-made folder beside the report of an update", async () => {
      const w = await deployedWorld(target);
      w.harness.tags = [
        ...(w.harness.tags ?? []),
        { name: "v0.5.2", commit: "released" },
      ];
      w.answers.deploySkill = async () => {
        const lock = lockfilePath(target);
        w.disk.write(
          lock,
          (w.disk.read(lock)?.toString("utf8") ?? "")
            .split("\n")
            .filter((line) => !line.includes(".claude/skills/grill/"))
            .join("\n"),
        );
        return { ok: false, reason: "unmanaged-conflict" };
      };

      const res = await w.update();

      expect(res.status).toBe(409);
      expect(await res.json()).toMatchObject({
        error: "hand-made-skill-folder",
        handMade: [folder],
        report: { places: expect.any(Array) },
      });
    });
  },
);
