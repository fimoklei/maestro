import { describe, expect, it } from "vitest";
import { InMemoryFileSystem } from "../../packages/core/src/registry/file-system.fake";
import { deployWorld } from "../helpers/deploy-world";
import { homesWith } from "../helpers/homes";
import { inMemoryApp } from "../helpers/in-memory-app";

const jsonRequest = (method: string, path: string) => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ path }),
});

const HOMES = homesWith({
  macos: {
    link: "/Users/me/link",
    typed: ["/Users/me/project", " /Users/me/project/ ", "/Users/me/link"],
    relative: "project",
  },
  windows: {
    link: "C:/USERS/ME/PROJECT",
    typed: [
      "C:\\Users\\me\\project",
      "C:/Users/me/project",
      "c:\\Users\\me\\project\\",
      "C:\\USERS\\ME\\PROJECT",
      "\\\\?\\C:\\Users\\me\\project",
    ],
    relative: "C:project",
  },
});

describe.each(HOMES)("the registry with $system", (at) => {
  const { platform, env, home, native, link } = at;
  const repo = `${home}/project`;
  const harness = `${home}/harness`;
  const configPath = `${home}/.maestro/config.json`;
  const stored = native(repo);

  const world = (config?: object) => {
    const fs = new InMemoryFileSystem({
      directories: {
        [repo]: repo,
        [link]: repo,
        [harness]: harness,
        [`${repo}/.git`]: `${repo}/.git`,
        [`${harness}/.git`]: `${harness}/.git`,
      },
      files:
        config === undefined ? {} : { [configPath]: JSON.stringify(config) },
    });
    const startedAt: string[] = [];
    const app = inMemoryApp({
      fs,
      env,
      platform,
      home: () => env.HOME,
      folderChooser: {
        isPresent: async () => true,
        open: async (start) => {
          startedAt.push(start);
          return { kind: "cancelled" };
        },
      },
    });
    const register = (path: string) =>
      app.request("/api/registry/repos", jsonRequest("POST", path));
    const listed = async () =>
      (await app.request("/api/registry/repos")).json();
    return { app, fs, register, listed, startedAt };
  };

  it.each(at.typed)("registers %j once and lists its folder", async (path) => {
    const { register, listed } = world();

    expect((await register(path)).status).toBe(201);
    for (const again of at.typed) {
      expect(await (await register(again)).json()).toEqual({
        error: "already-registered",
      });
    }

    expect(await listed()).toEqual({
      repos: [{ path: repo, status: "ready" }],
    });
  });

  it("browses from the typed folder, and from the home folder without one", async () => {
    const { app, startedAt } = world();

    for (const start of [stored, ""]) {
      await app.request("/api/folder-chooser", jsonRequest("POST", start));
    }

    expect(startedAt).toEqual([repo, home]);
  });

  it("writes the registry below the Maestro home", async () => {
    const { fs, register } = world();

    await register(repo);

    expect(JSON.parse((await fs.readFile(configPath)) ?? "null")).toEqual({
      repos: [{ path: repo }],
    });
  });

  it("refuses a relative path as relative", async () => {
    const response = await world().register(at.relative);

    expect(await response.json()).toEqual({ error: "relative" });
  });

  it("keeps a repository registered before, once", async () => {
    const { register, listed } = world({ repos: [{ path: stored }] });

    expect(await listed()).toEqual({
      repos: [{ path: repo, status: "ready" }],
    });
    expect(await (await register(repo)).json()).toEqual({
      error: "already-registered",
    });
  });

  it.each([repo, stored])("unregisters %j", async (path) => {
    const { app, listed } = world({ repos: [{ path: stored }] });

    const response = await app.request(
      "/api/registry/repos",
      jsonRequest("DELETE", path),
    );

    expect(response.status).toBe(200);
    expect(await listed()).toEqual({ repos: [] });
  });

  it("refuses the Harness connected before", async () => {
    const { register } = world({
      repos: [],
      inventoryPath: native(harness),
    });

    expect(await (await register(harness)).json()).toEqual({
      error: "central-inventory",
    });
  });

  it("retries an operation left unfinished before", async () => {
    const w = deployWorld({ released: ["tdd"], platform });
    w.disk.write(`${repo}/.git`, "gitdir: elsewhere");
    w.disk.write(
      "/maestro-home/config.json",
      JSON.stringify({
        repos: [{ path: stored }],
        targetOperations: [
          {
            key: stored,
            target: { kind: "repo", repoPath: stored },
            harness: "acme/harness",
            kind: "remove",
            release: "v0.5.1",
            previous: ["tdd"],
            desired: [],
            tools: ["claude", "codex"],
            startedAt: "2026-11-24T10:00:00.000Z",
          },
        ],
      }),
    );
    const retry = () =>
      w.post("/api/deploy/retry", { target: { kind: "repo", repoPath: repo } });

    expect((await retry()).status).toBe(200);

    expect(w.uninstalls).toEqual([
      expect.objectContaining({ target: { kind: "repo", repoPath: repo } }),
    ]);
    expect(await (await retry()).json()).toMatchObject({
      error: "nothing-to-retry",
    });
  });
});
