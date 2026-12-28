import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mirrorHarness } from "../../scripts/smoke-harness-mirror.mjs";
import { removeGitTempTree } from "../helpers/git-fixture";
import { preparedTree } from "../helpers/prepared-tree";

let root: string;
let origin: string;
let clone: string;

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();

function commit(repo: string, text: string) {
  writeFileSync(join(repo, "SKILL.md"), text);
  git(repo, "add", "-A");
  git(
    repo,
    "-c",
    "user.name=T",
    "-c",
    "user.email=t@example.invalid",
    "commit",
    "-qm",
    text,
  );
  return git(repo, "rev-parse", "HEAD");
}

const seededCopy = () => {
  const copy = join(root, "sandbox-copy");
  cpSync(clone, copy, { recursive: true });
  return copy;
};

const inSmoke = (mirror: { env: Record<string, string> }) => ({
  run: (cwd: string, ...args: string[]) =>
    execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      env: { ...process.env, ...mirror.env },
      stdio: ["ignore", "pipe", "ignore"],
    }).trim(),
});

const prepare = preparedTree();

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "maestro-harness-mirror-"));
  origin = join(root, "origin.git");
  const work = join(root, "work");
  clone = join(root, "clone");
  await prepare(root, async () => {
    git(root, "init", "-q", "--bare", "-b", "trunk", origin);
    git(root, "init", "-q", "-b", "trunk", work);
    commit(work, "first");
    git(work, "tag", "v1.0.0");
    git(work, "push", "-q", origin, "trunk", "v1.0.0");
    git(root, "clone", "-q", origin, clone);
  });
});

afterEach(async () => {
  await removeGitTempTree(root);
});

describe("the operator's Harness in a smoke run", () => {
  it("is read and pushed in a local mirror that holds what its origin holds now", () => {
    const work = join(root, "work");
    const newer = commit(work, "second");
    git(work, "push", "-q", origin, "trunk");
    const copy = seededCopy();
    const bareDir = join(root, "harness-origin.git");

    const mirror = mirrorHarness({ clone: copy, bareDir, env: {} });

    expect(mirror?.warning).toBeNull();
    const smoke = inSmoke(mirror as NonNullable<typeof mirror>);
    smoke.run(copy, "fetch", "-q", "--prune", "origin");
    smoke.run(copy, "remote", "set-head", "origin", "--auto");
    expect(git(copy, "rev-parse", "origin/HEAD")).toBe(newer);
    smoke.run(copy, "push", "-q", "origin", "HEAD:refs/heads/maestro/tdd");
    expect(git(bareDir, "branch", "--list", "maestro/tdd")).not.toBe("");
    expect(git(origin, "branch", "--list", "maestro/tdd")).toBe("");
    expect(git(copy, "config", "remote.origin.url")).toBe(origin);
  });

  it("falls back to the clone's last fetch when the origin does not answer", async () => {
    const copy = seededCopy();
    const known = git(copy, "rev-parse", "origin/trunk");
    await removeGitTempTree(origin);
    const bareDir = join(root, "harness-origin.git");

    const mirror = mirrorHarness({ clone: copy, bareDir, env: {} });

    expect(mirror?.warning).toContain("last fetch");
    expect(git(bareDir, "rev-parse", "refs/heads/trunk")).toBe(known);
    expect(git(bareDir, "rev-parse", "HEAD")).toBe(known);
    expect(git(bareDir, "tag")).toBe("v1.0.0");
  });

  it("sends each address of a GitHub origin to the mirror", () => {
    const copy = seededCopy();
    git(copy, "remote", "set-url", "origin", "git@github.com:me/harness.git");
    git(copy, "config", "core.sshCommand", "false");

    const mirror = mirrorHarness({
      clone: copy,
      bareDir: join(root, "harness-origin.git"),
      env: { GIT_CONFIG_COUNT: "2" },
    });

    expect(Object.values(mirror?.env ?? {})).toEqual(
      expect.arrayContaining([
        "git@github.com:me/harness",
        "https://github.com/me/harness",
        "ssh://git@github.com/me/harness",
      ]),
    );
    expect(mirror?.env.GIT_CONFIG_KEY_0).toBeUndefined();
  });

  it("leaves a Harness without an origin as it is", () => {
    const copy = seededCopy();
    git(copy, "remote", "remove", "origin");
    expect(
      mirrorHarness({ clone: copy, bareDir: join(root, "none.git"), env: {} }),
    ).toBeNull();
  });
});
