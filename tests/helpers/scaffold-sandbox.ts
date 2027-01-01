import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { removeGitTempTree, stubGitConfig } from "./git-fixture";
import { nodeApp } from "./node-app";
import { realForm } from "./real-form";

const run = promisify(execFile);

export const GITHUB_URL = "https://github.com/fimoklei/team-harness";

export const DEFAULT_BRANCH = "trunk";

export const CANONICAL_FILES = [
  ".apm/skills/.gitkeep",
  ".github/workflows/skill-check.yml",
  ".gitignore",
  "CONTRIBUTING.md",
  "README.md",
  "apm.yml",
];

export function useScaffoldSandbox() {
  let base: string;
  let home: string;
  let remote: string;
  let clone: string;

  const git = (cwd: string, ...args: string[]) => run("git", args, { cwd });

  const read = async (cwd: string, ...args: string[]) =>
    (await git(cwd, ...args)).stdout.trim();

  beforeEach(async () => {
    base = await realForm(await mkdtemp(join(tmpdir(), "maestro-scaffold-")));
    home = `${base}/home`;
    remote = join(base, "remote.git");
    clone = `${base}/harnesses/fimoklei/team-harness`;
    await mkdir(home);
    await run("git", [
      "init",
      "--bare",
      `--initial-branch=${DEFAULT_BRANCH}`,
      remote,
    ]);

    stubGitConfig([[`url.${remote}.insteadOf`, GITHUB_URL]]);
    vi.stubEnv("GIT_AUTHOR_NAME", "Fixture");
    vi.stubEnv("GIT_AUTHOR_EMAIL", "fixture@example.invalid");
    vi.stubEnv("GIT_COMMITTER_NAME", "Fixture");
    vi.stubEnv("GIT_COMMITTER_EMAIL", "fixture@example.invalid");
  });

  afterEach(async () => {
    await removeGitTempTree(base);
  });

  const makeApp = () => nodeApp({ HOME: home, MAESTRO_HOME: base });

  const post = (
    app: ReturnType<typeof makeApp>,
    route: string,
    body: unknown,
  ) =>
    app.request(route, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  async function offerFor(app: ReturnType<typeof makeApp>): Promise<string> {
    const res = await post(app, "/api/inventory/connect", { path: GITHUB_URL });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: string; path: string };
    expect(body.error).toBe("scaffoldable");
    return body.path;
  }

  const connect = async (
    app: ReturnType<typeof makeApp>,
    path = GITHUB_URL,
  ) => {
    const res = await post(app, "/api/inventory/connect", { path });
    return { status: res.status, body: (await res.json()) as unknown };
  };

  const commit = async (
    cwd: string,
    files: Record<string, string>,
    message: string,
  ) => {
    for (const [path, contents] of Object.entries(files)) {
      await writeFile(join(cwd, path), contents, "utf8");
      await git(cwd, "add", "--", path);
    }
    await git(cwd, "commit", "-m", message);
  };

  const colleaguePushes = async (
    files: Record<string, string>,
    branch = DEFAULT_BRANCH,
  ) => {
    const colleague = join(base, "colleague");
    await run("git", ["init", "-b", branch, colleague]);
    await commit(colleague, files, "From a colleague");
    await git(colleague, "push", remote, branch);
    await git(remote, "symbolic-ref", "HEAD", `refs/heads/${branch}`);
  };

  const setUpWithoutPush = async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    const hook = join(remote, "hooks", "pre-receive");
    await writeFile(hook, "#!/bin/sh\nexit 1\n", {
      encoding: "utf8",
      mode: 0o755,
    });
    const res = await post(app, "/api/harness/scaffold", { path: offered });
    expect(await res.json()).toMatchObject({ error: "push-rejected" });
    await rm(hook);
  };

  const stateOfClone = async () => ({
    head: await git(clone, "rev-parse", "HEAD").then(
      ({ stdout }) => stdout,
      () => null,
    ),
    branch: await read(clone, "symbolic-ref", "HEAD"),
    refs: await read(clone, "for-each-ref"),
    status: await read(clone, "status", "--porcelain", "--ignored"),
    stashes: await read(clone, "stash", "list"),
  });

  const expectRefusedUnchanged = async () => {
    const before = await stateOfClone();
    for (const app of [makeApp(), makeApp()]) {
      expect(await connect(app)).toEqual({
        status: 409,
        body: { error: "clone-differs-from-github", path: clone },
      });
    }
    expect(await stateOfClone()).toEqual(before);
  };

  const found = () => ({
    status: 200,
    body: { outcome: "found", inventoryPath: clone },
  });

  return {
    get base() {
      return base;
    },
    get remote() {
      return remote;
    },
    get clone() {
      return clone;
    },
    get home() {
      return home;
    },
    git,
    read,
    makeApp,
    post,
    offerFor,
    connect,
    commit,
    colleaguePushes,
    setUpWithoutPush,
    stateOfClone,
    expectRefusedUnchanged,
    found,
  };
}
