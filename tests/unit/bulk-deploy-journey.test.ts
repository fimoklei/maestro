// The whole bulk-deploy chain over the production composition (#1039). Only
// apm and the inventory clone's git are faked.
import type { BulkDeployReport } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { deployOne } from "../helpers/deploy-one";
import { deployWorld, HOME } from "../helpers/deploy-world";

const SKILLS = ["tdd", "review", "docs"];

describe("bulk deploy journey", () => {
  it("installs the clean names at once and deploys the held one once its folder is renamed", async () => {
    const w = deployWorld({ released: SKILLS });
    w.disk.write(`${HOME}/.claude/skills/docs/SKILL.md`, "hand-written\n");

    const bulk = await w.post("/api/deploy/bulk", {
      names: SKILLS,
      target: { kind: "global" },
    });
    const report = (await bulk.json()) as BulkDeployReport;

    expect(report.deployed).toEqual([
      { name: "tdd", version: "v0.5.1" },
      { name: "review", version: "v0.5.1" },
    ]);
    expect(report.attention).toEqual([]);
    expect(report.failed).toEqual([
      {
        error: "hand-made-skill-folder",
        names: ["docs"],
        handMade: [`${HOME}/.claude/skills/docs`],
      },
    ]);
    expect(w.installs.map((install) => install.skills)).toEqual([
      ["tdd", "review"],
    ]);

    w.disk.remove(`${HOME}/.claude/skills/docs`);
    w.disk.write(`${HOME}/.claude/skills/my-docs/SKILL.md`, "hand-written\n");
    const single = await deployOne(w, {
      name: "docs",
      target: { kind: "global" },
    });
    expect(single.refused).toBeNull();

    const state = await w.app.request("/api/deploy-state/global");
    const { primitives } = (await state.json()) as {
      primitives: { name: string; version: string }[];
    };
    const names = new Set(primitives.map((p) => `${p.name}@${p.version}`));
    expect([...names].sort()).toEqual([
      "docs@v0.5.1",
      "review@v0.5.1",
      "tdd@v0.5.1",
    ]);
  });
});
