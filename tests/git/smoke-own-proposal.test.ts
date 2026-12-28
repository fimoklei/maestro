import { execFileSync } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  buildFixtureHarness,
  publishFixtureRelease,
} from "../../scripts/fixture-harness.mjs";
import { seedOwnProposalBranch } from "../../scripts/smoke-own-proposal.mjs";
import { removeGitTempTree } from "../helpers/git-fixture";
import { preparedTree } from "../helpers/prepared-tree";

const fixtureDir = fileURLToPath(
  new URL("../fixtures/fixture-harness", import.meta.url),
);
const BRANCH = "maestro/pr-description";
const SKILL_FILE = ".apm/skills/pr-description/SKILL.md";

describe("the harness-own-proposal scenario's git state", () => {
  let root: string;
  let paths: { work: string; bare: string; clone: string };
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();

  const prepare = preparedTree();

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "maestro-own-proposal-"));
    paths = {
      work: join(root, "work"),
      bare: join(root, "fixture.git"),
      clone: join(root, "clone"),
    };
    await prepare(root, async () => {
      buildFixtureHarness({ fixtureDir, workDir: paths.work });
      publishFixtureRelease({
        workDir: paths.work,
        bareDir: paths.bare,
        release: "v2.0.0",
      });
      execFileSync("git", ["clone", "-q", paths.bare, paths.clone]);
    });
  });

  afterEach(async () => {
    await removeGitTempTree(root);
  });

  it("pushes a branch that adds a skill the default branch lacks", () => {
    seedOwnProposalBranch(paths);

    expect(git(paths.bare, "diff", "--name-status", "main", BRANCH)).toBe(
      `A\t${SKILL_FILE}`,
    );
  });

  it("authors every branch commit with the clone's own email", () => {
    seedOwnProposalBranch(paths);

    const authors = git(paths.bare, "log", "--format=%ae", `main..${BRANCH}`);
    expect(authors).not.toBe("");
    expect(new Set(authors.split("\n"))).toEqual(
      new Set([git(paths.clone, "config", "--get", "user.email")]),
    );
  });

  it("leaves the clone holding the proposed copy, so a withdrawal deletes it", async () => {
    seedOwnProposalBranch(paths);

    expect(await readFile(join(paths.clone, SKILL_FILE), "utf8")).toBe(
      `${git(paths.bare, "show", `${BRANCH}:${SKILL_FILE}`)}\n`,
    );
  });
});
