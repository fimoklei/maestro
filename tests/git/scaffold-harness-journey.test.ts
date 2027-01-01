// Offline: an empty bare repo with an unborn `trunk`, reached by its GitHub
// URL through `url.<path>.insteadOf`.
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stubMissingGitIdentity } from "../helpers/git-fixture";
import {
  CANONICAL_FILES,
  DEFAULT_BRANCH,
  GITHUB_URL,
  useScaffoldSandbox,
} from "../helpers/scaffold-sandbox";

describe("scaffolding a Harness into an empty GitHub repository", () => {
  const sandbox = useScaffoldSandbox();
  const {
    git,
    read,
    makeApp,
    post,
    offerFor,
    connect,
    colleaguePushes,
    setUpWithoutPush,
    stateOfClone,
    expectRefusedUnchanged,
    found,
  } = sandbox;

  it("clones an empty repository and offers to scaffold it", async () => {
    const offered = await offerFor(makeApp());

    expect(offered).toBe(sandbox.clone);
    expect(await read(sandbox.clone, "symbolic-ref", "HEAD")).toBe(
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
      inventoryPath: sandbox.clone,
      primitiveCount: 0,
    });

    for (const file of CANONICAL_FILES) {
      expect(await readFile(join(sandbox.clone, file), "utf8")).toBeDefined();
    }
    expect(await readFile(join(sandbox.clone, "apm.yml"), "utf8")).toContain(
      "name: team-harness",
    );
    const workflow = await readFile(
      join(sandbox.clone, ".github/workflows/skill-check.yml"),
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

    expect(await read(sandbox.clone, "rev-list", "--count", "HEAD")).toBe("1");
    expect(
      (await read(sandbox.clone, "show", "--name-only", "--format=", "HEAD"))
        .split("\n")
        .sort(),
    ).toEqual(CANONICAL_FILES);

    expect(
      await read(sandbox.remote, "rev-parse", `refs/heads/${DEFAULT_BRANCH}`),
    ).toBe(await read(sandbox.clone, "rev-parse", "HEAD"));
    await expect(
      git(sandbox.remote, "rev-parse", "refs/heads/main"),
    ).rejects.toThrow();
  });

  it("sets upstream tracking on the pushed branch, so a later pull needs no flag", async () => {
    const app = makeApp();

    await post(app, "/api/harness/scaffold", { path: await offerFor(app) });

    expect(
      await read(
        sandbox.clone,
        "rev-parse",
        "--abbrev-ref",
        `${DEFAULT_BRANCH}@{upstream}`,
      ),
    ).toBe(`origin/${DEFAULT_BRANCH}`);
  });

  it("creates no tag, locally or on the remote", async () => {
    const app = makeApp();

    await post(app, "/api/harness/scaffold", { path: await offerFor(app) });

    expect(await read(sandbox.clone, "tag", "--list")).toBe("");
    expect(await read(sandbox.remote, "for-each-ref", "refs/tags")).toBe("");
  });

  it("sets the local origin/HEAD the empty clone never got", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    // The push does not write it either (#552).
    await expect(
      git(sandbox.clone, "symbolic-ref", "refs/remotes/origin/HEAD"),
    ).rejects.toThrow();

    await post(app, "/api/harness/scaffold", { path: offered });

    expect(
      await read(sandbox.clone, "symbolic-ref", "refs/remotes/origin/HEAD"),
    ).toBe(`refs/remotes/origin/${DEFAULT_BRANCH}`);
  });

  it("leaves unrelated staged and dirty work untouched", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    await writeFile(join(sandbox.clone, "staged.txt"), "mine\n", "utf8");
    await writeFile(join(sandbox.clone, "dirty.txt"), "also mine\n", "utf8");
    await git(sandbox.clone, "add", "--", "staged.txt");

    await post(app, "/api/harness/scaffold", { path: offered });

    const status = await read(sandbox.clone, "status", "--porcelain");
    expect(status).toContain("A  staged.txt");
    expect(status).toContain("?? dirty.txt");
    expect(
      await read(sandbox.clone, "show", "--name-only", "--format=", "HEAD"),
    ).not.toContain("staged.txt");
    expect(await readFile(join(sandbox.clone, "dirty.txt"), "utf8")).toBe(
      "also mine\n",
    );
  });

  // The clone must be back where it started for the retry to mean anything.
  it("removes a half-written scaffold when the commit fails, so a retry works", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    const hook = join(sandbox.clone, ".git", "hooks", "pre-commit");
    await writeFile(hook, "#!/bin/sh\nexit 1\n", {
      encoding: "utf8",
      mode: 0o755,
    });

    const failed = await post(app, "/api/harness/scaffold", { path: offered });

    expect(failed.status).toBe(422);
    expect(await failed.json()).toMatchObject({ error: "commit-failed" });
    for (const file of CANONICAL_FILES) {
      await expect(
        readFile(join(sandbox.clone, file), "utf8"),
      ).rejects.toThrow();
    }
    expect(await read(sandbox.clone, "status", "--porcelain")).toBe("");

    await rm(hook);

    const retry = await post(app, "/api/harness/scaffold", { path: offered });

    expect(retry.status).toBe(200);
    expect(await read(sandbox.clone, "rev-list", "--count", "HEAD")).toBe("1");
  });

  it("leaves the repository's own CONTRIBUTING.md as it was when the commit fails", async () => {
    await colleaguePushes({ "CONTRIBUTING.md": "our own policy\n" });
    const app = makeApp();
    const offered = await offerFor(app);
    await writeFile(
      join(sandbox.clone, "CONTRIBUTING.md"),
      "our own policy, edited\n",
      "utf8",
    );
    await writeFile(
      join(sandbox.clone, ".git", "hooks", "pre-commit"),
      "#!/bin/sh\nexit 1\n",
      { encoding: "utf8", mode: 0o755 },
    );
    const before = await stateOfClone();

    const failed = await post(app, "/api/harness/scaffold", { path: offered });

    expect(await failed.json()).toEqual({ error: "commit-failed" });
    expect(await stateOfClone()).toEqual(before);
  });

  it("asks for a git author before it writes a file, so a retry works once one is set", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    stubMissingGitIdentity();

    const refused = await post(app, "/api/harness/scaffold", { path: offered });

    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ error: "git-identity-missing" });
    expect(await read(sandbox.clone, "status", "--porcelain")).toBe("");

    await git(sandbox.clone, "config", "user.name", "Fixture");
    await git(sandbox.clone, "config", "user.email", "fixture@example.invalid");

    const retry = await post(app, "/api/harness/scaffold", { path: offered });

    expect(retry.status).toBe(200);
  });

  it("publishes a Harness that is already committed without asking for a git author", async () => {
    await setUpWithoutPush();
    const app = makeApp();
    const offered = await offerFor(app);
    stubMissingGitIdentity();

    const published = await post(app, "/api/harness/scaffold", {
      path: offered,
    });

    expect(published.status).toBe(200);
  });

  // The route pushes with the machine's credentials, so the path is not
  // the client's to pick (#556).
  it("refuses a repository the gate never offered, without touching it", async () => {
    const app = makeApp();
    const sneaked = join(sandbox.home, "sneaked");
    await git(sandbox.home, "clone", "--", GITHUB_URL, sneaked);

    const res = await post(app, "/api/harness/scaffold", { path: sneaked });

    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "not-offered" });
    await expect(readFile(join(sneaked, "apm.yml"), "utf8")).rejects.toThrow();
    await expect(git(sneaked, "rev-parse", "HEAD")).rejects.toThrow();
  });

  it("names the repository-relative path of an entry it would overwrite", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    await mkdir(join(sandbox.clone, ".github", "workflows"), {
      recursive: true,
    });

    const res = await post(app, "/api/harness/scaffold", { path: offered });

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "path-occupied",
      path: ".github",
    });
    await expect(
      readFile(join(sandbox.clone, "apm.yml"), "utf8"),
    ).rejects.toThrow();
    await expect(git(sandbox.clone, "rev-parse", "HEAD")).rejects.toThrow();
  });

  it("reports a rejected push as a normal outcome and keeps the local commit", async () => {
    const app = makeApp();
    const offered = await offerFor(app);
    await writeFile(
      join(sandbox.remote, "hooks", "pre-receive"),
      "#!/bin/sh\nexit 1\n",
      { encoding: "utf8", mode: 0o755 },
    );

    const res = await post(app, "/api/harness/scaffold", { path: offered });

    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: string }).error).toBe(
      "push-rejected",
    );
    expect(await read(sandbox.clone, "rev-list", "--count", "HEAD")).toBe("1");
    expect(await read(sandbox.remote, "for-each-ref", "refs/heads")).toBe("");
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
    const inside = join(sandbox.clone, "docs");
    await mkdir(inside);

    const offer = await post(app, "/api/inventory/connect", { path: inside });
    expect(((await offer.json()) as { error: string }).error).toBe(
      "not-an-inventory",
    );

    const res = await post(app, "/api/harness/scaffold", { path: inside });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("not-offered");
    await expect(readFile(join(inside, "apm.yml"), "utf8")).rejects.toThrow();
    await expect(git(sandbox.clone, "rev-parse", "HEAD")).rejects.toThrow();
  });

  it("refuses to scaffold a plain directory the gate never offered", async () => {
    const plain = join(sandbox.base, "just-a-folder");
    await mkdir(plain);

    const res = await post(makeApp(), "/api/harness/scaffold", { path: plain });

    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toBe("not-offered");
  });

  describe("connecting the same URL again", () => {
    it("offers a set-up that never reached GitHub again and pushes the commit that is there", async () => {
      await setUpWithoutPush();
      const setUp = await read(sandbox.clone, "rev-parse", "HEAD");

      const app = makeApp();
      const res = await post(app, "/api/harness/scaffold", {
        path: await offerFor(app),
      });

      expect(await res.json()).toMatchObject({
        outcome: "scaffolded",
        inventoryPath: sandbox.clone,
      });
      expect(await read(sandbox.remote, "rev-parse", DEFAULT_BRANCH)).toBe(
        setUp,
      );
      expect(
        await read(sandbox.remote, "rev-list", "--count", DEFAULT_BRANCH),
      ).toBe("1");
      expect(await connect(makeApp())).toMatchObject(found());
    });

    it.each([DEFAULT_BRANCH, "main"])(
      "connects the Harness a colleague set up on %s after the empty clone was made",
      async (branch) => {
        await offerFor(makeApp());
        await writeFile(join(sandbox.clone, "draft.md"), "mine\n", "utf8");
        await writeFile(join(sandbox.clone, "staged.md"), "mine\n", "utf8");
        await git(sandbox.clone, "add", "--", "staged.md");
        await colleaguePushes({ "apm.yml": "dependencies: []\n" }, branch);

        expect(await connect(makeApp())).toMatchObject(found());

        expect(await read(sandbox.clone, "rev-parse", "HEAD")).toBe(
          await read(sandbox.remote, "rev-parse", branch),
        );
        expect(
          await read(sandbox.clone, "rev-parse", "--abbrev-ref", "@{upstream}"),
        ).toBe(`origin/${branch}`);
        expect(await read(sandbox.clone, "status", "--porcelain")).toBe(
          "A  staged.md\n?? draft.md",
        );
      },
    );

    it("refuses a clone whose set-up commit GitHub does not have, and connects once it is moved", async () => {
      await setUpWithoutPush();
      await colleaguePushes({ "apm.yml": "dependencies: []\n" });

      await expectRefusedUnchanged();

      await rename(sandbox.clone, join(sandbox.base, "moved"));
      expect(await connect(makeApp())).toMatchObject({
        status: 200,
        body: { outcome: "joined", inventoryPath: sandbox.clone },
      });
    });

    it.each(["untracked", "staged", "ignored"])(
      "keeps the %s file in an empty clone that the Harness would replace",
      async (kind) => {
        await offerFor(makeApp());
        await writeFile(join(sandbox.clone, "notes.md"), "mine\n", "utf8");
        if (kind === "staged")
          await git(sandbox.clone, "add", "--", "notes.md");
        if (kind === "ignored") {
          await writeFile(
            join(sandbox.clone, ".git", "info", "exclude"),
            "notes.md\n",
            "utf8",
          );
        }
        await colleaguePushes({
          "apm.yml": "dependencies: []\n",
          "notes.md": "theirs\n",
        });

        await expectRefusedUnchanged();

        expect(await readFile(join(sandbox.clone, "notes.md"), "utf8")).toBe(
          "mine\n",
        );
      },
    );

    it("reports a repository it cannot read and keeps the clone as it is", async () => {
      await offerFor(makeApp());
      const before = await stateOfClone();
      await rename(sandbox.remote, join(sandbox.base, "gone.git"));

      expect(await connect(makeApp())).toEqual({
        status: 422,
        body: { error: "clone-unavailable" },
      });
      expect(await stateOfClone()).toEqual(before);
    });

    it("names an uncommitted apm.yml that blocks the set-up", async () => {
      await offerFor(makeApp());
      await writeFile(join(sandbox.clone, "apm.yml"), "mine\n", "utf8");

      const app = makeApp();
      const res = await post(app, "/api/harness/scaffold", {
        path: await offerFor(app),
      });

      expect(await res.json()).toEqual({
        error: "path-occupied",
        path: "apm.yml",
      });
      expect(await readFile(join(sandbox.clone, "apm.yml"), "utf8")).toBe(
        "mine\n",
      );
    });

    it("names an uncommitted apm.yml that blocks the set-up after a colleague pushed other files", async () => {
      await offerFor(makeApp());
      await writeFile(join(sandbox.clone, "apm.yml"), "mine\n", "utf8");
      await colleaguePushes({ "README.md": "theirs\n" });

      const app = makeApp();
      const res = await post(app, "/api/harness/scaffold", {
        path: await offerFor(app),
      });

      expect(await res.json()).toEqual({
        error: "path-occupied",
        path: "apm.yml",
      });
      expect(await readFile(join(sandbox.clone, "apm.yml"), "utf8")).toBe(
        "mine\n",
      );
      expect(
        await read(sandbox.remote, "rev-list", "--count", DEFAULT_BRANCH),
      ).toBe("1");
    });

    it("answers a connect by folder from the clone alone", async () => {
      await setUpWithoutPush();
      await colleaguePushes({ "apm.yml": "dependencies: []\n" });

      expect(await connect(makeApp(), sandbox.clone)).toEqual({
        status: 422,
        body: { error: "no-default-branch" },
      });
    });
  });
});
