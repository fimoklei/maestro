import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BASELINE,
  checkRatchet,
  hardCodedCopy,
} from "../../scripts/copy-literal-ratchet.mjs";

const script = resolve(
  import.meta.dirname,
  "../../scripts/copy-literal-ratchet.mjs",
);

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-copy-literal-ratchet-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function plant(path: string, content: string): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function run(...args: string[]) {
  return spawnSync(process.execPath, [script, root, ...args], {
    encoding: "utf8",
  });
}

const readBaseline = () =>
  JSON.parse(readFileSync(join(root, BASELINE), "utf8"));

function baseline(counts: Record<string, number>): void {
  plant(BASELINE, `${JSON.stringify(counts, null, 2)}\n`);
}

const PANE = "packages/web/src/deploy-state/target-pane.tsx";

describe("copy literal ratchet", () => {
  it("names each label, heading and JSX text spelled out in a component", () => {
    plant(
      PANE,
      [
        "export const Pane = () => (",
        '  <Heading label="Deployed skills" aria-label="Skills list">',
        "    Read just now",
        "  </Heading>",
        ");",
        'const facts = [{ label: "Folder path", value: path }];',
        'const column = { header: "Release" };',
        "",
      ].join("\n"),
    );

    expect(hardCodedCopy(root)).toEqual([
      { file: PANE, line: 2, text: "Deployed skills" },
      { file: PANE, line: 2, text: "Skills list" },
      { file: PANE, line: 3, text: "Read just now" },
      { file: PANE, line: 6, text: "Folder path" },
      { file: PANE, line: 7, text: "Release" },
    ]);
  });

  it("reads a value taken from a copy module, an id and punctuation as no copy", () => {
    plant(
      PANE,
      [
        'import { RELEASE } from "./pane-copy";',
        "export const Pane = () => (",
        '  <Row label={RELEASE} className="flex" value="release">',
        "    {count} · {total}",
        "  </Row>",
        ");",
        'const option = { value: "status", label: STATUS };',
        "",
      ].join("\n"),
    );

    expect(hardCodedCopy(root)).toEqual([]);
  });

  it("leaves copy modules, ui/control-labels, tests and stories alone", () => {
    const line = 'export const X = { label: "Release" };\n';
    plant("packages/web/src/deploy-state/pane-copy.ts", line);
    plant("packages/web/src/ui/control-labels.ts", line);
    plant("packages/web/src/deploy-state/pane.test.tsx", line);
    plant("packages/web/src/deploy-state/pane.stories.tsx", line);
    plant("packages/web/src/deploy-state/pane-test-helpers.tsx", line);

    expect(hardCodedCopy(root)).toEqual([]);
  });

  it("checks .ts view models as well as components", () => {
    plant(
      "packages/web/src/deploy-state/target-rows.ts",
      'export const row = { title: "Behind" };\n',
    );

    expect(hardCodedCopy(root)).toEqual([
      {
        file: "packages/web/src/deploy-state/target-rows.ts",
        line: 1,
        text: "Behind",
      },
    ]);
  });

  it("passes a tree that matches its baseline", () => {
    plant(PANE, 'const c = { header: "Release" };\n');
    baseline({ [PANE]: 1 });

    expect(checkRatchet(root)).toEqual([]);
  });

  it("fails a file above its baseline and names each string with its line", () => {
    plant(PANE, 'const c = { header: "Release" };\nconst d = <b>Status</b>;\n');
    baseline({ [PANE]: 1 });

    expect(checkRatchet(root)).toEqual([
      `${PANE}: 2 hard-coded strings, baseline 1`,
      `${PANE}:1: Release`,
      `${PANE}:2: Status`,
    ]);
  });

  it("fails a baseline that is higher than the file, so a drop is locked in", () => {
    plant(PANE, 'const c = { header: "Release" };\n');
    baseline({ [PANE]: 2, "packages/web/src/gone.tsx": 1 });

    expect(checkRatchet(root)).toEqual([
      `${PANE}: 1 hard-coded strings, baseline 2 (stale)`,
      "packages/web/src/gone.tsx: 0 hard-coded strings, baseline 1 (stale)",
    ]);
  });

  it("exits 1 and prints the file and line of a new string", () => {
    plant(PANE, 'const c = { header: "Release" };\n');
    baseline({});

    const result = run();

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`${PANE}:1: Release`);
  });

  it("--update lowers the baseline and refuses to raise it", () => {
    plant(PANE, 'const c = { header: "Release" };\n');
    baseline({ [PANE]: 3 });

    expect(run("--update").status).toBe(0);
    expect(readBaseline()).toEqual({ [PANE]: 1 });
    expect(run().status).toBe(0);

    plant(PANE, 'const c = { header: "Release" };\nconst d = <b>Status</b>;\n');
    expect(run("--update").status).toBe(1);
    expect(readBaseline()).toEqual({ [PANE]: 1 });
  });
});
