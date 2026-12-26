import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const { scripts } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { scripts: Record<string, string> };

it("starts knip only through the script that keeps its memory small", () => {
  const steps = Object.values(scripts).flatMap((line) => line.split(" && "));
  const knipSteps = steps.filter((step) => step.includes("knip"));

  expect(knipSteps).toHaveLength(2);
  for (const step of knipSteps) {
    expect(step).toMatch(/^node scripts\/knip\.mjs/);
  }
});
