import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const repo = resolve(import.meta.dirname, "../..");

let root: string;

const write = (path: string, text: string) =>
  writeFileSync(join(root, path), text);

const probe = (name: string) =>
  `import { expect, it } from "vitest";\nimport { value } from "./${name}.js";\nit("${name} probe", () => { expect(value).toBeTypeOf("number"); });\n`;

const changeManifest = () =>
  write("package.json", '{ "type": "module", "version": "2.0.0" }');

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "maestro-affected-run-")));
  mkdirSync(join(root, "scripts"));
  cpSync(
    join(repo, "scripts/run-tests.mjs"),
    join(root, "scripts/run-tests.mjs"),
  );
  cpSync(join(repo, "scripts/lib"), join(root, "scripts/lib"), {
    recursive: true,
  });
  symlinkSync(
    join(repo, "node_modules"),
    join(root, "node_modules"),
    "junction",
  );
  write(".gitignore", "node_modules\n.logs\n");
  write("package.json", '{ "type": "module" }');
  write(".nvmrc", `${process.versions.node}\n`);
  for (const name of ["changed", "untouched"]) {
    write(`${name}.js`, "export const value = 1;\n");
    write(`${name}.test.js`, probe(name));
  }
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, stdio: "ignore" });
  git("init", "-q");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("add", ".");
  git("commit", "-qm", "init");
});

afterEach(() => {
  unlinkSync(join(root, "node_modules"));
  rmSync(root, { recursive: true, force: true });
});

const runAffected = () =>
  spawnSync(
    process.execPath,
    [join(root, "scripts/run-tests.mjs"), "--affected"],
    { cwd: root, encoding: "utf8" },
  );

describe("the affected-test run", () => {
  it("runs only the tests of the changed source when a package.json changed too", () => {
    changeManifest();
    write("changed.js", "export const value = 2;\n");

    const { status, stdout } = runAffected();

    expect(stripVTControlCharacters(stdout)).toMatch(
      /Test Files\s+1 passed \(1\)/,
    );
    expect(stdout).toContain("CI runs the full suite for package.json");
    expect(status).toBe(0);
  });

  it("runs no tests when only a package.json changed", () => {
    changeManifest();

    const { status, stdout } = runAffected();

    expect(stdout).not.toContain("Test Files");
    expect(stdout).toContain("CI runs the full suite for package.json");
    expect(status).toBe(0);
  });
});
