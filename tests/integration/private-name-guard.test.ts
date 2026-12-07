import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findOffenders } from "../../scripts/private-name-guard.mjs";

const guard = resolve(
  import.meta.dirname,
  "../../scripts/private-name-guard.mjs",
);

const PRIVATE_NAME = ["agent", "harness"].join("-");

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-private-name-guard-"));
  execFileSync("git", ["init", "-q"], { cwd: root });
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function plant(path: string, content = ""): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

describe("private name guard", () => {
  it("passes files that use the fictional Harness", () => {
    plant("docs/a.md", "Clone https://github.com/acme/harness first.\n");
    plant(
      "tests/b.test.ts",
      'const remote = "git@github.com:acme/harness.git";\n',
    );

    expect(findOffenders(root)).toEqual([]);
  });

  it("names the file and line of a file that names the private Harness", () => {
    plant("docs/a.md", "fine\n");
    plant(
      "packages/core/src/b.test.ts",
      `const a = 1;\nconst remote = "github.com/fimoklei/${PRIVATE_NAME}";\n`,
    );

    expect(findOffenders(root)).toEqual([
      "packages/core/src/b.test.ts:2: names the private Harness",
    ]);
  });

  it("catches the bare name inside a local path", () => {
    plant("scripts/c.mjs", `join(home, "Projects", "${PRIVATE_NAME}");\n`);

    expect(findOffenders(root)).toEqual([
      "scripts/c.mjs:1: names the private Harness",
    ]);
  });

  it("lets the global two-tool lockfile fixture keep the name until it is recaptured", () => {
    plant(
      "tests/fixtures/apm.lock.global-two-tool.yaml",
      `repo_url: ${PRIVATE_NAME}\n`,
    );
    plant("tests/fixtures/apm.lock.other.yaml", `repo_url: ${PRIVATE_NAME}\n`);

    expect(findOffenders(root)).toEqual([
      "tests/fixtures/apm.lock.other.yaml:1: names the private Harness",
    ]);
  });

  it("ignores node_modules, git internals and nested worktrees", () => {
    plant("node_modules/pkg/index.js", PRIVATE_NAME);
    plant(".git/description", PRIVATE_NAME);
    plant(".claude/worktrees/other/docs/a.md", PRIVATE_NAME);

    expect(findOffenders(root)).toEqual([]);
  });

  it("ignores a file git ignores, such as a local prototype", () => {
    plant(".gitignore", "prototype/\n");
    plant("prototype/mock.html", PRIVATE_NAME);

    expect(findOffenders(root)).toEqual([]);
  });

  it("ignores the smoke sandbox", () => {
    plant(".maestro-sandbox/home/Projects/harness/SKILL.md", PRIVATE_NAME);

    expect(findOffenders(root)).toEqual([]);
  });

  it.each([
    ["capitalised", ["Agent", "Harness"].join("-")],
    ["with an underscore", ["agent", "harness"].join("_")],
  ])("catches the name %s", (_label, variant) => {
    plant("docs/d.md", `See ${variant}.\n`);

    expect(findOffenders(root)).toEqual([
      "docs/d.md:1: names the private Harness",
    ]);
  });

  it("skips a binary file", () => {
    plant("docs/image.bin", `\0${PRIVATE_NAME}`);

    expect(findOffenders(root)).toEqual([]);
  });

  it("exits 1 and prints the offenders when run on a root that names it", () => {
    plant("docs/a.md", `${PRIVATE_NAME}\n`);

    const { status, stdout } = spawnSync(process.execPath, [guard, root], {
      encoding: "utf8",
    });

    expect({ status, stdout }).toEqual({
      status: 1,
      stdout: "docs/a.md:1: names the private Harness\n",
    });
  });

  it("passes the repository's own files", () => {
    const { status, stdout } = spawnSync(process.execPath, [guard], {
      encoding: "utf8",
    });

    expect({ status, stdout }).toEqual({ status: 0, stdout: "" });
  });
});
