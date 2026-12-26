import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createVitest } from "vitest/node";
import { currentGitLaneMaxWorkers } from "../../scripts/lib/test-workers.mjs";

const resolvedLanes = async () => {
  const vitest = await createVitest({
    config: fileURLToPath(new URL("../../vitest.config.ts", import.meta.url)),
    watch: false,
  });
  try {
    return vitest.projects.map(({ name, config }) => ({
      name,
      group: config.sequence.groupOrder,
      maxWorkers: config.maxWorkers,
    }));
  } finally {
    await vitest.close();
  }
};

describe("the test lanes", () => {
  it("run git alone, in a group after the other lanes", async () => {
    const lanes = await resolvedLanes();

    expect(
      Object.fromEntries(lanes.map(({ name, group }) => [name, group])),
    ).toEqual({ core: 0, web: 0, integration: 0, git: 1 });
  });

  it("resolve one worker cap in the group they share", async () => {
    const shared = (await resolvedLanes()).filter(({ group }) => group === 0);
    const caps = new Set(shared.map(({ maxWorkers }) => maxWorkers));

    expect(caps.size, JSON.stringify(shared)).toBe(1);
  });

  it("give git its own cap, and the shared one where it has none", async () => {
    const lanes = await resolvedLanes();
    const capOf = (lane: string) =>
      lanes.find(({ name }) => name === lane)?.maxWorkers;

    expect(capOf("git")).toBe(currentGitLaneMaxWorkers() ?? capOf("core"));
  });
});
