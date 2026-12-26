import { spawnSync } from "node:child_process";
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
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const repo = resolve(import.meta.dirname, "../..");

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "maestro-run-tests-")));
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
  writeFileSync(join(root, "package.json"), '{ "type": "module" }');
  writeFileSync(join(root, ".nvmrc"), `${process.versions.node}\n`);
});

afterEach(() => {
  unlinkSync(join(root, "node_modules"));
  rmSync(root, { recursive: true, force: true });
});

function runTests(assertion: string) {
  writeFileSync(
    join(root, "probe.test.js"),
    `import { expect, it } from "vitest";\nit("probe", () => { ${assertion} });\n`,
  );
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [join(root, "scripts/run-tests.mjs")],
    {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, PATH: dirname(process.execPath) },
    },
  );
  return { status, stdout, stderr };
}

describe("the test runner", () => {
  it("starts Vitest without finding it on the PATH and passes on a green run", () => {
    const { status, stdout } = runTests("expect(1).toBe(1);");

    expect(stdout).toContain("1 passed");
    expect(status).toBe(0);
  });

  it("passes on the exit code of a failing run", () => {
    const { status, stdout } = runTests("expect(1).toBe(2);");

    expect(stdout).toContain("1 failed");
    expect(status).toBe(1);
  });

  it("names both Node versions in one line and goes on when Node differs from .nvmrc", () => {
    writeFileSync(join(root, ".nvmrc"), "20.1.0\n");

    const { status, stdout, stderr } = runTests("expect(1).toBe(1);");

    expect(stderr.split("\n").filter((line) => line.includes("Node"))).toEqual([
      `[run-tests] This run uses Node ${process.versions.node}. The project uses Node 20.1.0, set in .nvmrc.`,
    ]);
    expect(stdout).toContain("1 passed");
    expect(status).toBe(0);
  });

  it("says nothing about Node when it matches .nvmrc", () => {
    writeFileSync(join(root, ".nvmrc"), `v${process.versions.node}\n`);

    expect(runTests("expect(1).toBe(1);").stderr).not.toContain("Node");
  });
});
