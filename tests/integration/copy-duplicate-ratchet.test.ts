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
  duplicateCopy,
} from "../../scripts/copy-duplicate-ratchet.mjs";

const script = resolve(
  import.meta.dirname,
  "../../scripts/copy-duplicate-ratchet.mjs",
);

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-copy-duplicate-ratchet-"));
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

const REGISTRY = "packages/web/src/registry/repositories-copy.ts";
const SETTINGS = "packages/web/src/settings/settings-copy.ts";
const LABELS = "packages/web/src/ui/control-labels.ts";

describe("copy duplicate ratchet", () => {
  it("names each text that two copy modules export, with every exporter", () => {
    plant(REGISTRY, 'export const FOLDER_LABEL = "Folder path";\n');
    plant(
      SETTINGS,
      'export const FOLDER_LABEL = "Folder path";\nexport const HINT = `Pick a folder`;\n',
    );
    plant(LABELS, 'export const PICK = "Pick a folder";\n');

    expect(duplicateCopy(root)).toEqual([
      {
        text: "Folder path",
        exporters: [`${REGISTRY}:FOLDER_LABEL`, `${SETTINGS}:FOLDER_LABEL`],
      },
      {
        text: "Pick a folder",
        exporters: [`${SETTINGS}:HINT`, `${LABELS}:PICK`],
      },
    ]);
  });

  it("finds two exports of one text inside one module", () => {
    plant(REGISTRY, 'export const A = "Status";\nexport const B = "Status";\n');

    expect(duplicateCopy(root)).toEqual([
      { text: "Status", exporters: [`${REGISTRY}:A`, `${REGISTRY}:B`] },
    ]);
  });

  it("reads only exported string constants of copy modules", () => {
    plant(REGISTRY, 'export const FOLDER_LABEL = "Folder path";\n');
    plant(
      "packages/web/src/registry/register-dialog.tsx",
      'export const FOLDER_LABEL = "Folder path";\n',
    );
    plant(SETTINGS, 'const FOLDER_LABEL = "Folder path";\n');
    plant(
      "packages/web/src/settings/settings-copy.test.ts",
      'export const FOLDER_LABEL = "Folder path";\n',
    );

    expect(duplicateCopy(root)).toEqual([]);
  });

  it("passes a tree that matches its baseline", () => {
    plant(REGISTRY, 'export const FOLDER_LABEL = "Folder path";\n');
    plant(SETTINGS, 'export const FOLDER_LABEL = "Folder path";\n');
    baseline({ "Folder path": 2 });

    expect(checkRatchet(root)).toEqual([]);
  });

  it("fails a new duplicate and names every exporter", () => {
    plant(REGISTRY, 'export const SKILLS = "Skills";\n');
    plant(SETTINGS, 'export const SKILLS_COLUMN = "Skills";\n');
    baseline({});

    expect(checkRatchet(root)).toEqual([
      "Skills: 2 exports, baseline 1",
      `  ${REGISTRY}:SKILLS`,
      `  ${SETTINGS}:SKILLS_COLUMN`,
    ]);
  });

  it("fails a baseline that is higher than the tree, so a merge is locked in", () => {
    plant(REGISTRY, 'export const FOLDER_LABEL = "Folder path";\n');
    baseline({ "Folder path": 2 });

    expect(checkRatchet(root)).toEqual([
      "Folder path: 1 exports, baseline 2 (stale)",
    ]);
  });

  it("exits 1 and prints the exporters of a new duplicate", () => {
    plant(REGISTRY, 'export const SKILLS = "Skills";\n');
    plant(SETTINGS, 'export const SKILLS_COLUMN = "Skills";\n');
    baseline({});

    const result = run();

    expect(result.status).toBe(1);
    expect(result.stdout).toContain(`${SETTINGS}:SKILLS_COLUMN`);
  });

  it("--update lowers the baseline and refuses to raise it", () => {
    plant(REGISTRY, 'export const FOLDER_LABEL = "Folder path";\n');
    plant(SETTINGS, 'export const FOLDER_LABEL = "Folder path";\n');
    baseline({ "Folder path": 3 });

    expect(run("--update").status).toBe(0);
    expect(readBaseline()).toEqual({ "Folder path": 2 });

    plant(LABELS, 'export const FOLDER = "Folder path";\n');
    expect(run("--update").status).toBe(1);
    expect(readBaseline()).toEqual({ "Folder path": 2 });
  });
});
