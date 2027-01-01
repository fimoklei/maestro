import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findMissingPaths } from "../../scripts/doc-paths-guard.mjs";
import { makeSourceTree, plantIn } from "../helpers/source-tree";

const guard = resolve(import.meta.dirname, "../../scripts/doc-paths-guard.mjs");

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "maestro-doc-paths-guard-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function plant(path: string, content = ""): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

describe("doc paths guard", () => {
  it("passes an agent doc whose named repo paths all exist", () => {
    plant("packages/web/src/harness/harness-dialogs.ts");
    plant("scripts/copy-guard.mjs");
    plant(
      "docs/agents/codebase-map.md",
      "Dialogs in `packages/web/src/harness/harness-dialogs.ts`; words in `scripts/copy-guard.mjs`.\n",
    );

    expect(findMissingPaths(root)).toEqual([]);
  });

  it("names the doc, line and path of a repo path that no longer exists", () => {
    plant("packages/web/src/harness/harness-dialogs.ts");
    plant(
      "docs/agents/codebase-map.md",
      "intro\nDialogs in `packages/web/src/harness/harness-dialogs.tsx`.\n",
    );

    expect(findMissingPaths(root)).toEqual([
      "docs/agents/codebase-map.md:2: packages/web/src/harness/harness-dialogs.tsx does not exist",
    ]);
  });

  it("reads every agent-facing text file", () => {
    for (const doc of [
      "AGENTS.md",
      "CODING_STANDARDS.md",
      "LEARNINGS.md",
      ".claude/rules/testing.md",
      ".claude/skills/verify-ui/SKILL.md",
      ".claude/agents/copy-reviewer.md",
    ]) {
      plant(doc, "See `tests/gone.test.ts`.\n");
    }

    expect(findMissingPaths(root)).toHaveLength(6);
  });

  it("accepts a folder, a line suffix and a trailing slash", () => {
    plant("docs/adr/0001-a.md");
    plant("scripts/run-tests.mjs");
    plant(
      "AGENTS.md",
      "`docs/adr/` and `docs/adr` and `scripts/run-tests.mjs:21`.\n",
    );

    expect(findMissingPaths(root)).toEqual([]);
  });

  it("skips placeholders, globs, home paths and commands", () => {
    plant(
      "AGENTS.md",
      [
        "`packages/*/src/<feature>/`",
        "`packages/web/src/**/*-copy*.ts`",
        "`docs/research/*.md`",
        "`~/.claude/hooks/commit-gate.py`",
        "`docs/agents/{a,b}.md`",
        "`tests/fixtures/apm-…`",
        "`pnpm test scripts/x.mjs`",
      ].join("\n"),
    );

    expect(findMissingPaths(root)).toEqual([]);
  });

  it("skips folders a session creates on demand", () => {
    plant("LEARNINGS.md", "under `.claude/worktrees/` and `.logs/test.log`\n");

    expect(findMissingPaths(root)).toEqual([]);
  });

  it("exits 1 and prints each missing path", () => {
    plant("AGENTS.md", "`scripts/gone.mjs`\n");

    const { status, stdout } = spawnSync(process.execPath, [guard, root], {
      encoding: "utf8",
    });

    expect(status).toBe(1);
    expect(stdout).toBe("AGENTS.md:1: scripts/gone.mjs does not exist\n");
  });
});

describe("a short file name in the code map", () => {
  const MAP = "docs/agents/codebase-map.md";
  let tree: string;

  beforeEach(() => {
    tree = makeSourceTree("doc-paths-guard-short-names");
    plantIn(tree, "packages/web/src/harness/row-actions.ts", "");
  });

  afterEach(() => {
    rmSync(tree, { recursive: true, force: true });
  });

  it("passes when a repo file ends in that name or partial path", () => {
    plantIn(
      tree,
      MAP,
      "`row-actions.ts`, `harness/row-actions.ts:12` and `codebase-map.md`\n",
    );

    expect(findMissingPaths(tree)).toEqual([]);
  });

  it("fails when no repo file ends in it, naming the line", () => {
    plantIn(
      tree,
      MAP,
      "intro\n`gone.ts`, `drift/row-actions.ts` and `actions.ts`\n",
    );

    expect(findMissingPaths(tree)).toEqual([
      `${MAP}:2: gone.ts matches no file in the repo`,
      `${MAP}:2: drift/row-actions.ts matches no file in the repo`,
      `${MAP}:2: actions.ts matches no file in the repo`,
    ]);
  });

  it("skips patterns, suffixes, package names and code", () => {
    plantIn(
      tree,
      MAP,
      "`*-copy.ts` `.test.tsx` `@maestro/core/path-form` `nodeUseCasePorts()` `v0.5.x`\n",
    );

    expect(findMissingPaths(tree)).toEqual([]);
  });

  it("stays unchecked in the other agent docs, which also name outside files", () => {
    plantIn(tree, "AGENTS.md", "`wait-for-checks.sh`\n");

    expect(findMissingPaths(tree)).toEqual([]);
  });
});
