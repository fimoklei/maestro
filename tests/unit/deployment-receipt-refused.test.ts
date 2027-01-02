import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DeployTarget, WriteReport } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { ApmCliDriver } from "../../packages/core/src/deploy/apm-cli-driver";
import { deployWorld } from "../helpers/deploy-world";

const REPO = "/work/app";

const captured = (name: string) =>
  readFileSync(join(import.meta.dirname, "../fixtures", name), "utf8");

const cases: { label: string; target: DeployTarget; output: string }[] = [
  {
    label: "a consuming repo",
    target: { kind: "repo", repoPath: REPO },
    output: captured("apm-install-receipt-refused-repo.txt"),
  },
  {
    label: "Global",
    target: { kind: "global" },
    output: captured("apm-install-receipt-refused-global.txt"),
  },
];

const fileIn = (output: string) => /[0-9a-f]{64}\.json/.exec(output)?.[0];

const refusedInstall = (stderr: string) => {
  const driver = new ApmCliDriver({
    run: async () => {
      throw Object.assign(new Error("Command failed: apm install"), {
        code: 1,
        stdout: "",
        stderr,
      });
    },
    prepareGlobalCwd: async () => "/scratch",
  });
  return (input: Parameters<ApmCliDriver["deploySkill"]>[0]) =>
    driver.deploySkill(input);
};

async function deployedWorld(target: DeployTarget) {
  const w = deployWorld({ released: ["tdd", "grill", "docs"] });
  w.answers.releasedFiles = "as-installed";
  await w.register(REPO);
  const deployed = await w.post("/api/deploy/bulk", {
    names: ["tdd", "grill"],
    target,
  });
  expect(await deployed.json()).toMatchObject({ failed: [], attention: [] });
  return {
    ...w,
    releaseSameContent: () => {
      w.harness.tags = [
        ...(w.harness.tags ?? []),
        { name: "v0.5.2", commit: "released" },
      ];
    },
    update: async () => {
      const preflight = await w.post("/api/deploy/update/preflight", {
        target,
      });
      const { preview } = (await preflight.json()) as {
        preview: { token: string };
      };
      return w.post("/api/deploy/update", { target, token: preview.token });
    },
    retry: () => w.post("/api/deploy/retry", { target }),
    remove: async (name: string) => {
      const body = { type: "skill", name, target };
      const preflight = await w.post("/api/deploy/remove/preflight", body);
      const { receipt } = (await preflight.json()) as { receipt: string };
      return w.post("/api/deploy/remove/bulk", {
        type: "skill",
        name,
        targets: [{ target, confirmedRemovalReceipt: receipt }],
      });
    },
  };
}

const statesOf = (report: WriteReport) => [
  ...new Set(
    report.places.flatMap((place) => place.skills.map((skill) => skill.state)),
  ),
];

describe.each(cases)(
  "a deployment receipt apm refuses, on $label",
  ({ target, output }) => {
    const refused = {
      error: "deployment-receipt-refused",
      deploymentReceipt: fileIn(output),
    };

    it("is the cause of a failed update and of its retry", async () => {
      const w = await deployedWorld(target);
      w.releaseSameContent();
      w.answers.deploySkill = refusedInstall(output);

      const updated = await w.update();
      const retried = await w.retry();

      expect(updated.status).toBe(409);
      expect(await updated.json()).toEqual({
        ...refused,
        report: expect.anything(),
      });
      expect(retried.status).toBe(409);
      expect(await retried.json()).toEqual(refused);
    });

    it("is the cause of a failed deploy", async () => {
      const w = await deployedWorld(target);
      w.answers.deploySkill = refusedInstall(output);

      const one = await w.post("/api/deploy", {
        type: "skill",
        name: "docs",
        target,
      });

      expect(one.status).toBe(409);
      expect(await one.json()).toMatchObject(refused);
    });

    it("is the one cause of every skill in a failed bulk deploy", async () => {
      const w = await deployedWorld(target);
      w.answers.deploySkill = refusedInstall(output);

      const res = await w.post("/api/deploy/bulk", { names: ["docs"], target });

      expect(await res.json()).toMatchObject({
        deployed: [],
        failed: [{ ...refused, names: ["docs"] }],
      });
    });

    it("is the cause of a failed removal that reinstalls the other skills", async () => {
      const w = await deployedWorld(target);
      w.answers.deploySkill = refusedInstall(output);

      const res = await w.remove("grill");

      const { error, ...file } = refused;
      expect(await res.json()).toMatchObject({
        removed: [],
        failed: [{ target, reason: error, ...file }],
      });
    });

    it("keeps every other word of apm's output from the browser", async () => {
      const w = await deployedWorld(target);
      w.releaseSameContent();
      w.answers.deploySkill = refusedInstall(
        output.replace(/[0-9a-f]{64}\.json/g, "ghp_secret.json"),
      );

      const updated = await (await w.update()).text();
      const retried = await (await w.retry()).text();

      for (const body of [updated, retried]) {
        expect(body).toContain("deployment-receipt-refused");
        expect(body).not.toMatch(
          /ghp_secret|deployment-receipts|Users|evidence/,
        );
      }
    });
  },
);

describe.each(cases)(
  "a failed update to a release with the same content, on $label",
  ({ target }) => {
    it("claims no skill at a release the lockfile doesn't record", async () => {
      const w = await deployedWorld(target);
      w.releaseSameContent();
      w.answers.installRefusal = { ok: false, reason: "failed" };

      const body = (await (await w.update()).json()) as {
        error: string;
        report: WriteReport;
      };

      expect(body.error).toBe("update-failed");
      expect(statesOf(body.report)).toEqual(["not-updated"]);
    });
  },
);
