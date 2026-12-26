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
  separatorsInCopy,
} from "../../scripts/copy-separator-ratchet.mjs";

const script = resolve(
  import.meta.dirname,
  "../../scripts/copy-separator-ratchet.mjs",
);
const COPY = "packages/web/src/skills/skills-copy.ts";
const VIEW = "packages/web/src/skills/skills-view.tsx";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-copy-separator-ratchet-"));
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

const linesIn = (path: string, content: string) => {
  plant(path, content);
  return separatorsInCopy(root).map(({ line }) => line);
};

describe("copy separator ratchet", () => {
  it("names each string, template and JSX text that joins words with a separator", () => {
    expect(
      linesIn(
        VIEW,
        [
          `const a = \`To deploy · \${count}\`;`,
          'const b = parts.join(" · ");',
          'const c = "Name | Status";',
          `const d = \`\${cause} — never read\`;`,
          "const e = <p>{count} • {total}</p>;",
          `const f = \`\${name}·\${count}\`;`,
          'const g = "§ Skills";',
          'const h = "¶ Skills";',
          "",
        ].join("\n"),
      ),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("passes a plain sentence, a type union, an empty-cell dash and a comment", () => {
    expect(
      linesIn(
        COPY,
        [
          'type Mark = "good" | "failed";',
          'const empty = "—";',
          'const text = "Up-to-date copy, version 1.2.0.";',
          "// Skills · count",
          "",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("leaves the browser tab title, tests and stories alone", () => {
    const line = `export const x = \`\${page} · Maestro\`;\n`;
    plant("packages/web/src/shell/document-title.ts", line);
    plant("packages/web/src/skills/skills-copy.test.ts", line);
    plant("packages/web/src/skills/skills-view.stories.tsx", line);

    expect(separatorsInCopy(root)).toEqual([]);
  });

  it("fails a file above its baseline and one below it", () => {
    plant(COPY, 'export const a = "Skills · 2";\n');
    plant(BASELINE, `${JSON.stringify({ [VIEW]: 1 })}\n`);

    expect(checkRatchet(root)).toEqual([
      `${COPY}: 1 separators in copy, baseline 0`,
      `${COPY}:1: Skills · 2`,
      `${VIEW}: 0 separators in copy, baseline 1 (stale)`,
    ]);
  });

  it("exits 1 on a new separator, and --update never accepts it", () => {
    plant(COPY, 'export const a = "Skills · 2";\n');
    plant(BASELINE, "{}\n");

    const checked = run();
    expect(checked.status).toBe(1);
    expect(checked.stdout + checked.stderr).toContain(`${COPY}:1: Skills · 2`);

    expect(run("--update").status).toBe(1);
    expect(readFileSync(join(root, BASELINE), "utf8")).toBe("{}\n");
  });
});
