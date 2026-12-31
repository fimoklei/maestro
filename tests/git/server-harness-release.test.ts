import { execFile } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { HarnessGitAdapter, ReleasedContentReader } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { receivePackThrough, removeGitTempTree } from "../helpers/git-fixture";
import { nodeApp } from "../helpers/node-app";
import { preparedTree } from "../helpers/prepared-tree";
import { stubReview } from "../helpers/stub-review";

const run = promisify(execFile);

const ORIGIN_URL = "https://github.com/acme/harness.git";

describe("harness release HTTP route", { timeout: 30_000 }, () => {
  let base: string;
  let remote: string;
  let root: string;

  const git = (cwd: string, ...args: string[]) => run("git", args, { cwd });

  const prepare = preparedTree();

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "maestro-server-release-"));
    remote = join(base, "remote.git");
    root = join(base, "clone");
    await prepare(base, async () => {
      await run("git", ["init", "--bare", "-b", "main", remote]);
      await run("git", ["clone", remote, root]);
      await git(root, "config", "user.email", "test@example.com");
      await git(root, "config", "user.name", "Test");
      await git(root, "config", `url.${remote}.insteadOf`, ORIGIN_URL);
      await git(root, "remote", "set-url", "origin", ORIGIN_URL);
      await mkdir(join(root, ".apm", "skills", "tdd"), { recursive: true });
      await writeFile(
        join(root, ".apm", "skills", "tdd", "SKILL.md"),
        "---\ndescription: Test-driven development loop\n---\n",
        "utf8",
      );
      await writeFile(join(root, "apm.yml"), "name: harness\n", "utf8");
      await git(root, "add", ".");
      await git(root, "commit", "-m", "first skill");
      await git(root, "tag", "v0.1.0");
      await git(root, "push", "--tags", "origin", "HEAD:main");
      // A second skill after the tag, so every release here has content (#970).
      await mkdir(join(root, ".apm", "skills", "research"), {
        recursive: true,
      });
      await writeFile(
        join(root, ".apm", "skills", "research", "SKILL.md"),
        "---\ndescription: Research loop\n---\n",
        "utf8",
      );
      await git(root, "add", ".");
      await git(root, "commit", "-m", "second skill");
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

  const makeApp = (harnessPath: string | undefined) =>
    nodeApp(
      {
        HOME: base,
        MAESTRO_HOME: base,
        ...(harnessPath === undefined
          ? {}
          : { MAESTRO_INVENTORY_PATH: harnessPath }),
      },
      { gh: stubReview() },
    );

  const publish = async (app: ReturnType<typeof makeApp>, body: unknown) =>
    app.request("/api/harness/release", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  const headOf = async (cwd: string) =>
    (await git(cwd, "rev-parse", "HEAD")).stdout.trim();

  // A teammate's clone on the same remote: the race every refusal below
  // is about (#521).
  const teammate = async () => {
    const other = join(base, "other");
    await run("git", ["clone", remote, other]);
    await git(other, "config", "user.email", "mate@example.com");
    await git(other, "config", "user.name", "Mate");
    return other;
  };

  // Runs on the remote before it advertises its refs, the only place to
  // take a name after this confirmation's fetch. `"$@"` forwards the repository.
  const takeTagDuringPush = async (name: string, commit: string) => {
    await receivePackThrough(base, root, [
      `git --git-dir="${remote}" tag ${name} ${commit}`,
      'exec git-receive-pack "$@"',
    ]);
  };

  // The plan the author saw, captured before a race is staged.
  const capturePlan = async (app: ReturnType<typeof makeApp>) => {
    const plan = (await (
      await app.request("/api/harness/release-plan")
    ).json()) as {
      previousTag: string | null;
      previousTagCommit: string | null;
      revision: string;
    };
    return {
      previousTag: plan.previousTag,
      previousTagCommit: plan.previousTagCommit,
      revision: plan.revision,
    };
  };

  it("confirms a patch release at the freshly read revision", async () => {
    const app = makeApp(root);
    await app.request("/api/harness/refresh", { method: "POST" });
    const head = await headOf(root);

    const res = await publish(app, {
      step: "patch",
      ...(await capturePlan(app)),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      tag: "v0.1.1",
      revision: head,
    });
    expect(
      (await git(remote, "rev-parse", "refs/tags/v0.1.1")).stdout.trim(),
    ).toBe(head);
  });

  it("renders the quiet post-release state on the next read, without a second refresh", async () => {
    const app = makeApp(root);
    await app.request("/api/harness/refresh", { method: "POST" });

    await publish(app, {
      step: "patch",
      ...(await capturePlan(app)),
    });
    const res = await app.request("/api/harness");

    await expect(res.json()).resolves.toMatchObject({
      latestRelease: { known: true, version: "v0.1.1" },
      releaseState: "released",
    });
  });

  it("leaves the author's checkout, index, and staged work untouched", async () => {
    const app = makeApp(root);
    await app.request("/api/harness/refresh", { method: "POST" });
    const before = await headOf(root);
    await writeFile(join(root, "wip.md"), "work in progress\n", "utf8");
    await git(root, "add", "wip.md");

    await publish(app, {
      step: "patch",
      ...(await capturePlan(app)),
    });

    expect((await git(root, "rev-parse", "HEAD")).stdout.trim()).toBe(before);
    expect((await git(root, "status", "--porcelain")).stdout).toContain(
      "A  wip.md",
    );
  });

  it("takes no harness path from the browser", async () => {
    const app = makeApp(root);
    await app.request("/api/harness/refresh", { method: "POST" });

    const res = await publish(app, {
      step: "patch",
      ...(await capturePlan(app)),
      path: "/etc",
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ tag: "v0.1.1" });
  });

  it("rejects a request without a valid version step", async () => {
    const app = makeApp(root);

    const res = await publish(app, {
      step: "sideways",
      previousTag: "v0.1.0",
      previousTagCommit: await headOf(root),
      revision: await headOf(root),
    });

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe("invalid-body");
  });

  it("rejects a confirmation that names no revision at all", async () => {
    const app = makeApp(root);

    const res = await publish(app, { step: "patch", previousTag: "v0.1.0" });

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe("invalid-body");
  });

  it("refuses a confirmation whose previous tag no longer matches the remote", async () => {
    const app = makeApp(root);
    await app.request("/api/harness/refresh", { method: "POST" });

    const res = await publish(app, {
      step: "patch",
      previousTag: "v9.9.9",
      previousTagCommit: await headOf(root),
      revision: await headOf(root),
    });

    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe("plan-changed");
  });

  it("refuses with a readable error when no harness is connected", async () => {
    const app = makeApp(undefined);

    const res = await publish(app, {
      step: "patch",
      previousTag: "v0.1.0",
      previousTagCommit: "0".repeat(40),
      revision: "0".repeat(40),
    });

    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe("not-configured");
  });

  describe("a remote that moved under the plan", () => {
    // Every refusal answers with the replacing plan, so the dialog can
    // take a new confirmation (#521).
    type Refusal = {
      error: string;
      message: string;
      plan?: {
        previousTag: string | null;
        previousTagCommit: string | null;
        revision: string;
      };
    };

    it("refuses a plan the branch tip has moved past, and recomputes it", async () => {
      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });
      const plan = await capturePlan(app);
      const other = await teammate();
      await writeFile(join(other, "theirs.md"), "theirs\n", "utf8");
      await git(other, "add", ".");
      await git(other, "commit", "-m", "their commit");
      await git(other, "push", "origin", "HEAD:main");

      const res = await publish(app, {
        step: "patch",
        ...plan,
      });

      expect(res.status).toBe(409);
      const body = (await res.json()) as Refusal;
      expect(body.error).toBe("plan-changed");
      expect(body.plan?.revision).toBe(await headOf(other));
      await expect(
        git(remote, "rev-parse", "refs/tags/v0.1.1"),
      ).rejects.toThrow();
    });

    it("refuses a plan a higher tag appeared under, and recomputes from that tag", async () => {
      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });
      const plan = await capturePlan(app);
      const other = await teammate();
      await git(other, "tag", "v0.2.0");
      await git(other, "push", "--tags", "origin");

      const res = await publish(app, {
        step: "patch",
        ...plan,
      });

      expect(res.status).toBe(409);
      const body = (await res.json()) as Refusal;
      expect(body.error).toBe("plan-changed");
      expect(body.plan?.previousTag).toBe("v0.2.0");
    });

    it("refuses a plan whose previous tag was force-moved under the same name", async () => {
      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });
      const plan = await capturePlan(app);
      const other = await teammate();
      await git(other, "checkout", "-b", "side");
      await writeFile(join(other, "side.md"), "side\n", "utf8");
      await git(other, "add", ".");
      await git(other, "commit", "-m", "side commit");
      await git(other, "tag", "-f", "v0.1.0");
      await git(other, "push", "--force", "origin", "HEAD:refs/heads/side");
      await git(other, "push", "--force", "--tags", "origin");

      const res = await publish(app, { step: "patch", ...plan });

      expect(res.status).toBe(409);
      const body = (await res.json()) as Refusal;
      expect(body.error).toBe("plan-changed");
      expect(body.plan?.previousTag).toBe("v0.1.0");
      expect(body.plan?.previousTagCommit).toBe(await headOf(other));
      await expect(
        git(remote, "rev-parse", "refs/tags/v0.1.1"),
      ).rejects.toThrow();
    });

    it("refuses a confirmation whose own version the remote already carries", async () => {
      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });
      const plan = await capturePlan(app);
      const other = await teammate();
      await git(other, "tag", "v0.1.1");
      await git(other, "push", "--tags", "origin");

      const res = await publish(app, {
        step: "patch",
        ...plan,
      });

      expect(res.status).toBe(409);
      const body = (await res.json()) as Refusal;
      expect(body.error).toBe("plan-changed");
      expect(body.plan?.previousTag).toBe("v0.1.1");
    });

    it("reports a version taken after this confirmation's own read as retryable", async () => {
      // The name is taken between this confirmation's fetch and its push (#521).
      // A commit off the default branch, so the tip itself never moves.
      const other = await teammate();
      await git(other, "checkout", "-b", "side");
      await writeFile(join(other, "side.md"), "side\n", "utf8");
      await git(other, "add", ".");
      await git(other, "commit", "-m", "side commit");
      await git(other, "push", "origin", "HEAD:refs/heads/side");
      const sideCommit = await headOf(other);

      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });
      const plan = await capturePlan(app);
      await takeTagDuringPush("v0.1.1", sideCommit);

      const res = await publish(app, {
        step: "patch",
        ...plan,
      });

      expect(res.status).toBe(409);
      const body = (await res.json()) as Refusal;
      expect(body.error).toBe("already-released");
      expect(body.plan?.previousTag).toBe("v0.1.1");
      expect(
        (await git(remote, "rev-parse", "refs/tags/v0.1.1")).stdout.trim(),
      ).toBe(sideCommit);
    });

    it("names no path, remote, or git output in a refusal", async () => {
      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });

      const res = await publish(app, {
        step: "patch",
        previousTag: "v9.9.9",
        previousTagCommit: await headOf(root),
        revision: await headOf(root),
      });

      const text = await res.text();
      expect(text).not.toContain(root);
      expect(text).not.toContain(remote);
      expect(text).not.toContain(ORIGIN_URL);
      expect(text).not.toMatch(/rejected|refs\/|stderr|fatal|error:/i);
    });
  });

  describe("a push the remote refused outright", () => {
    // Refuses only the push, so this is a failed push, not an unreachable harness.
    const refusePush = () => receivePackThrough(base, root, ["exit 1"]);

    it("leaves no local tag behind, and every commit and byte in place", async () => {
      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });
      const before = await headOf(root);
      await writeFile(join(root, "wip.md"), "work in progress\n", "utf8");
      await git(root, "add", "wip.md");
      await writeFile(join(root, "untracked.md"), "loose\n", "utf8");
      await refusePush();

      const res = await publish(app, {
        step: "patch",
        ...(await capturePlan(app)),
      });

      expect(res.status).toBe(502);
      // Git's stderr must not reach the browser.
      const text = await res.clone().text();
      expect(text).not.toContain(root);
      expect(text).not.toContain(remote);
      expect(text).not.toMatch(/rejected|refs\/|stderr|fatal|error:/i);
      await expect(
        git(remote, "rev-parse", "refs/tags/v0.1.1"),
      ).rejects.toThrow();
      expect((await git(root, "tag", "--list")).stdout).not.toContain("v0.1.1");
      expect(await headOf(root)).toBe(before);
      const status = (await git(root, "status", "--porcelain")).stdout;
      expect(status).toContain("A  wip.md");
      expect(status).toContain("?? untracked.md");
    });
  });

  describe("a harness whose default branch is not main", () => {
    // Nothing in the release path may assume the branch is called main (#521).
    beforeEach(async () => {
      await git(root, "branch", "-m", "main", "trunk");
      await git(root, "push", "origin", "HEAD:trunk");
      await run("git", [
        "-C",
        remote,
        "symbolic-ref",
        "HEAD",
        "refs/heads/trunk",
      ]);
      await run("git", ["-C", remote, "branch", "-D", "main"]);
      await new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }).fetch(root);
    }, 30_000);

    it("tags the tip of whatever branch the remote calls default", async () => {
      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });
      const head = await headOf(root);

      const res = await publish(app, {
        step: "patch",
        ...(await capturePlan(app)),
      });

      expect(res.status).toBe(200);
      expect(
        (await git(remote, "rev-parse", "refs/tags/v0.1.1")).stdout.trim(),
      ).toBe(head);
      await expect(res.json()).resolves.toMatchObject({ revision: head });
    });
  });

  describe("tags outside the default branch's history", () => {
    // A release tag is the highest `vX.Y.Z` wherever it points, so a tag on
    // an unmerged side branch still prices the next release.
    const prepareSideTag = preparedTree();

    beforeEach(async () => {
      await prepareSideTag(base, async () => {
        const other = await teammate();
        await git(other, "checkout", "-b", "side");
        await writeFile(join(other, "side.md"), "side\n", "utf8");
        await git(other, "add", ".");
        await git(other, "commit", "-m", "side commit");
        await git(other, "tag", "v0.4.0");
        await git(other, "push", "--tags", "origin", "HEAD:refs/heads/side");
        // Keeps main's own delta since v0.4.0 non-empty (#970).
        await mkdir(join(root, ".apm", "skills", "prototype"), {
          recursive: true,
        });
        await writeFile(
          join(root, ".apm", "skills", "prototype", "SKILL.md"),
          "---\ndescription: Prototype loop\n---\n",
          "utf8",
        );
        await git(root, "add", ".");
        await git(root, "commit", "-m", "third skill");
        await git(root, "push", "origin", "HEAD:main");
        await new HarnessGitAdapter({
          released: new ReleasedContentReader(),
          platform: process.platform,
        }).fetch(root);
      });
    }, 30_000);

    it("prices the release from a tag the default branch cannot reach", async () => {
      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });
      const head = await headOf(root);

      const res = await publish(app, {
        step: "patch",
        ...(await capturePlan(app)),
      });

      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({
        tag: "v0.4.1",
        revision: head,
      });
      expect(
        (await git(remote, "rev-parse", "refs/tags/v0.4.1")).stdout.trim(),
      ).toBe(head);
    });

    it("refuses a confirmation still priced from the reachable tag", async () => {
      const app = makeApp(root);
      await app.request("/api/harness/refresh", { method: "POST" });

      const res = await publish(app, {
        step: "patch",
        previousTag: "v0.1.0",
        previousTagCommit: await headOf(root),
        revision: await headOf(root),
      });

      expect(res.status).toBe(409);
      const body = (await res.json()) as {
        error: string;
        plan?: { previousTag: string | null };
      };
      expect(body.error).toBe("plan-changed");
      expect(body.plan?.previousTag).toBe("v0.4.0");
    });
  });
});
