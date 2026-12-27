import { describe, expect, it } from "vitest";
import { sourceScanTests } from "../../scripts/lib/source-scan-tests.mjs";

const SCAN = {
  path: "packages/web/src/styles/style-rules.test.ts",
  text: 'readdirSync(SRC_DIR, { recursive: true, encoding: "utf8" })',
};
const PLAIN = {
  path: "packages/web/src/ui/sub-list-row.test.tsx",
  text: 'import { SubListRow } from "./sub-list-row";',
};

describe("sourceScanTests", () => {
  it("adds a test that reads its package's source when that source changed", () => {
    expect(
      sourceScanTests(["packages/web/src/ui/sub-list-row.tsx"], [SCAN, PLAIN]),
    ).toEqual([SCAN.path]);
  });

  it("adds a test that lists its package's source through the shared helper", () => {
    const helperScan = {
      path: "packages/web/src/focus-contract.test.ts",
      text: "const files = sourceFileNames(SRC).filter(isProduct);",
    };
    expect(
      sourceScanTests(
        ["packages/web/src/ui/sub-list-row.tsx"],
        [helperScan, PLAIN],
      ),
    ).toEqual([helperScan.path]);
  });

  it("adds nothing for a change outside the scanned package", () => {
    expect(
      sourceScanTests(["packages/core/src/drift.ts", "README.md"], [SCAN]),
    ).toEqual([]);
  });

  it("adds a test that names a changed file's path in a string", () => {
    const reader = {
      path: "tests/unit/ci-workflow.test.ts",
      text: 'const workflow = readFileSync(".github/workflows/ci.yml", "utf8");',
    };
    expect(
      sourceScanTests([".github/workflows/ci.yml"], [reader, PLAIN]),
    ).toEqual([reader.path]);
  });

  it("adds nothing for a test that names a longer path ending in the changed one", () => {
    const reader = {
      path: "tests/unit/renovate.test.ts",
      text: 'readFileSync("packages/web/renovate.json", "utf8")',
    };
    expect(sourceScanTests(["renovate.json"], [reader])).toEqual([]);
  });

  it("adds nothing when no test reads source from disk", () => {
    expect(
      sourceScanTests(["packages/web/src/ui/sub-list-row.tsx"], [PLAIN]),
    ).toEqual([]);
  });
});
