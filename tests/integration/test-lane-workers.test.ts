import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createVitest } from "vitest/node";
import { currentMaxWorkers } from "../../scripts/lib/test-workers.mjs";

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

  it("resolve the one worker cap of this computer in every lane", async () => {
    const lanes = await resolvedLanes();
    const caps = new Set(lanes.map(({ maxWorkers }) => maxWorkers));

    expect(caps.size, JSON.stringify(lanes)).toBe(1);
    expect([...caps][0]).toBe(currentMaxWorkers() ?? lanes[0]?.maxWorkers);
  });
});
