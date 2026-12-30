// Offline: an empty bare repo with an unborn `trunk`, reached by its GitHub
// URL through `url.<path>.insteadOf`.
import { execFile } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { removeGitTempTree, stubGitConfig } from "../helpers/git-fixture";
import { nodeApp } from "../helpers/node-app";
import { realForm } from "../helpers/real-form";

const run = promisify(execFile);

const GITHUB_URL = "https://github.com/fimoklei/team-harness";

// Not `main`, so a hardcoded `main` in the scaffold cannot pass.
const DEFAULT_BRANCH = "trunk";

const CANONICAL_FILES = [
  ".apm/skills/.gitkeep",
  ".github/workflows/skill-check.yml",
  ".gitignore",
  "CONTRIBUTING.md",
  "README.md",
  "apm.yml",
];

describe("scaffolding a Harness into an empty GitHub repository", () => {
  let base: string;
  let home: string;
  let remote: string;
  let clone: string;

  const git = (cwd: string, ...args: string[]) => run("git", args, { cwd });

  const read = async (cwd: string, ...args: string[]) =>
    (await git(cwd, ...args)).stdout.trim();

  beforeEach(async () => {
    // On macOS the temp dir is a symlink, and connect stores the real path.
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
    // The commit needs an identity the machine may lack; `.invalid` never
    // resolves (RFC 2606).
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

  it("clones an empty repository and offers to scaffold it", async () => {
    const offered = await offerFor(makeApp());

    expect(offered).toBe(clone);
    expect(await read(clone, "symbolic-ref", "HEAD")).toBe(
      `refs/heads/${DEFAULT_BRANCH}`,
    );
  });

  it("writes the canonical shape, pushes it and lands connected", async () => {
    const app = makeApp();
    const offered = await offerFor(app);

    const res = await post(app, "/api/harness/scaffold", { path: offered });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      outcome: "scaffolded",
      inventoryPath: clone,
      primitiveCount: 0,
    });

    for (const file of CANONICAL_FILES) {
      expect(await readFile(join(clone, file), "utf8")).toBeDefined();
    }
    expect(await readFile(join(clone, "apm.yml"), "utf8")).toContain(
      "name: team-harness",
    );
    const workflow = await readFile(
      join(clone, ".github/workflows/skill-check.yml"),
      "utf8",
    );
    expect(workflow).toContain("ubuntu-latest");
    expect(workflow).toContain("missing-manifest");
    expect(workflow).toContain("invalid-frontmatter");
    expect(workflow).toContain("empty-description");
  });

  it("commits the scaffold once and pushes it to the repository's own default branch", async () => {
    const app = makeApp();

    await post(app, "/api/harness/scaffold", { path: await offerFor(app) });

    expect(await read(clone, "rev-list", "--count", "HEAD")).toBe("1");
    expect(
      (await read(clone, "show", "--name-only", "--format=", "HEAD"))
        .split("\n")
        .sort(),
    ).toEqual(CANONICAL_FILES);

    expect(
      await read(remote, "rev-parse", `refs/heads/${DEFAULT_BRANCH}`),
    ).toBe(await read(clone, "rev-parse", "HEAD"));
    await expect(git(remote, "rev-parse", "refs/heads/main")).rejects.toThrow();
  });

  it("sets upstream tracking on the pushed branch, so a later pull needs no flag", async () => {
    const app = makeApp();

    await post(app, "/api/harness/scaffold", { path: await offerFor(app) });

    expect(
      await read(
        clone,
        "rev-parse",
        "--abbrev-ref",
        `${DEFAULT_BRANCH}@{upstream}`,
      ),
    ).toBe(`origin/${DEFAULT_BRANCH}`);
  });

  it("creates no tag, locally or on the remote", async () => {
    const app = makeApp();

    await post(app, "/api/harness/scaffold", { path: await offerFor(app) });

    expect(await read(clone, "tag", "--list")).toBe("");
    expect(await read(remote, "for-each-ref", "refs/tags")).toBe("");
  });

  it("sets the local origin/HEAD the empty clone never got", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    // The push does not write it either (#552).
    await expect(
      git(clone, "symbolic-ref", "refs/remotes/origin/HEAD"),
    ).rejects.toThrow();

    await post(app, "/api/harness/scaffold", { path: offered });

    expect(await read(clone, "symbolic-ref", "refs/remotes/origin/HEAD")).toBe(
      `refs/remotes/origin/${DEFAULT_BRANCH}`,
    );
  });

  it("leaves unrelated staged and dirty work untouched", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    await writeFile(join(clone, "staged.txt"), "mine\n", "utf8");
    await writeFile(join(clone, "dirty.txt"), "also mine\n", "utf8");
    await git(clone, "add", "--", "staged.txt");

    await post(app, "/api/harness/scaffold", { path: offered });

    const status = await read(clone, "status", "--porcelain");
    expect(status).toContain("A  staged.txt");
    expect(status).toContain("?? dirty.txt");
    expect(
      await read(clone, "show", "--name-only", "--format=", "HEAD"),
    ).not.toContain("staged.txt");
    expect(await readFile(join(clone, "dirty.txt"), "utf8")).toBe(
      "also mine\n",
    );
  });

  // The clone must be back where it started for the retry to mean anything.
  it("removes a half-written scaffold when the commit fails, so a retry works", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    // git refuses an empty ident whatever the config says (git 2.50.1).
    vi.stubEnv("GIT_AUTHOR_NAME", "");
    vi.stubEnv("GIT_AUTHOR_EMAIL", "");
    vi.stubEnv("GIT_COMMITTER_NAME", "");
    vi.stubEnv("GIT_COMMITTER_EMAIL", "");

    const failed = await post(app, "/api/harness/scaffold", { path: offered });

    expect(failed.status).toBe(422);
    expect(await failed.json()).toMatchObject({ error: "commit-failed" });
    for (const file of CANONICAL_FILES) {
      await expect(readFile(join(clone, file), "utf8")).rejects.toThrow();
    }
    expect(await read(clone, "status", "--porcelain")).toBe("");

    vi.stubEnv("GIT_AUTHOR_NAME", "Fixture");
    vi.stubEnv("GIT_AUTHOR_EMAIL", "fixture@example.invalid");
    vi.stubEnv("GIT_COMMITTER_NAME", "Fixture");
    vi.stubEnv("GIT_COMMITTER_EMAIL", "fixture@example.invalid");

    const retry = await post(app, "/api/harness/scaffold", { path: offered });

    expect(retry.status).toBe(200);
    expect(await read(clone, "rev-list", "--count", "HEAD")).toBe("1");
  });

  // The route pushes with the machine's credentials, so the path is not
  // the client's to pick (#556).
  it("refuses a repository the gate never offered, without touching it", async () => {
    const app = makeApp();
    const sneaked = join(home, "sneaked");
    await run("git", ["clone", "--", GITHUB_URL, sneaked]);

    const res = await post(app, "/api/harness/scaffold", { path: sneaked });

    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "not-offered" });
    await expect(readFile(join(sneaked, "apm.yml"), "utf8")).rejects.toThrow();
    await expect(git(sneaked, "rev-parse", "HEAD")).rejects.toThrow();
  });

  it("names the repository-relative path of an entry it would overwrite", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    await mkdir(join(clone, ".github", "workflows"), { recursive: true });

    const res = await post(app, "/api/harness/scaffold", { path: offered });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "path-occupied",
      path: ".github",
    });
    await expect(readFile(join(clone, "apm.yml"), "utf8")).rejects.toThrow();
    await expect(git(clone, "rev-parse", "HEAD")).rejects.toThrow();
  });

  it("reports a rejected push as a normal outcome and keeps the local commit", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    await writeFile(
      join(remote, "hooks", "pre-receive"),
      "#!/bin/sh\nexit 1\n",
      { encoding: "utf8", mode: 0o755 },
    );

    const res = await post(app, "/api/harness/scaffold", { path: offered });

    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: string }).error).toBe(
      "push-rejected",
    );
    expect(await read(clone, "rev-list", "--count", "HEAD")).toBe("1");
    expect(await read(remote, "for-each-ref", "refs/heads")).toBe("");
  });

  it("refuses to scaffold a repository that is already a Harness", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    await post(app, "/api/harness/scaffold", { path: offered });

    const again = await post(app, "/api/harness/scaffold", { path: offered });

    expect(again.status).toBe(409);
    expect(((await again.json()) as { error: string }).error).toBe(
      "already-a-harness",
    );
  });

  // `remote.origin.url` answers from the enclosing repository, so a
  // subdirectory reads as a GitHub clone.
  it("neither offers nor scaffolds a subdirectory of a repository", async () => {
    const app = makeApp();
    await offerFor(app);
    const inside = join(clone, "docs");
    await mkdir(inside);

    const offer = await post(app, "/api/inventory/connect", { path: inside });
    expect(((await offer.json()) as { error: string }).error).toBe(
      "not-an-inventory",
    );

    const res = await post(app, "/api/harness/scaffold", { path: inside });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("not-offered");
    await expect(readFile(join(inside, "apm.yml"), "utf8")).rejects.toThrow();
    await expect(git(clone, "rev-parse", "HEAD")).rejects.toThrow();
  });

  it("refuses to scaffold a plain directory the gate never offered", async () => {
    const plain = join(base, "just-a-folder");
    await mkdir(plain);

    const res = await post(makeApp(), "/api/harness/scaffold", { path: plain });

    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("not-offered");
  });

  describe("connecting the same URL again", () => {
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

    it("offers a set-up that never reached GitHub again and pushes the commit that is there", async () => {
      await setUpWithoutPush();
      const setUp = await read(clone, "rev-parse", "HEAD");

      const app = makeApp();
      const res = await post(app, "/api/harness/scaffold", {
        path: await offerFor(app),
      });

      expect(await res.json()).toMatchObject({
        outcome: "scaffolded",
        inventoryPath: clone,
      });
      expect(await read(remote, "rev-parse", DEFAULT_BRANCH)).toBe(setUp);
      expect(await read(remote, "rev-list", "--count", DEFAULT_BRANCH)).toBe(
        "1",
      );
      expect(await connect(makeApp())).toMatchObject(found());
    });

    it.each([DEFAULT_BRANCH, "main"])(
      "connects the Harness a colleague set up on %s after the empty clone was made",
      async (branch) => {
        await offerFor(makeApp());
        await writeFile(join(clone, "draft.md"), "mine\n", "utf8");
        await writeFile(join(clone, "staged.md"), "mine\n", "utf8");
        await git(clone, "add", "--", "staged.md");
        await colleaguePushes({ "apm.yml": "dependencies: []\n" }, branch);

        expect(await connect(makeApp())).toMatchObject(found());

        expect(await read(clone, "rev-parse", "HEAD")).toBe(
          await read(remote, "rev-parse", branch),
        );
        expect(
          await read(clone, "rev-parse", "--abbrev-ref", "@{upstream}"),
        ).toBe(`origin/${branch}`);
        expect(await read(clone, "status", "--porcelain")).toBe(
          "A  staged.md\n?? draft.md",
        );
      },
    );

    it("refuses a clone whose set-up commit GitHub does not have, and connects once it is moved", async () => {
      await setUpWithoutPush();
      await colleaguePushes({ "apm.yml": "dependencies: []\n" });

      await expectRefusedUnchanged();

      await rename(clone, join(base, "moved"));
      expect(await connect(makeApp())).toMatchObject({
        status: 200,
        body: { outcome: "joined", inventoryPath: clone },
      });
    });

    it.each(["untracked", "staged", "ignored"])(
      "keeps the %s file in an empty clone that the Harness would replace",
      async (kind) => {
        await offerFor(makeApp());
        await writeFile(join(clone, "notes.md"), "mine\n", "utf8");
        if (kind === "staged") await git(clone, "add", "--", "notes.md");
        if (kind === "ignored") {
          await writeFile(
            join(clone, ".git", "info", "exclude"),
            "notes.md\n",
            "utf8",
          );
        }
        await colleaguePushes({
          "apm.yml": "dependencies: []\n",
          "notes.md": "theirs\n",
        });

        await expectRefusedUnchanged();

        expect(await readFile(join(clone, "notes.md"), "utf8")).toBe("mine\n");
      },
    );

    describe("when GitHub had a commit but no Harness", () => {
      beforeEach(async () => {
        await colleaguePushes({ "notes.md": "first\n" });
        await offerFor(makeApp());
      });

      const colleagueContinues = async (files: Record<string, string>) => {
        const colleague = join(base, "colleague");
        await commit(colleague, files, "More from a colleague");
        await git(colleague, "push", remote, DEFAULT_BRANCH);
      };

      it("brings the clone up to date before the offer, so the set-up lands", async () => {
        await colleagueContinues({ "notes.md": "second\n" });

        const app = makeApp();
        const offered = await offerFor(app);

        const tip = await read(remote, "rev-parse", DEFAULT_BRANCH);
        expect(await read(clone, "rev-parse", "HEAD")).toBe(tip);
        const res = await post(app, "/api/harness/scaffold", { path: offered });
        expect(res.status).toBe(200);
        expect(await read(remote, "rev-parse", `${DEFAULT_BRANCH}^`)).toBe(tip);
      });

      it("offers a set-up that never reached GitHub again and pushes the commit that is there", async () => {
        await setUpWithoutPush();
        const setUp = await read(clone, "rev-parse", "HEAD");

        const app = makeApp();
        const res = await post(app, "/api/harness/scaffold", {
          path: await offerFor(app),
        });

        expect(await res.json()).toMatchObject({
          outcome: "scaffolded",
          inventoryPath: clone,
        });
        expect(await read(remote, "rev-parse", DEFAULT_BRANCH)).toBe(setUp);
        expect(await read(remote, "rev-list", "--count", DEFAULT_BRANCH)).toBe(
          "2",
        );
        expect(await connect(makeApp())).toMatchObject(found());
      });

      it("refuses an unpushed set-up once GitHub has a Harness of its own", async () => {
        await setUpWithoutPush();
        await colleagueContinues({ "apm.yml": "dependencies: []\n" });

        await expectRefusedUnchanged();
      });

      it("connects a Harness on another branch without reaching GitHub", async () => {
        await git(clone, "checkout", "-b", "feature");
        await commit(clone, { "apm.yml": "dependencies: []\n" }, "Mine");
        const before = await stateOfClone();
        await rename(remote, join(base, "unreachable.git"));

        expect(await connect(makeApp())).toMatchObject(found());
        expect(await stateOfClone()).toEqual(before);
      });

      it("connects an unpushed set-up by its folder without an offer", async () => {
        await setUpWithoutPush();

        expect(await connect(makeApp(), clone)).toMatchObject(found());
      });

      it("connects the Harness that has landed since", async () => {
        await writeFile(join(clone, "draft.md"), "mine\n", "utf8");
        await colleagueContinues({ "apm.yml": "dependencies: []\n" });

        expect(await connect(makeApp())).toMatchObject(found());
        expect(await readFile(join(clone, "draft.md"), "utf8")).toBe("mine\n");
      });

      it.each(["apm.yml", "other.md"])(
        "refuses instead of stashing an edit that a commit with %s would replace",
        async (alsoPushed) => {
          stubGitConfig([["merge.autoStash", "true"]]);
          await writeFile(join(clone, "notes.md"), "mine\n", "utf8");
          await colleagueContinues({
            "notes.md": "second\n",
            [alsoPushed]: "dependencies: []\n",
          });

          await expectRefusedUnchanged();

          expect(await readFile(join(clone, "notes.md"), "utf8")).toBe(
            "mine\n",
          );
        },
      );

      it("keeps an ignored file that a later commit would replace", async () => {
        await writeFile(
          join(clone, ".git", "info", "exclude"),
          "draft.md\n",
          "utf8",
        );
        await writeFile(join(clone, "draft.md"), "mine\n", "utf8");
        await colleagueContinues({
          "apm.yml": "dependencies: []\n",
          "draft.md": "theirs\n",
        });

        await expectRefusedUnchanged();

        expect(await readFile(join(clone, "draft.md"), "utf8")).toBe("mine\n");
      });

      it("connects a clone on another branch without own commits", async () => {
        await git(clone, "checkout", "-b", "feature");
        await colleagueContinues({ "apm.yml": "dependencies: []\n" });

        expect(await connect(makeApp())).toMatchObject(found());
        expect(await read(clone, "symbolic-ref", "--short", "HEAD")).toBe(
          "feature",
        );
      });

      it("refuses a clone on another branch with its own commit", async () => {
        await git(clone, "checkout", "-b", "feature");
        await commit(clone, { "mine.md": "mine\n" }, "Mine");
        await colleagueContinues({ "apm.yml": "dependencies: []\n" });

        await expectRefusedUnchanged();
      });

      it("leaves a clone alone whose apm.yml was deleted by hand", async () => {
        await colleagueContinues({ "apm.yml": "dependencies: []\n" });
        await connect(makeApp());
        await rm(join(clone, "apm.yml"));
        await colleagueContinues({ "notes.md": "second\n" });

        await expectRefusedUnchanged();
      });
    });

    it("reports a repository it cannot read and keeps the clone as it is", async () => {
      await offerFor(makeApp());
      const before = await stateOfClone();
      await rename(remote, join(base, "gone.git"));

      expect(await connect(makeApp())).toEqual({
        status: 422,
        body: { error: "clone-unavailable" },
      });
      expect(await stateOfClone()).toEqual(before);
    });

    it("names an uncommitted apm.yml that blocks the set-up", async () => {
      await offerFor(makeApp());
      await writeFile(join(clone, "apm.yml"), "mine\n", "utf8");

      const app = makeApp();
      const res = await post(app, "/api/harness/scaffold", {
        path: await offerFor(app),
      });

      expect(await res.json()).toEqual({
        error: "path-occupied",
        path: "apm.yml",
      });
      expect(await readFile(join(clone, "apm.yml"), "utf8")).toBe("mine\n");
    });

    it("names an uncommitted apm.yml that blocks the set-up after a colleague pushed other files", async () => {
      await offerFor(makeApp());
      await writeFile(join(clone, "apm.yml"), "mine\n", "utf8");
      await colleaguePushes({ "README.md": "theirs\n" });

      const app = makeApp();
      const res = await post(app, "/api/harness/scaffold", {
        path: await offerFor(app),
      });

      expect(await res.json()).toEqual({
        error: "path-occupied",
        path: "apm.yml",
      });
      expect(await readFile(join(clone, "apm.yml"), "utf8")).toBe("mine\n");
      expect(await read(remote, "rev-list", "--count", DEFAULT_BRANCH)).toBe(
        "1",
      );
    });

    it("answers a connect by folder from the clone alone", async () => {
      await setUpWithoutPush();
      await colleaguePushes({ "apm.yml": "dependencies: []\n" });

      expect(await connect(makeApp(), clone)).toEqual({
        status: 422,
        body: { error: "no-default-branch" },
      });
    });
  });
});
