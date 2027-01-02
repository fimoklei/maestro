import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findOffenders } from "../../scripts/impeccable-guard.mjs";
import { makeSourceTree, plantIn } from "../helpers/source-tree";

const repo = resolve(import.meta.dirname, "../..");
const guard = join(repo, "scripts/impeccable-guard.mjs");
// Installed per worktree, never committed: CI has none.
const launcher = join(repo, ".claude/skills/impeccable/scripts/impeccable");
const installed = existsSync(launcher);

let root: string;

beforeEach(() => {
  root = makeSourceTree("impeccable-guard");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const plant = (path: string, content: string) => plantIn(root, path, content);

function plantLauncherReportingEveryFile(): string {
  plant(
    "detect",
    `const { readdirSync } = require("node:fs");
const { join } = require("node:path");
const web = process.argv.at(-1);
const findings = readdirSync(web, { recursive: true })
  .filter((name) => name.endsWith(".tsx"))
  .map((name) => ({
    antipattern: "gray-on-color",
    file: join(web, name),
    line: 1,
    snippet: "text-gray-500",
  }));
console.log(JSON.stringify(findings));
process.exitCode = 2;
`,
  );
  return process.execPath;
}

function plantInstalledLauncher(): string {
  plantLauncherReportingEveryFile();
  plant(
    "my skills/impeccable",
    '#!/bin/sh\nexec node "$(dirname "$0")/../detect" "$@"\n',
  );
  plant(
    "my skills/impeccable.cmd",
    '@echo off\r\nnode "%~dp0..\\detect" %*\r\n',
  );
  const planted = join(root, "my skills/impeccable");
  chmodSync(planted, 0o755);
  return planted;
}

const GRAY_ON_COLOR =
  'export const A = () => <p className="text-gray-500 bg-blue-500">a</p>;\n';

describe("impeccable guard", () => {
  it("skips the scan where impeccable is not installed", () => {
    plant("packages/web/src/a.tsx", GRAY_ON_COLOR);

    expect(findOffenders(root, join(root, "missing/impeccable"))).toBeNull();
  });

  it("keeps a finding in a tracked and a new file, and drops one in an ignored file", () => {
    plant(".gitignore", "prototype/\n");
    plant("packages/web/src/tracked.tsx", GRAY_ON_COLOR);
    execFileSync("git", ["add", "-A"], { cwd: root, stdio: "pipe" });
    plant("packages/web/src/added.tsx", GRAY_ON_COLOR);
    plant("packages/web/src/prototype/ignored.tsx", GRAY_ON_COLOR);

    expect(
      findOffenders(root, plantLauncherReportingEveryFile())?.sort(),
    ).toEqual([
      "packages/web/src/added.tsx:1: [gray-on-color] text-gray-500",
      "packages/web/src/tracked.tsx:1: [gray-on-color] text-gray-500",
    ]);
  });

  it("starts the installed launcher from a folder with a space", () => {
    plant("packages/web/src/a.tsx", GRAY_ON_COLOR);

    expect(findOffenders(root, plantInstalledLauncher())).toEqual([
      "packages/web/src/a.tsx:1: [gray-on-color] text-gray-500",
    ]);
  });

  it.skipIf(!installed)("passes a tree with no anti-pattern", () => {
    plant(
      "packages/web/src/a.tsx",
      'export const A = () => <p className="text-gray-12">a</p>;\n',
    );

    expect(findOffenders(root, launcher)).toEqual([]);
  });

  it.skipIf(!installed)(
    "names the file, line and rule of an anti-pattern",
    () => {
      plant("packages/web/src/a.tsx", `\n${GRAY_ON_COLOR}`);

      expect(findOffenders(root, launcher)).toEqual([
        expect.stringMatching(
          /^packages\/web\/src\/a\.tsx:2: \[gray-on-color\]/,
        ),
      ]);
    },
  );

  it.skipIf(!installed)("honours the shared ignores in .impeccable", () => {
    plant("packages/web/src/a.tsx", GRAY_ON_COLOR);
    plant(
      ".impeccable/config.json",
      JSON.stringify({ detector: { ignoreFiles: ["packages/web/src/a.tsx"] } }),
    );

    expect(findOffenders(root, launcher)).toEqual([]);
  });

  it.skipIf(!installed)("exits non-zero and prints each finding", () => {
    plant("packages/web/src/a.tsx", GRAY_ON_COLOR);

    const run = spawnSync("node", [guard, root, launcher], {
      encoding: "utf8",
    });

    expect(run.status).toBe(1);
    expect(run.stdout).toContain("packages/web/src/a.tsx:1: [gray-on-color]");
  });
});
