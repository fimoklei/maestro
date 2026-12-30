// The clone's origin is the GitHub URL Maestro displays, redirected to the
// bare repo with `url.<path>.insteadOf`, so the journey stays offline.
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  HarnessGitAdapter,
  type HarnessState,
  ReleasedContentReader,
} from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { removeGitTempTree } from "../helpers/git-fixture";
import { nodeApp } from "../helpers/node-app";
import { preparedTree } from "../helpers/prepared-tree";
import { stubReview } from "../helpers/stub-review";

const run = promisify(execFile);

const ORIGIN_URL = "https://github.com/acme/harness.git";

type HarnessBody = {
  origin: string;
  latestRelease: HarnessState["latestRelease"];
  defaultBranch: string | null;
  releaseState: string;
  freshness: { outcome: string | null; lastFetchedAt: string | null };
};

// A dozen git processes per case outrun the 5s default on a loaded machine.
describe("harness HTTP routes", { timeout: 30_000 }, () => {
  let base: string;
  let remote: string;
  let root: string;

  const git = (cwd: string, ...args: string[]) => run("git", args, { cwd });

  const prepare = preparedTree();

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "maestro-server-harness-"));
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
      // One adapter fetch sets origin/HEAD and Maestro's tag namespace, as for
      // an author who opened the Harness once.
      await new HarnessGitAdapter({
        released: new ReleasedContentReader(),
        platform: process.platform,
      }).fetch(root);
    });
  }, 30_000);

  afterEach(async () => {
    await removeGitTempTree(base);
  });

  async function teammatePushes(message: string, tag?: string) {
    const other = join(base, "other");
    await rm(other, { recursive: true, force: true });
    await run("git", ["clone", remote, other]);
    await git(other, "config", "user.email", "mate@example.com");
    await git(other, "config", "user.name", "Mate");
    // Only skill content moves the Harness to pending release (#845).
    await mkdir(join(other, ".apm", "skills", message), { recursive: true });
    await writeFile(
      join(other, ".apm", "skills", message, "SKILL.md"),
      `---\ndescription: ${message}\n---\n`,
      "utf8",
    );
    await git(other, "add", ".");
    await git(other, "commit", "-m", message);
    if (tag !== undefined) {
      await git(other, "tag", tag);
    }
    await git(other, "push", "--tags", "origin", "HEAD:main");
  }

  const makeApp = (harnessPath: string | undefined) =>
    nodeApp(
      { HOME: base, MAESTRO_HOME: base, MAESTRO_INVENTORY_PATH: harnessPath },
      { gh: stubReview() },
    );

  const readHarness = async (app: ReturnType<typeof makeApp>) => {
    const res = await app.request("/api/harness");
    expect(res.status).toBe(200);
    return (await res.json()) as HarnessBody;
  };

  const refreshHarness = async (app: ReturnType<typeof makeApp>) => {
    const res = await app.request("/api/harness/refresh", { method: "POST" });
    expect(res.status).toBe(200);
    return (await res.json()) as HarnessBody;
  };

  it("reads the repository facts of the connected harness", async () => {
    const app = makeApp(root);
    await refreshHarness(app);

    await expect(readHarness(app)).resolves.toMatchObject({
      origin: "github.com/acme/harness",
      github: {
        kind: "link",
        url: "https://github.com/acme/harness",
      },
      latestRelease: { known: true, version: "v0.1.0" },
      defaultBranch: "main",
      releaseState: "released",
      freshness: { outcome: "fetched" },
    });
  });

  it("names no release before a fetch of its own has confirmed one", async () => {
    await git(root, "update-ref", "-d", "refs/maestro/tags/v0.1.0");
    await git(root, "config", "--unset", "maestro.harnessFetched");
    const app = makeApp(root);

    await expect(readHarness(app)).resolves.toMatchObject({
      latestRelease: { known: false },
      releaseState: "unknown",
      freshness: { outcome: null, lastFetchedAt: null },
    });
  });

  it("brings the team's merged work into view on refresh, and dates the picture", async () => {
    const app = makeApp(root);
    await teammatePushes("team-change");

    const body = await refreshHarness(app);

    expect(body.releaseState).toBe("pending-release");
    expect(body.latestRelease).toEqual({ known: true, version: "v0.1.0" });
    expect(body.freshness.outcome).toBe("fetched");
    expect(Date.parse(String(body.freshness.lastFetchedAt))).not.toBeNaN();
  });

  it("reads a release someone else published as the released version", async () => {
    const app = makeApp(root);
    await teammatePushes("their-release", "v0.2.0");

    const body = await refreshHarness(app);

    expect(body.latestRelease).toEqual({ known: true, version: "v0.2.0" });
    expect(body.releaseState).toBe("released");
  });

  it("keeps the last successful fetch time when a later fetch fails", async () => {
    const app = makeApp(root);
    const fetched = await refreshHarness(app);
    await git(root, "config", "--unset", `url.${remote}.insteadOf`);
    await git(
      root,
      "config",
      `url.${join(base, "gone.git")}.insteadOf`,
      ORIGIN_URL,
    );

    // A second app over the same disk: the first would reuse its recent fetch.
    const failed = await refreshHarness(makeApp(root));

    expect(failed.freshness.outcome).toBe("fetch-failed");
    expect(failed.freshness.lastFetchedAt).toBe(
      fetched.freshness.lastFetchedAt,
    );
  });

  it("never puts git's own output, the remote, or the path in a reply", async () => {
    const app = makeApp(root);
    await git(root, "config", "--unset", `url.${remote}.insteadOf`);
    await git(
      root,
      "config",
      `url.${join(base, "gone.git")}.insteadOf`,
      ORIGIN_URL,
    );

    const res = await app.request("/api/harness/refresh", { method: "POST" });
    const raw = await res.text();

    expect(res.status).toBe(200);
    expect(raw).not.toContain(base);
    expect(raw).not.toContain("fatal");
    expect(raw).not.toContain("does not appear to be a git repository");
  });

  it("takes no harness path from the browser", async () => {
    const app = makeApp(root);

    const res = await app.request("/api/harness/refresh", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: "/etc" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      origin: "github.com/acme/harness",
    });
  });

  it("refuses both routes with its own code when no harness is connected", async () => {
    const app = makeApp(undefined);

    for (const res of [
      await app.request("/api/harness"),
      await app.request("/api/harness/refresh", { method: "POST" }),
    ]) {
      expect(res.status).toBe(409);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("not-configured");
    }
  });

  it("refuses an origin apm could never resolve rather than showing a guess", async () => {
    const app = makeApp(root);
    await git(root, "remote", "set-url", "origin", join(base, "remote.git"));

    const res = await app.request("/api/harness");

    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("no-usable-origin");
    expect(JSON.stringify(body)).not.toContain(base);
  });

  type PlanBody = {
    previousTag: string | null;
    proposedStep: string;
    versions: { major: string; minor: string; patch: string };
    revision: string;
    defaultBranch: string;
    delta: { kind: string; name: string; author: string | null }[];
    findings: { skill: string; problem: string }[];
  };

  it("plans a patch release from the team's merged skill edit", async () => {
    const app = makeApp(root);
    const other = join(base, "other");
    await run("git", ["clone", remote, other]);
    await git(other, "config", "user.email", "mate@example.com");
    await git(other, "config", "user.name", "Mate");
    await writeFile(
      join(other, ".apm", "skills", "tdd", "SKILL.md"),
      "---\ndescription: A sharper test-driven loop\n---\n",
      "utf8",
    );
    await git(other, "add", ".");
    await git(other, "commit", "-m", "sharpen tdd");
    await git(other, "push", "origin", "HEAD:main");
    await refreshHarness(app);

    const res = await app.request("/api/harness/release-plan");
    expect(res.status).toBe(200);
    const plan = (await res.json()) as PlanBody;

    expect(plan.previousTag).toBe("v0.1.0");
    expect(plan.proposedStep).toBe("patch");
    expect(plan.versions).toEqual({
      major: "v1.0.0",
      minor: "v0.2.0",
      patch: "v0.1.1",
    });
    expect(plan.defaultBranch).toBe("main");
    expect(plan.revision).toMatch(/^[0-9a-f]{40}$/);
    expect(plan.delta).toEqual([
      {
        type: "skill",
        kind: "changed",
        change: "edit",
        name: "tdd",
        author: "Mate",
      },
    ]);
    expect(plan.findings).toEqual([]);
  });

  it("reports a structurally broken skill without refusing the plan", async () => {
    const app = makeApp(root);
    const other = join(base, "other");
    await run("git", ["clone", remote, other]);
    await git(other, "config", "user.email", "mate@example.com");
    await git(other, "config", "user.name", "Mate");
    await mkdir(join(other, ".apm", "skills", "broken"), { recursive: true });
    await writeFile(
      join(other, ".apm", "skills", "broken", "SKILL.md"),
      "---\ndescription: ''\n---\n",
      "utf8",
    );
    await git(other, "add", ".");
    await git(other, "commit", "-m", "add broken skill");
    await git(other, "push", "origin", "HEAD:main");
    await refreshHarness(app);

    const res = await app.request("/api/harness/release-plan");
    expect(res.status).toBe(200);
    const plan = (await res.json()) as PlanBody;

    expect(plan.proposedStep).toBe("minor");
    expect(plan.findings).toEqual([
      { skill: "broken", problem: "empty-description" },
    ]);
  });

  it("refuses a plan with its own code before any fetch has confirmed a remote", async () => {
    await git(root, "update-ref", "-d", "refs/maestro/tags/v0.1.0");
    await git(root, "config", "--unset", "maestro.harnessFetched");
    const app = makeApp(root);

    const res = await app.request("/api/harness/release-plan");

    expect(res.status).toBe(409);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("no-answer");
  });

  it("leaves the checkout and staged local work where they were after the team's push", async () => {
    const app = makeApp(root);
    const head = (await git(root, "rev-parse", "HEAD")).stdout;
    await teammatePushes("team-change");
    await writeFile(join(root, "wip.md"), "work in progress\n", "utf8");
    await git(root, "add", "wip.md");

    await refreshHarness(app);

    expect((await git(root, "rev-parse", "HEAD")).stdout).toBe(head);
    expect((await git(root, "status", "--porcelain")).stdout).toContain(
      "A  wip.md",
    );
  });
});
