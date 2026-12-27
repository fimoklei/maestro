import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { LINT_STEPS } from "../../scripts/lint.mjs";

const { scripts } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { scripts: Record<string, string> };

it("starts knip only through the script that keeps its memory small", () => {
  const packageSteps = Object.values(scripts).flatMap((line) =>
    line.split(" && "),
  );
  const lintSteps = LINT_STEPS.map(({ args }) => `node ${args.join(" ")}`);
  const knipSteps = [...packageSteps, ...lintSteps].filter((step) =>
    step.includes("knip"),
  );

  expect(knipSteps).toHaveLength(2);
  for (const step of knipSteps) {
    expect(step).toMatch(/^node scripts\/knip\.mjs/);
  }
});

it("lints through the script that holds the steps", () => {
  expect(scripts.lint).toBe("node scripts/lint.mjs");
});
