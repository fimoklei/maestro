import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nodeApp } from "../helpers/node-app";
import { realForm } from "../helpers/real-form";
import { makeRepoDir } from "../helpers/repo-dir";

describe("registry HTTP routes", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await makeRepoDir("maestro-server-");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const makeApp = () => nodeApp({ HOME: dir, MAESTRO_HOME: dir });

  it("GET /api/registry/repos returns an empty registry initially", async () => {
    const app = makeApp();

    const res = await app.request("/api/registry/repos");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ repos: [] });
  });

  it("POST registers a valid directory and GET then lists it", async () => {
    const app = makeApp();
    const real = await realForm(dir);

    const post = await app.request("/api/registry/repos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: dir }),
    });

    expect(post.status).toBe(201);
    expect(await post.json()).toEqual({ repos: [{ path: real }] });

    const get = await app.request("/api/registry/repos");
    expect(await get.json()).toEqual({
      repos: [{ path: real, status: "ready" }],
    });
  });

  it("GET states a folder gone from disk, or no longer a Git repository", async () => {
    const app = makeApp();
    const gone = await makeRepoDir("maestro-server-gone-");
    const plain = await makeRepoDir("maestro-server-plain-");
    for (const path of [gone, plain]) {
      expect((await postPath(app, path)).status).toBe(201);
    }
    const goneReal = await realForm(gone);
    await rm(gone, { recursive: true, force: true });
    await rm(join(plain, ".git"), { recursive: true, force: true });

    const res = await app.request("/api/registry/repos");

    expect(await res.json()).toEqual({
      repos: [
        { path: goneReal, status: "folder-missing" },
        { path: await realForm(plain), status: "not-a-git-repo" },
      ],
    });
    await rm(plain, { recursive: true, force: true });
  });

  async function postPath(app: ReturnType<typeof makeApp>, path: string) {
    return app.request("/api/registry/repos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });
  }

  const listedPaths = async (app: ReturnType<typeof makeApp>) => {
    const res = await app.request("/api/registry/repos");
    const { repos } = (await res.json()) as { repos: { path: string }[] };
    return repos.map((repo) => repo.path);
  };

  it("refuses a repo the registry already holds, and keeps one entry", async () => {
    // A path can arrive twice, so the server holds the line (#163).
    const app = makeApp();
    const second = await makeRepoDir("maestro-server-second-");
    expect((await postPath(app, dir)).status).toBe(201);
    expect((await postPath(app, second)).status).toBe(201);

    const again = await postPath(app, dir);

    expect(again.status).toBe(400);
    expect(await again.json()).toEqual({ error: "already-registered" });
    expect(await listedPaths(app)).toEqual([
      await realForm(dir),
      await realForm(second),
    ]);
    await rm(second, { recursive: true, force: true });
  });

  it.runIf(process.platform === "win32")(
    "registers a repository typed in another letter case on Windows once",
    async () => {
      const app = makeApp();
      const typed = [dir.toUpperCase(), dir.toLowerCase()];

      const answers = [];
      for (const path of typed) {
        answers.push((await postPath(app, path)).status);
      }

      expect(answers).toEqual([201, 400]);
      expect(await listedPaths(app)).toEqual([await realForm(dir)]);
      expect(await realForm(dir)).toMatch(/^[A-Z]:\/.*\/maestro-server-/);
    },
  );

  it("refuses a folder that is not a Git repository and writes nothing", async () => {
    const app = makeApp();
    const plain = join(dir, "notes");
    await mkdir(plain);

    const res = await postPath(app, plain);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "not-a-git-repo" });
    expect(await listedPaths(app)).toEqual([]);
  });

  async function checkPath(app: ReturnType<typeof makeApp>, path: string) {
    return app.request("/api/registry/repos/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });
  }

  it("checks a picked folder the way registering would, and registers nothing", async () => {
    const app = makeApp();

    const ok = await checkPath(app, dir);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ path: await realForm(dir) });

    const refused = await checkPath(app, join(dir, "does-not-exist"));
    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual({ error: "not-found" });

    expect(await listedPaths(app)).toEqual([]);
  });

  async function unregisterPath(app: ReturnType<typeof makeApp>, path: string) {
    return app.request("/api/registry/repos", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });
  }

  it("unregisters a repo by its listed path and leaves the folder on disk", async () => {
    const app = makeApp();
    expect((await postPath(app, dir)).status).toBe(201);
    const [listed] = await listedPaths(app);

    const res = await unregisterPath(app, listed ?? "");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ repos: [] });
    expect(await listedPaths(app)).toEqual([]);
    expect((await stat(dir)).isDirectory()).toBe(true);
  });

  it("answers 404 for a path the registry does not hold", async () => {
    const res = await unregisterPath(makeApp(), dir);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not-registered" });
  });

  it("still lists a registered repo through a freshly built app (a restart)", async () => {
    // Proves the route reads the persisted config, not in-process state.
    expect((await postPath(makeApp(), dir)).status).toBe(201);

    expect(await listedPaths(makeApp())).toEqual([await realForm(dir)]);
  });

  it("rejects a relative path with its own 400 code", async () => {
    const res = await postPath(makeApp(), "./relative");

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("relative");
  });

  it("rejects a non-existent path with a readable 400", async () => {
    const res = await postPath(makeApp(), join(dir, "does-not-exist"));

    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe("not-found");
  });

  it("rejects a file (not a directory) with a readable 400", async () => {
    const filePath = join(dir, "notes.txt");
    await writeFile(filePath, "hi", "utf8");

    const res = await postPath(makeApp(), filePath);

    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBe(
      "not-a-directory",
    );
  });

  it("rejects the configured central inventory with a readable 400", async () => {
    const inventoryPath = join(dir, "harness");
    await mkdir(inventoryPath);
    await writeFile(
      join(dir, "config.json"),
      JSON.stringify({ repos: [], inventoryPath }),
      "utf8",
    );

    const res = await postPath(makeApp(), inventoryPath);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "central-inventory" });
  });
});
