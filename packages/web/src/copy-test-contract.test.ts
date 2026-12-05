import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = import.meta.dirname;

const UNPINNED_YET = [
  "deploy-state/hand-made-notice-copy.ts",
  "deploy-state/linked-notice-copy.ts",
  "harness/import-notice-copy.ts",
  "harness/local-deletion-copy.ts",
  "harness/release-withdrawal-notice-copy.ts",
  "harness/withdraw-notice-copy.ts",
  "ui/category-menu-copy.ts",
  "ui/github-link-copy.ts",
  "ui/view-options-copy.ts",
];

const copyModules = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .map((file) => file.split("\\").join("/"))
  .filter((file) => /-copy[^/]*\.ts$/.test(file) && !file.endsWith(".test.ts"))
  .sort();

const hasSiblingTest = (file: string) =>
  existsSync(join(SRC, file.replace(/\.ts$/, ".test.ts")));

describe("copy test contract", () => {
  it("pins every copy module's sentences in a sibling test", () => {
    expect(
      copyModules.filter(
        (file) => !hasSiblingTest(file) && !UNPINNED_YET.includes(file),
      ),
    ).toEqual([]);
  });

  it("drops a module from the unpinned list once it has its test", () => {
    expect(
      UNPINNED_YET.filter(
        (file) => !copyModules.includes(file) || hasSiblingTest(file),
      ),
    ).toEqual([]);
  });
});
