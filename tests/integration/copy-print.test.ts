import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { printCatalogues } from "../../scripts/copy-print.mjs";

const print = resolve(import.meta.dirname, "../../scripts/copy-print.mjs");

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-copy-print-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function plant(path: string, content: string): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

describe("copy print", () => {
  it("prints every catalogue in a row, ordered by path", () => {
    plant("packages/web/src/ui/band-copy.copy.md", "# ui/band-copy.ts\n");
    plant(
      "packages/web/src/harness/dialog-copy.copy.md",
      "# harness/dialog-copy.ts\n\n## Restore title\n\nRestore tdd\n",
    );
    plant("packages/web/src/harness/dialog-copy.ts", "export {};\n");
    plant("docs/notes.copy.md", "# not a catalogue\n");

    expect(printCatalogues(root)).toBe(
      "# harness/dialog-copy.ts\n\n## Restore title\n\nRestore tdd\n\n# ui/band-copy.ts\n",
    );
  });

  it("fails on a tree it cannot read rather than printing nothing", () => {
    expect(() => printCatalogues(join(root, "missing"))).toThrow();
  });

  it("prints the catalogues of the repo it is run in", () => {
    plant(
      "packages/web/src/harness/dialog-copy.copy.md",
      "# harness/dialog-copy.ts\n",
    );

    const run = spawnSync(process.execPath, [print, root], {
      encoding: "utf8",
    });

    expect(run.status).toBe(0);
    expect(run.stdout).toBe("# harness/dialog-copy.ts\n");
  });
});
