import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BASELINE,
  checkRatchet,
  retypedSentences,
} from "../../scripts/copy-catalogue-ratchet.mjs";
import { makeSourceTree, plantIn } from "../helpers/source-tree";

const ratchet = resolve(
  import.meta.dirname,
  "../../scripts/copy-catalogue-ratchet.mjs",
);

let root: string;

beforeEach(() => {
  root = makeSourceTree("copy-catalogue-ratchet");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const plant = (path: string, content: string) => plantIn(root, path, content);

function baseline(counts: Record<string, number>): void {
  plant(BASELINE, `${JSON.stringify(counts, null, 2)}\n`);
}

function run(...args: string[]) {
  return spawnSync(process.execPath, [ratchet, root, ...args], {
    encoding: "utf8",
  });
}

const CATALOGUE = "packages/web/src/harness/withdraw-copy.copy.md";
const SIBLING = "packages/web/src/harness/withdraw-copy.test.ts";
const FLOW = "packages/web/src/harness/withdraw-flow.test.tsx";

function plantCatalogue(): void {
  plant(
    CATALOGUE,
    [
      "# harness/withdraw-copy.ts",
      "",
      "## Title",
      "",
      "Withdraw proposal",
      "",
      "## Intro",
      "",
      "Your skill folder is deleted. Copy your work first.",
      "",
      "## Failed",
      "",
      "- Heading: Couldn't withdraw",
      "- Body: Nothing was withdrawn. Select Re-read Harness.",
      "- Detail: GitHub changed after this confirmation.",
      "- Items:",
      "  - The folder pr-review is open in another tool.",
      "",
    ].join("\n"),
  );
}

describe("copy catalogue ratchet", () => {
  it("names each test line that spells out a catalogue sentence", () => {
    plantCatalogue();
    plant(
      FLOW,
      [
        'import { it } from "vitest";',
        'it("shows the intro", () => {',
        '  screen.getByText("Your skill folder is deleted. Copy your work first.");',
        '  screen.getByText("Nothing was withdrawn. Select Re-read Harness.");',
        "});",
        "const detail = 'GitHub changed after this confirmation.';",
        'const item = "The folder pr-review is open in another tool.";',
        "",
      ].join("\n"),
    );

    expect(retypedSentences(root)).toEqual([
      { file: FLOW, line: 3, sentence: "Your skill folder is deleted." },
      { file: FLOW, line: 3, sentence: "Copy your work first." },
      { file: FLOW, line: 4, sentence: "Nothing was withdrawn." },
      { file: FLOW, line: 4, sentence: "Select Re-read Harness." },
      {
        file: FLOW,
        line: 6,
        sentence: "GitHub changed after this confirmation.",
      },
      {
        file: FLOW,
        line: 7,
        sentence: "The folder pr-review is open in another tool.",
      },
    ]);
  });

  it("leaves the module's own sibling test free to pin its sentences", () => {
    plantCatalogue();
    plant(SIBLING, 'expect(intro).toBe("Copy your work first.");\n');

    expect(retypedSentences(root)).toEqual([]);
  });

  it("finds a sentence of a few letters", () => {
    plant(CATALOGUE, "## Done\n\nGo on.\n");
    plant(FLOW, 'see("Go on.");\n');

    expect(retypedSentences(root)).toEqual([
      { file: FLOW, line: 1, sentence: "Go on." },
    ]);
  });

  it("reads a label without an ending stop as no sentence", () => {
    plantCatalogue();
    plant(
      "tests/integration/withdraw.test.ts",
      'click("Withdraw proposal"); see("Couldn\'t withdraw");\n',
    );

    expect(retypedSentences(root)).toEqual([]);
  });

  it("checks test files only", () => {
    plantCatalogue();
    plant(
      "packages/web/src/harness/withdraw-dialog.tsx",
      'const text = "Copy your work first.";\n',
    );

    expect(retypedSentences(root)).toEqual([]);
  });

  it("finds a retyped sentence in a test under tests/", () => {
    plantCatalogue();
    plant(
      "tests/integration/withdraw.test.ts",
      'see("Copy your work first.");\n',
    );

    expect(retypedSentences(root)).toEqual([
      {
        file: "tests/integration/withdraw.test.ts",
        line: 1,
        sentence: "Copy your work first.",
      },
    ]);
  });

  it("passes a tree that matches its baseline", () => {
    plantCatalogue();
    plant(FLOW, 'see("Copy your work first.");\n');
    baseline({ [FLOW]: 1 });

    expect(checkRatchet(root)).toEqual([]);
  });

  it("fails a file above its baseline and names each copy with its line", () => {
    plantCatalogue();
    plant(
      FLOW,
      'see("Copy your work first.");\nsee("Nothing was withdrawn.");\n',
    );
    baseline({ [FLOW]: 1 });

    expect(checkRatchet(root)).toEqual([
      `${FLOW}: 2 catalogue sentences, baseline 1`,
      `${FLOW}:1: Copy your work first.`,
      `${FLOW}:2: Nothing was withdrawn.`,
    ]);
  });

  it("fails a baseline that is higher than the file, so a drop is locked in", () => {
    plantCatalogue();
    plant(FLOW, 'see("Copy your work first.");\n');
    baseline({ [FLOW]: 2, "tests/gone.test.ts": 1 });

    expect(checkRatchet(root)).toEqual([
      `${FLOW}: 1 catalogue sentences, baseline 2 (stale)`,
      "tests/gone.test.ts: 0 catalogue sentences, baseline 1 (stale)",
    ]);
  });

  it("exits 1 and prints the file and line of a new copy", () => {
    plantCatalogue();
    plant(FLOW, 'see("Copy your work first.");\n');
    baseline({});

    const result = run();

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`${FLOW}:1: Copy your work first.`);
  });

  it("--update lowers the baseline and refuses to raise it", () => {
    plantCatalogue();
    plant(FLOW, 'see("Copy your work first.");\n');
    baseline({ [FLOW]: 3 });

    expect(run("--update").status).toBe(0);
    expect(JSON.parse(readFileSync(join(root, BASELINE), "utf8"))).toEqual({
      [FLOW]: 1,
    });
    expect(run().status).toBe(0);

    plant(
      FLOW,
      'see("Copy your work first.");\nsee("Nothing was withdrawn.");\n',
    );
    expect(run("--update").status).toBe(1);
    expect(JSON.parse(readFileSync(join(root, BASELINE), "utf8"))).toEqual({
      [FLOW]: 1,
    });
  });

  it("offers no flag that raises the baseline", () => {
    plantCatalogue();
    plant(
      FLOW,
      'see("Copy your work first.");\nsee("Nothing was withdrawn.");\n',
    );
    baseline({ [FLOW]: 1 });

    expect(run("--regenerate").status).toBe(1);
    expect(JSON.parse(readFileSync(join(root, BASELINE), "utf8"))).toEqual({
      [FLOW]: 1,
    });
  });
});
