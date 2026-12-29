import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { InventoryPrimitive } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { removeGitTempTree, stubGitConfig } from "../helpers/git-fixture";
import { nodeApp } from "../helpers/node-app";
import { preparedTree } from "../helpers/prepared-tree";
import { realForm } from "../helpers/real-form";

const run = promisify(execFile);

const GITHUB_URL = "https://github.com/acme/harness";
const UNRELEASED_URL = "https://github.com/acme/unreleased";

const IDENTITY = {
  GIT_AUTHOR_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.invalid",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.invalid",
};

const ALL_RELEASED = { status: 200, names: ["tdd", "pr-review"] };
const NOTHING_RELEASED = { status: 200, names: [] };
const NOT_READ = { status: 503, names: null };

describe("what a Harness released, right after connecting", () => {
  let base: string;
  let home: string;
  let remote: string;
  let unreleased: string;

  const git = (cwd: string, ...args: string[]) =>
    run("git", args, { cwd, env: { ...process.env, ...IDENTITY } });

  const prepare = preparedTree();

  beforeEach(async () => {
    base = await realForm(await mkdtemp(join(tmpdir(), "maestro-released-")));
    home = `${base}/home`;
    remote = join(base, "remote.git");
    unreleased = join(base, "unreleased.git");
    await prepare(base, async () => {
      await mkdir(home);
      const seed = join(base, "seed");
      await mkdir(join(seed, ".apm", "skills", "tdd"), { recursive: true });
      await mkdir(join(seed, ".maestro", "prompts"), { recursive: true });
      await writeFile(join(seed, "apm.yml"), "dependencies: []\n", "utf8");
      await writeFile(
        join(seed, ".apm", "skills", "tdd", "SKILL.md"),
        "---\nname: tdd\ndescription: Test-driven development loop\n---\n\n# tdd\n",
        "utf8",
      );
      await writeFile(
        join(seed, ".maestro", "prompts", "pr-review.md"),
        "---\ndescription: Review a pull request\n---\n\nReview it.\n",
        "utf8",
      );
      await git(seed, "init", "-b", "main");
      await git(seed, "add", ".");
      await git(seed, "commit", "-m", "harness");
      for (const bare of [remote, unreleased]) {
        await run("git", ["init", "--bare", "-b", "main", bare]);
        await git(seed, "push", bare, "main");
      }
      await git(seed, "tag", "v1.0.0");
      await git(seed, "push", remote, "v1.0.0");
    });
    stubGitConfig([
      [`url.${remote}.insteadOf`, GITHUB_URL],
      [`url.${unreleased}.insteadOf`, UNRELEASED_URL],
      ["core.autocrlf", "false"],
    ]);
  });

  afterEach(async () => {
    await removeGitTempTree(base);
  });

  const makeApp = (env: NodeJS.ProcessEnv = {}) =>
    nodeApp({ HOME: home, MAESTRO_HOME: base, ...env });
  type App = ReturnType<typeof makeApp>;

  const cloneAt = async (name: string, url = GITHUB_URL) => {
    const clone = `${home}/${name}`;
    await run("git", ["clone", "-q", url, clone]);
    return clone;
  };

  const connect = async (app: App, path: string) => {
    const response = await app.request("/api/inventory/connect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path }),
    });
    const body = (await response.json()) as { primitiveCount?: number | null };
    return { status: response.status, count: body.primitiveCount };
  };

  const inventory = async (app: App) => {
    const response = await app.request("/api/inventory/primitives");
    const body = (await response.json()) as {
      primitives?: InventoryPrimitive[];
    };
    return {
      status: response.status,
      names: body.primitives?.map(({ name }) => name) ?? null,
    };
  };

  it("lists the released items of an existing clone", async () => {
    const app = makeApp();

    expect(await connect(app, await cloneAt("mine"))).toEqual({
      status: 200,
      count: 2,
    });
    expect(await inventory(app)).toEqual(ALL_RELEASED);
  });

  it("lists the released items of a Harness cloned from its GitHub URL", async () => {
    const app = makeApp();

    expect(await connect(app, GITHUB_URL)).toEqual({ status: 200, count: 2 });
    expect(await inventory(app)).toEqual(ALL_RELEASED);
  });

  it("connects without a count while GitHub cannot be reached, and lists the items on the next read that reaches it", async () => {
    const app = makeApp();
    const clone = await cloneAt("mine");
    await rename(remote, `${remote}.away`);

    expect(await connect(app, clone)).toEqual({ status: 200, count: null });
    expect(await inventory(app)).toEqual(NOT_READ);

    await rename(`${remote}.away`, remote);
    expect(await inventory(app)).toEqual(ALL_RELEASED);
  });

  it("lists the released items of a Harness connected earlier and never fetched", async () => {
    const clone = await cloneAt("mine");

    const app = makeApp({ MAESTRO_INVENTORY_PATH: clone });

    expect(await inventory(app)).toEqual(ALL_RELEASED);
  });

  it("keeps a fetched Harness without a release empty, also without a connection", async () => {
    const app = makeApp();

    expect(await connect(app, UNRELEASED_URL)).toEqual({
      status: 200,
      count: 0,
    });
    await rename(unreleased, `${unreleased}.away`);

    expect(await inventory(app)).toEqual(NOTHING_RELEASED);
  });

  it("lists the last release read without a connection, after another Harness was connected in between", async () => {
    const app = makeApp();
    const clone = await cloneAt("mine");
    await connect(app, clone);
    await connect(app, UNRELEASED_URL);
    await rename(remote, `${remote}.away`);

    expect(await connect(app, clone)).toEqual({ status: 200, count: 2 });
    expect(await inventory(app)).toEqual(ALL_RELEASED);
  });

  it("counts a clone made again at the same path as never read", async () => {
    const app = makeApp();
    const clone = await cloneAt("mine");
    await connect(app, clone);
    await rm(clone, { recursive: true, force: true });
    await cloneAt("mine");
    await rename(remote, `${remote}.away`);

    expect(await inventory(app)).toEqual(NOT_READ);

    await rename(`${remote}.away`, remote);
    expect(await inventory(app)).toEqual(ALL_RELEASED);
  });
});
