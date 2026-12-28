import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { homedir, tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { resolveApmGlobalRoot, resolveMaestroConfigPath } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { fromSystem } from "../../packages/core/src/filesystem/path-form";

const inForm = (path: string) => fromSystem(path, process.platform);
const operatorHome = inForm(userInfo().homedir);
const tempFolders = [tmpdir(), realpathSync.native(tmpdir())].map(inForm);
const reachesOperatorHome = (path: string) =>
  path.startsWith(operatorHome) &&
  !tempFolders.some((folder) => path.startsWith(folder));
const REPO = join(import.meta.dirname, "../..");
const HOME_KEY = /\bHOME:|env\.HOME\s*=(?!=)/;
const ENV_WRITE = /process\.env(\.\w+|\[[^\]]+\])\s*=(?!=)|delete process\.env/;

const ROOTS = [
  "tests",
  ...readdirSync(join(REPO, "packages")).map((name) =>
    join("packages", name, "src"),
  ),
];

function testFiles(): string[] {
  return ROOTS.flatMap((root) =>
    readdirSync(join(REPO, root), { recursive: true, encoding: "utf8" })
      .filter((path) => /\.test\.tsx?$/.test(path))
      .map((path) => join(root, path)),
  );
}

// A test that outlives its own env restore must not reach the operator's
// config (#1935).
describe("test isolation", () => {
  it("keeps HOME outside the operator's home", () => {
    expect(reachesOperatorHome(inForm(homedir()))).toBe(false);
  });

  it("keeps the Maestro config outside the operator's home", () => {
    expect(
      reachesOperatorHome(
        resolveMaestroConfigPath(process.env, process.platform),
      ),
    ).toBe(false);
  });

  it.each([
    { named: "HOME", env: { HOME: join(tmpdir(), "home") } },
    { named: "USERPROFILE", env: { USERPROFILE: join(tmpdir(), "home") } },
  ])(
    "keeps a test that names only $named outside the operator's home",
    ({ env }) => {
      expect(
        reachesOperatorHome(resolveApmGlobalRoot(env, process.platform)),
      ).toBe(false);
    },
  );

  it("tells a path in the operator's home apart from a sandbox home", () => {
    const { homedir: home } = userInfo();
    expect(
      reachesOperatorHome(
        resolveApmGlobalRoot(
          { HOME: home, USERPROFILE: home },
          process.platform,
        ),
      ),
    ).toBe(true);
  });

  it("gives apm a sandbox home only through sandboxHomeEnv", () => {
    const scripts = readdirSync(join(REPO, "scripts"))
      .filter((name) => name.endsWith(".mjs"))
      .map((name) => join("scripts", name));
    const canaries = testFiles().filter((path) =>
      path.endsWith("-canary.test.ts"),
    );
    const writers = [...scripts, ...canaries].filter((path) =>
      HOME_KEY.test(readFileSync(join(REPO, path), "utf8")),
    );
    expect(writers).toEqual([]);
  });

  // Assigning a saved `undefined` back stores the string "undefined" (#1935).
  it("changes env only through vi.stubEnv", () => {
    const writers = testFiles().filter((path) =>
      ENV_WRITE.test(readFileSync(join(REPO, path), "utf8")),
    );
    expect(writers).toEqual([]);
  });
});
