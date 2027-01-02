import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isShippedSource } from "../../scripts/lib/shipped-source.mjs";

describe("a source file that ships", () => {
  it.each(["src/app.tsx", "src/skills/skills-band.ts", "src/ui/fit-band.ts"])(
    "includes %s",
    (file) => {
      expect(isShippedSource(file)).toBe(true);
    },
  );

  it.each([
    "src/app.test.tsx",
    "src/app.stories.tsx",
    "src/skills/server-test-helpers.ts",
    "src/test-utils.tsx",
    "src/harness/stage-row-fixture.ts",
    "src/vite-env.d.ts",
    "src/styles.css",
  ])("leaves out %s", (file) => {
    expect(isShippedSource(file)).toBe(false);
  });

  it.each([
    "copy-guard",
    "copy-literal-ratchet",
    "copy-separator-ratchet",
    "design-guard",
  ])("is decided in one place for %s", (script) => {
    const text = readFileSync(`scripts/${script}.mjs`, "utf8");

    expect(text).toContain("isShippedSource");
    expect(text).not.toContain("test-helpers|");
  });
});
