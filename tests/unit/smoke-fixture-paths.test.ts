import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureRedirectEnv } from "../../scripts/fixture-harness.mjs";
import { putOlderCopy } from "../../scripts/smoke-copies.mjs";

describe("where the fixture Harness is fetched from", () => {
  it.each([
    [
      "C:\\Users\\me\\my sandbox\\fixture-harness.git",
      "url.file:///C:/Users/me/my%20sandbox/fixture-harness.insteadOf",
    ],
    [
      "/Users/me/fixture-harness.git",
      "url./Users/me/fixture-harness.insteadOf",
    ],
  ])("sends GitHub's address to %s", (bare, key) => {
    expect(fixtureRedirectEnv(bare, {})).toMatchObject({
      GIT_CONFIG_KEY_0: key,
      GIT_CONFIG_VALUE_0: "https://github.com/fimoklei/maestro-fixture-harness",
    });
  });
});

describe("putOlderCopy", () => {
  it("records the copied files under the paths apm writes", () => {
    const root = mkdtempSync(join(tmpdir(), "older-copy-"));
    const release = join(root, "release");
    const skill = join(release, ".apm", "skills", "tdd", "references");
    mkdirSync(skill, { recursive: true });
    writeFileSync(join(skill, "a.md"), "old\n");
    const lockfilePath = join(root, "apm.lock.yaml");
    const recorded = ".claude/skills/tdd/references/a.md";
    writeFileSync(lockfilePath, `    ${recorded}: sha256:new`);

    putOlderCopy({
      root,
      lockfilePath,
      releaseTree: release,
      copyDir: ".claude/skills",
      skill: "tdd",
    });

    expect(readFileSync(lockfilePath, "utf8")).toBe(
      `    ${recorded}: sha256:01d09d19c2139a46aebfb577780d123d7396e97201bc7ead210a2ebff8239dee`,
    );
  });
});
