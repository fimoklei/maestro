import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import type { TestSpecification, Vitest } from "vitest/node";
import { TimedShardSequencer } from "../../scripts/lib/timed-shard-sequencer.mjs";
import secondsByFile from "../git/file-times.json" with { type: "json" };

const byTime = Object.entries(secondsByFile).sort((a, b) => b[1] - a[1]);
const [slow] = byTime[0] as [string, number];
const [fast] = byTime.at(-1) as [string, number];

it("starts the slowest git test file first where no earlier run is known", async () => {
  const folder = mkdtempSync(join(tmpdir(), "maestro-sequencer-"));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  writeFileSync(join(folder, slow), "small");
  writeFileSync(join(folder, fast), "the larger file of the two");
  const project = {
    name: "git",
    config: { sequence: { groupOrder: 1 }, isolate: true },
  };
  const spec = (name: string) =>
    ({ moduleId: join(folder, name), project }) as unknown as TestSpecification;
  const sequencer = new TimedShardSequencer({
    cache: { getTestSpecificationResult: () => undefined },
  } as unknown as Vitest);

  const order = await sequencer.sort([spec(fast), spec(slow)]);

  expect(order.map(({ moduleId }) => moduleId)).toEqual([
    join(folder, slow),
    join(folder, fast),
  ]);
});
