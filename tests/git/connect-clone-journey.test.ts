// The GitHub URL is redirected to a local bare repo with `url.<path>.insteadOf`
// through git's env config channel, so the journey stays offline.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { removeGitTempTree, stubGitConfig } from "../helpers/git-fixture";
import { nodeApp } from "../helpers/node-app";
import { preparedTree } from "../helpers/prepared-tree";
import { realForm } from "../helpers/real-form";

const run = promisify(execFile);

const GITHUB_URL = "https://github.com/acme/harness";

const MISSING_URL = "https://github.com/fimoklei/does-not-exist";

const IDENTITY = {
  GIT_AUTHOR_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.invalid",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.invalid",
};

describe("joining a Harness by its GitHub url", () => {
  let base: string;
  let home: string;
  let remote: string;

  const git = (cwd: string, ...args: string[]) =>
    run("git", args, { cwd, env: { ...process.env, ...IDENTITY } });

  const prepare = preparedTree();

  beforeEach(async () => {
    // On macOS the temp dir is a symlink, and connect stores the real path.
    base = await realForm(await mkdtemp(join(tmpdir(), "maestro-join-")));
    home = `${base}/home`;
    remote = join(base, "remote.git");
    await prepare(base, async () => {
      await mkdir(home);
      await run("git", ["init", "--bare", "-b", "main", remote]);

      const seed = join(base, "seed");
      await mkdir(join(seed, ".apm", "skills", "tdd"), { recursive: true });
      await writeFile(join(seed, "apm.yml"), "dependencies: []\n", "utf8");
      await writeFile(
        join(seed, ".apm", "skills", "tdd", "SKILL.md"),
        "---\nname: tdd\ndescription: Test-driven development loop\n---\n\n# tdd\n",
        "utf8",
      );
      await git(seed, "init", "-b", "main");
      await git(seed, "add", ".");
      await git(seed, "commit", "-m", "harness");
      await git(seed, "remote", "add", "origin", remote);
      await git(seed, "push", "origin", "main");
    });

    // Reaches every git this process starts and survives apm's
    // `GIT_CONFIG_GLOBAL` isolation.
    stubGitConfig([
      [`url.${remote}.insteadOf`, GITHUB_URL],
      // A redirect at a missing repository, so the failing clone stays local.
      [`url.${join(base, "gone.git")}.insteadOf`, MISSING_URL],
      ["core.autocrlf", "false"],
    ]);
  });

  afterEach(async () => {
    await removeGitTempTree(base);
  });

  const makeApp = () => nodeApp({ HOME: home, MAESTRO_HOME: base });

  function postConnect(app: ReturnType<typeof makeApp>, body: unknown) {
    return app.request("/api/inventory/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("clones the url into a folder named after the repository and joins it", async () => {
    const res = await postConnect(makeApp(), { path: GITHUB_URL });

    expect(res.status).toBe(200);
    // A fresh clone has no `refs/maestro/tags` until the Harness view
    // fetches (#841).
    expect(await res.json()).toEqual({
      outcome: "joined",
      inventoryPath: `${home}/harness`,
      primitiveCount: 0,
    });
  });

  it("leaves the clone on disk with a resolvable default branch", async () => {
    await postConnect(makeApp(), { path: GITHUB_URL });
    const clone = `${home}/harness`;

    expect(await readFile(join(clone, "apm.yml"), "utf8")).toBe(
      "dependencies: []\n",
    );
    const { stdout } = await run("git", [
      "-C",
      clone,
      "symbolic-ref",
      "refs/remotes/origin/HEAD",
    ]);
    expect(stdout.trim()).toBe("refs/remotes/origin/main");
  });

  it("keeps the local clone and GitHub repository after joining", async () => {
    const app = makeApp();

    await postConnect(app, { path: GITHUB_URL });

    const res = await app.request("/api/inventory/config");
    expect(await res.json()).toEqual({
      inventoryPath: `${home}/harness`,
      githubRepository: "acme/harness",
      github: {
        kind: "link",
        url: "https://github.com/acme/harness",
      },
    });
  });

  it("refuses a non-GitHub remote url without cloning anything", async () => {
    const res = await postConnect(makeApp(), {
      path: "https://gitlab.com/acme/harness",
    });

    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe(
      "not-a-github-url",
    );
    await expect(readFile(join(home, "harness", "apm.yml"))).rejects.toThrow();
  });

  // git writes the clone url to disk, so a token is refused before git runs.
  it("refuses a url carrying a token, so git never sees or stores it", async () => {
    const res = await postConnect(makeApp(), {
      path: "https://user:t0ken@github.com/acme/harness",
    });

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("url-carries-credentials");
    expect(JSON.stringify(body)).not.toContain("t0ken");
    await expect(
      readFile(join(home, "harness", ".git", "config")),
    ).rejects.toThrow();
  });

  // Missing, private and mistyped share one code (#555).
  it("reports a GitHub url that cannot be cloned without exposing git's output", async () => {
    const res = await postConnect(makeApp(), {
      path: MISSING_URL,
    });

    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("clone-unavailable");
    expect(JSON.stringify(body)).not.toContain(base);
  });

  describe("choosing where the clone lands", () => {
    it("clones into a chosen parent instead of the home ceiling", async () => {
      const parent = `${home}/Projects`;
      await mkdir(parent);

      const res = await postConnect(makeApp(), { path: GITHUB_URL, parent });

      expect(res.status).toBe(200);
      expect(
        ((await res.json()) as { inventoryPath: string }).inventoryPath,
      ).toBe(`${parent}/harness`);
      expect(await readFile(join(parent, "harness", "apm.yml"), "utf8")).toBe(
        "dependencies: []\n",
      );
    });

    it("refuses a parent folder that does not exist", async () => {
      const res = await postConnect(makeApp(), {
        path: GITHUB_URL,
        parent: join(home, "nowhere"),
      });

      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe(
        "invalid-parent",
      );
    });

    it("connects an existing clone of the same repository instead of re-cloning", async () => {
      await postConnect(makeApp(), { path: GITHUB_URL });
      const clone = `${home}/harness`;
      await writeFile(join(clone, "MARKER"), "mine\n", "utf8");

      const res = await postConnect(makeApp(), { path: GITHUB_URL });

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        outcome: "found",
        inventoryPath: clone,
        primitiveCount: 0,
      });
      expect(await readFile(join(clone, "MARKER"), "utf8")).toBe("mine\n");
    });

    it("refuses a destination occupied by something else and leaves it alone", async () => {
      const occupied = join(home, "harness");
      await mkdir(occupied);
      await writeFile(join(occupied, "notes.txt"), "mine\n", "utf8");

      const res = await postConnect(makeApp(), { path: GITHUB_URL });

      expect(res.status).toBe(409);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("destination-occupied");
      expect(JSON.stringify(body)).not.toContain(base);
      expect(await readFile(join(occupied, "notes.txt"), "utf8")).toBe(
        "mine\n",
      );
    });

    // An interrupted clone: a remote and no commit at HEAD.
    it("reports a partial clone and leaves it on disk", async () => {
      const partial = join(home, "harness");
      await run("git", ["init", "-b", "main", partial]);
      await run("git", ["-C", partial, "remote", "add", "origin", GITHUB_URL]);

      const res = await postConnect(makeApp(), { path: GITHUB_URL });

      expect(res.status).toBe(409);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("destination-partial-clone");
      expect(JSON.stringify(body)).not.toContain(base);
      await expect(
        readFile(join(partial, ".git", "config"), "utf8"),
      ).resolves.toContain("origin");
    });

    it("reports a commitless repository of another origin as occupied", async () => {
      const other = join(home, "harness");
      await run("git", ["init", "-b", "main", other]);
      await run("git", [
        "-C",
        other,
        "remote",
        "add",
        "origin",
        "https://github.com/someone/else",
      ]);

      const res = await postConnect(makeApp(), { path: GITHUB_URL });

      expect(res.status).toBe(409);
      expect(((await res.json()) as { error: string }).error).toBe(
        "destination-occupied",
      );
    });
  });
});
