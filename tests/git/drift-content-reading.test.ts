import { execFile } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  DeployedLocation,
  HarnessFetchGate,
  HarnessGitAdapter,
  NodeFileSystem,
  ReadDrift,
  ReleasedContentReader,
} from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { removeGitTempTree } from "../helpers/git-fixture";
import { preparedTree } from "../helpers/prepared-tree";

// A release moves the latest tag for every skill at once; only the
// content reading separates the one that changed.
const run = promisify(execFile);

const ORIGIN_URL = "https://github.com/fimoklei/harness.git";

const IDENTITY = {
  GIT_AUTHOR_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.invalid",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.invalid",
};

const git = (cwd: string, args: string[]) =>
  run("git", args, { cwd, env: { ...process.env, ...IDENTITY } });

const writeSkill = async (root: string, name: string, body: string) => {
  const dir = join(root, ".apm/skills", name);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "SKILL.md"), body);
};

const lockfile = (names: string[], ref: string) =>
  `lockfile_version: '1'\ndependencies:\n${names
    .map(
      (name) =>
        `- repo_url: fimoklei/harness\n  host: github.com\n  resolved_ref: ${ref}\n  virtual_path: .apm/skills/${name}\n  package_type: claude_skill\n`,
    )
    .join("")}`;

describe("the content reading beside apm's Behind", () => {
  let tree: string;
  let harness: string;
  let repo: string;

  const prepare = preparedTree();

  beforeEach(async () => {
    tree = await mkdtemp(join(tmpdir(), "maestro-drift-content-"));
    const remote = join(tree, "origin.git");
    harness = join(tree, "harness");
    repo = join(tree, "repo");
    await prepare(tree, async () => {
      await mkdir(remote);
      await mkdir(harness);
      await mkdir(repo);

      await git(remote, ["init", "--bare", "--initial-branch=main", "."]);
      await git(harness, ["init", "--initial-branch=main", "."]);
      await git(harness, ["remote", "add", "origin", ORIGIN_URL]);
      // The rewrite is transport only: `remote.origin.url` still reads github.com.
      await git(harness, ["config", `url.${remote}.insteadOf`, ORIGIN_URL]);

      await writeSkill(harness, "workflow-commit", "commit v1\n");
      await writeSkill(harness, "tdd", "tdd v1\n");
      await git(harness, ["add", "-A"]);
      await git(harness, ["commit", "-m", "first release"]);
      await git(harness, ["tag", "v0.2.0"]);

      await writeSkill(harness, "tdd", "tdd v2\n");
      await git(harness, ["add", "-A"]);
      await git(harness, ["commit", "-m", "second release"]);
      await git(harness, ["tag", "v0.3.0"]);

      await git(harness, ["push", "origin", "main", "--tags"]);
      await git(harness, ["tag", "-d", "v0.2.0"]);
      await git(harness, ["tag", "-d", "v0.3.0"]);

      await writeFile(
        join(repo, "apm.lock.yaml"),
        lockfile(["workflow-commit", "tdd"], "v0.2.0"),
      );
    });
  });

  afterEach(async () => {
    await removeGitTempTree(tree);
  });

  const readDriftFor = (root: string | undefined, behind: string[]) => {
    const harnessGit = new HarnessGitAdapter({
      released: new ReleasedContentReader(),
      platform: process.platform,
    });
    const gate = new HarnessFetchGate({
      git: harnessGit,
      freshness: {
        read: async () => ({ outcome: null, lastFetchedAt: null }),
        record: async () => {},
      },
      now: () => new Date(),
      fetched: () => {},
    });
    return new ReadDrift({
      drift: {
        execute: async () => ({
          ok: true,
          behind: behind.map((name) => ({
            name,
            current: "v0.2.0",
            latest: "v0.3.0",
          })),
        }),
      },
      fs: new NodeFileSystem(process.platform),
      location: new DeployedLocation({}, (path) => path, process.platform),
      resolveRoot: async () => root,
      git: harnessGit,
      fetchHarness: (harnessRoot) => gate.fetchFresh(harnessRoot),
    }).execute({ target: { kind: "repo", repoPath: repo } });
  };

  it("separates the skill that moved in the release from the one that did not", async () => {
    const result = await readDriftFor(harness, ["workflow-commit", "tdd"]);

    expect(result).toEqual({
      ok: true,
      behind: [
        {
          name: "workflow-commit",
          current: "v0.2.0",
          latest: "v0.3.0",
          reading: "older-tag",
        },
        { name: "tdd", current: "v0.2.0", latest: "v0.3.0", reading: "behind" },
      ],
    });
  });

  it("reads a behind root package as its moved skills alone, never under its own name", async () => {
    await writeFile(
      join(repo, "apm.lock.yaml"),
      `lockfile_version: '1'\ndependencies:\n- repo_url: fimoklei/harness\n  name: harness\n  host: github.com\n  resolved_ref: v0.2.0\n  package_type: apm_package\n  deployed_files:\n${[
        "workflow-commit",
        "tdd",
      ]
        .map(
          (name) =>
            `  - .claude/skills/${name}\n  - .claude/skills/${name}/SKILL.md\n`,
        )
        .join("")}`,
    );

    const result = await readDriftFor(harness, ["harness"]);

    expect(result).toEqual({
      ok: true,
      behind: [
        { name: "tdd", current: "v0.2.0", latest: "v0.3.0", reading: "behind" },
      ],
    });
  });

  it("falls back to behind when no harness is connected", async () => {
    const result = await readDriftFor(undefined, ["workflow-commit"]);

    expect(result).toMatchObject({ behind: [{ reading: "behind" }] });
  });
});
