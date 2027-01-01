import { execFile } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  HarnessFetchGate,
  type HarnessFreshness,
  HarnessGitAdapter,
  InFlightLocks,
  NodeFileSystem,
  Promote,
  ReleasedContentReader,
} from "@maestro/core";
import { afterEach, beforeEach } from "vitest";
import { removeGitTempTree } from "./git-fixture";
import { preparedTree } from "./prepared-tree";
import { unavailableHarnessReview } from "./stub-review";

const run = promisify(execFile);

const AT = new Date("2026-08-09T12:00:00.000Z");

const ORIGIN_URL = "git@github.com:acme/harness.git";

export function usePromoteSandbox() {
  let base: string;
  let remote: string;
  let root: string;
  let freshness: HarnessFreshness;

  const git = (cwd: string, ...args: string[]) => run("git", args, { cwd });

  const writeSkill = async (name: string, body: string) => {
    await mkdir(join(root, ".apm", "skills", name), { recursive: true });
    await writeFile(
      join(root, ".apm", "skills", name, "SKILL.md"),
      `---\ndescription: ${body}\n---\n`,
      "utf8",
    );
  };

  const promoter = () =>
    new Promote({
      resolveRoot: async () => root,
      fs: new NodeFileSystem(process.platform),
      git: new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }),
      fetchGate: new HarnessFetchGate({
        git: new HarnessGitAdapter({
          released: new ReleasedContentReader(),
          platform: process.platform,
        }),
        freshness: {
          read: async () => freshness,
          record: async (_root, next) => {
            freshness = next;
          },
        },
        now: () => AT,
        fetched: () => {},
      }),
      locks: new InFlightLocks(),
      review: unavailableHarnessReview(),
    });

  const prepare = preparedTree();

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "maestro-harness-promote-"));
    remote = join(base, "remote.git");
    root = join(base, "clone");
    freshness = { outcome: null, lastFetchedAt: null };
    await prepare(base, async () => {
      await run("git", ["init", "--bare", "-b", "main", remote]);
      await git(remote, "config", "user.email", "remote@example.com");
      await git(remote, "config", "user.name", "Remote");
      await run("git", ["clone", remote, root]);
      await git(root, "config", "user.email", "test@example.com");
      await git(root, "config", "user.name", "Test");
      await git(root, "config", `url.${remote}.insteadOf`, ORIGIN_URL);
      await git(root, "remote", "set-url", "origin", ORIGIN_URL);
      await writeSkill("tdd", "as published");
      await writeFile(join(root, "README.md"), "harness\n", "utf8");
      await git(root, "add", ".");
      await git(root, "commit", "-m", "first skill");
      await git(root, "push", "origin", "HEAD:main");
      await new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }).fetch(root);
    });
  }, 30_000);

  afterEach(async () => {
    await removeGitTempTree(base);
  });

  const promoted = async (skill: string, ...args: string[]) =>
    (await git(remote, ...args, `refs/heads/maestro/${skill}`)).stdout.trim();

  return {
    get base() {
      return base;
    },
    get remote() {
      return remote;
    },
    get root() {
      return root;
    },
    get freshness() {
      return freshness;
    },
    git,
    writeSkill,
    promoter,
    promoted,
  };
}
