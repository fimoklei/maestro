import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BASELINE,
  checkRatchet,
  countSuppressions,
} from "../../scripts/suppression-ratchet.mjs";
import { makeSourceTree, plantIn } from "../helpers/source-tree";

const script = resolve(
  import.meta.dirname,
  "../../scripts/suppression-ratchet.mjs",
);
const FILE = "packages/core/src/a.ts";

let root: string;

beforeEach(() => {
  root = makeSourceTree("suppression-ratchet");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const plant = (path: string, content: string) => plantIn(root, path, content);

function run(...args: string[]) {
  return spawnSync(process.execPath, [script, root, ...args], {
    encoding: "utf8",
  });
}

describe("suppression ratchet", () => {
  it.each([
    "// biome-ignore lint/suspicious/noExplicitAny: why\n",
    "// biome-ignore-all lint/style/noNonNullAssertion: why\n",
    "// @ts-expect-error why\n",
    "// @ts-ignore\n",
    "// @ts-nocheck\n",
    "export const a = <i>{/* biome-ignore lint/a11y/x: why */}</i>;\n",
  ])("counts %s", (source) => {
    plant("packages/web/src/a.tsx", source);

    expect(countSuppressions(root)).toEqual({ "packages/web/src/a.tsx": 1 });
  });

  it("leaves a string that names a directive alone", () => {
    plant(FILE, 'export const a = "// @ts-ignore";\n');

    expect(countSuppressions(root)).toEqual({});
  });

  it("names a file above its baseline and one below it", () => {
    plant(FILE, "// @ts-ignore\nexport const a = 1;\n");
    plant(BASELINE, `${JSON.stringify({ "tests/b.ts": 1 })}\n`);

    expect(checkRatchet(root)).toEqual([
      `${FILE}: 1 suppressed checks, baseline 0`,
      "tests/b.ts: 0 suppressed checks, baseline 1 (stale)",
    ]);
  });

  it("exits 1 on a new suppression, and --update never accepts it", () => {
    plant(FILE, "// @ts-ignore\nexport const a = 1;\n");
    plant(BASELINE, "{}\n");

    const checked = run();
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain("Fix the cause");

    expect(run("--update").status).toBe(1);
    expect(readFileSync(join(root, BASELINE), "utf8")).toBe("{}\n");
  });
});
