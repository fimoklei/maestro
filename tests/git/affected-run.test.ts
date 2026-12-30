import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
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
import { preparedTree } from "../helpers/prepared-tree";

const repo = resolve(import.meta.dirname, "../..");

let root: string;

const write = (path: string, text: string) =>
  writeFileSync(join(root, path), text);

const probe = (name: string) =>
  `import { expect, it } from "vitest";\nimport { value } from "./${name}.js";\nit("${name} probe", () => { expect(value).toBeTypeOf("number"); });\n`;

const changeManifest = () =>
  write("package.json", '{ "type": "module", "version": "2.0.0" }');

const prepare = preparedTree();

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "maestro-affected-run-")));
  await prepare(root, async () => {
    mkdirSync(join(root, "scripts"));
    cpSync(
      join(repo, "scripts/run-tests.mjs"),
      join(root, "scripts/run-tests.mjs"),
    );
    cpSync(join(repo, "scripts/lib"), join(root, "scripts/lib"), {
      recursive: true,
    });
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
  symlinkSync(
    join(repo, "node_modules"),
    join(root, "node_modules"),
    "junction",
  );
});

afterEach(() => {
  unlinkSync(join(root, "node_modules"));
  rmSync(root, { recursive: true, force: true });
});

const runAffected = (...flags: string[]) =>
  spawnSync(
    process.execPath,
    [join(root, "scripts/run-tests.mjs"), "--affected", ...flags],
    { cwd: root, encoding: "utf8" },
  );

function plantWebChange(scanAssertion: string) {
  const src = "packages/web/src";
  mkdirSync(join(root, src), { recursive: true });
  write(`${src}/panel.js`, "export const value = 1;\n");
  write(`${src}/panel.test.js`, probe("panel"));
  write(
    `${src}/scan-contract.test.ts`,
    `import { readdirSync } from "node:fs";\nimport { expect, it } from "vitest";\nimport { value } from "./panel.js";\nit("scans the source", () => { const names = readdirSync(import.meta.dirname); expect(value).toBeTypeOf("number"); ${scanAssertion} });\n`,
  );
  write(
    "vitest.config.js",
    'export default { test: { projects: [{ test: { name: "web", root: "./packages/web" } }] } };\n',
  );
  execFileSync("git", ["add", "packages", "vitest.config.js"], { cwd: root });
  execFileSync("git", ["commit", "-qm", "web"], { cwd: root });
  write(`${src}/panel.js`, "export const value = 2;\n");
}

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

  it("starts no Vitest when only documentation changed and no test names its path", () => {
    mkdirSync(join(root, "docs"));
    write("docs/guide.md", "# Guide\n");
    write("docs/screen.png", "");
    write("README.md", "# Readme\n");

    const { status, stdout } = runAffected();

    expect(stdout).toContain("Only documentation changed");
    expect(stdout).not.toContain("RUN");
    expect(status).toBe(0);
  });

  it("runs the test that names a changed document", () => {
    mkdirSync(join(root, "docs"));
    mkdirSync(join(root, "tests/unit"), { recursive: true });
    write("docs/guide.md", "# Guide\n");
    write(
      "tests/unit/guide.test.ts",
      'import { expect, it } from "vitest";\nit("reads docs/guide.md", () => { expect("docs/guide.md").toBeTruthy(); });\n',
    );
    execFileSync("git", ["add", "tests"], { cwd: root });
    execFileSync("git", ["commit", "-qm", "test"], { cwd: root });

    const { status, stdout } = runAffected();

    expect(stripVTControlCharacters(stdout)).toMatch(
      /Test Files\s+1 passed \(1\)/,
    );
    expect(status).toBe(0);
  });

  it("still asks Vitest about a Markdown fixture and about code in docs", () => {
    mkdirSync(join(root, "tests/fixtures"), { recursive: true });
    mkdirSync(join(root, "docs"));
    write("tests/fixtures/skill.md", "# Skill\n");
    write("docs/measure.js", "export const value = 1;\n");

    const { status, stdout } = runAffected();

    expect(stdout).not.toContain("Only documentation changed");
    expect(stdout).toContain("RUN");
    expect(status).toBe(0);
  });

  it("stops at a failing source scan before it starts the related tests", () => {
    plantWebChange("expect(names).toEqual([]);");

    const { status, stdout } = runAffected("--reporter=verbose");

    const output = stripVTControlCharacters(stdout);
    expect(output).toContain("scans the source");
    expect(output).not.toContain("panel probe");
    expect(output.match(/ RUN /g)).toHaveLength(1);
    expect(status).toBe(1);
  });

  it("runs a passing source scan once, then the related tests", () => {
    plantWebChange('expect(names).toContain("panel.js");');

    const { status, stdout } = runAffected("--reporter=verbose");

    const output = stripVTControlCharacters(stdout);
    expect(output.match(/ RUN /g)).toHaveLength(2);
    expect(output.match(/scans the source/g)).toHaveLength(1);
    expect(output.match(/panel probe/g)).toHaveLength(1);
    expect(output.indexOf("scans the source")).toBeLessThan(
      output.indexOf("panel probe"),
    );
    expect(status).toBe(0);
  });

  it("writes one report that covers the scans and the related tests", () => {
    plantWebChange("expect(names).toEqual([]);");

    const { status } = runAffected(
      "--reporter=json",
      "--outputFile.json=report.json",
    );

    const report = readFileSync(join(root, "report.json"), "utf8");
    expect(report).toContain("scans the source");
    expect(report).toContain("panel probe");
    expect(status).toBe(1);
  });
});
