import { composeUseCases, type UseCasePorts } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { InMemoryCopyTree } from "../../packages/core/src/filesystem/copy-tree-fs.fake";
import { InMemoryHarnessGit } from "../../packages/core/src/harness/harness-git.fake";
import { inMemoryApp, inMemoryPorts } from "../helpers/in-memory-app";

const GITHUB_URL = "https://github.com/acme/harness";
const ORIGIN = "git@github.com:acme/harness.git";

const HOMES = [
  {
    system: "a macOS-style home",
    platform: "darwin",
    env: { HOME: "/Users/me", MAESTRO_HOME: "/Users/me/.maestro" },
    home: "/Users/me",
    typed: (path: string) => [path, `${path}/`],
    outside: "/Users/me-too",
    stored: "/Users/me/harness",
    chooserOutput: (path: string) => `${path}/\n`,
  },
  {
    system: "a Windows-style home",
    platform: "win32",
    env: { HOME: "C:\\Users\\me", MAESTRO_HOME: "C:\\Users\\me\\.maestro" },
    home: "C:/Users/me",
    typed: (path: string) => [
      path,
      path.replaceAll("/", "\\"),
      `${path.replaceAll("/", "\\").replace("C:", "c:")}\\`,
      path.toUpperCase(),
    ],
    outside: "C:\\Users\\me-too",
    stored: "C:\\Users\\me\\harness",
    chooserOutput: (path: string) => path.replaceAll("/", "\\"),
  },
] as const;

describe.each(HOMES)("connecting a Harness with $system", (system) => {
  const { platform, env, home, typed } = system;
  const HARNESS = `${home}/harness`;
  const WORK = `${home}/Work`;

  const world = (ports: Partial<UseCasePorts> = {}) => {
    const disk = new InMemoryCopyTree();
    disk.write(`${home}/notes.txt`, "mine");
    disk.write(`${system.outside.replaceAll("\\", "/")}/notes.txt`, "other");
    disk.write(`${WORK}/notes.txt`, "mine");
    const harness = new InMemoryHarnessGit().settled({ tdd: "tdd" }, "release");
    const repositories = new Set<string>();
    const emptyOnGitHub = { value: false };
    const cloned: string[] = [];
    const scaffolded: { root: string; paths: string[] }[] = [];
    const spelling = (path: string) => {
      const upper = path.toUpperCase();
      if (upper !== path) disk.symlink(upper, path);
    };
    const isRepositoryRoot = async (path: string) => repositories.has(path);
    const cloneAt = (root: string) => {
      disk.write(`${root}/.git/config`, "");
      repositories.add(root);
    };
    const app = inMemoryApp({
      fs: disk.fileSystem(),
      copyTree: disk,
      env,
      platform,
      home: () => env.HOME,
      ...ports,
      git: {
        harness,
        originUrl: async () => ORIGIN,
        defaultBranch: async () => "main",
        probeHead: async () => "commit",
        isRepositoryRoot,
        clone: {
          clone: async (_url, destination) => {
            cloned.push(destination);
            cloneAt(destination);
            if (!emptyOnGitHub.value) {
              disk.write(`${destination}/apm.yml`, "dependencies: []\n");
            }
            return "cloned";
          },
        },
        scaffold: {
          isRepositoryRoot,
          defaultBranch: async () => "main",
          currentBranch: async () => "main",
          hasCommits: async () => false,
          commit: async (root, paths) => {
            scaffolded.push({ root, paths });
            return "committed";
          },
          unstage: async () => {},
          push: async () => "pushed",
          setOriginHead: async () => {},
        },
      },
    });
    const send = async (method: string, route: string, body: unknown) => {
      const response = await app.request(route, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    };
    return {
      disk,
      harness,
      cloned,
      scaffolded,
      emptyOnGitHub,
      spelling,
      cloneAt,
      send,
      connect: (path: string, parent?: string) =>
        send("POST", "/api/inventory/connect", { path, parent }),
      connected: async () =>
        (await app.request("/api/inventory/config")).json() as Promise<{
          inventoryPath: string;
        }>,
    };
  };

  it.each(typed(HARNESS))("connects the folder typed as %j", async (path) => {
    const { disk, cloneAt, spelling, connect, connected } = world();
    cloneAt(HARNESS);
    disk.write(`${HARNESS}/apm.yml`, "dependencies: []\n");
    spelling(HARNESS);

    expect(await connect(path)).toMatchObject({
      status: 200,
      body: { outcome: "found", inventoryPath: HARNESS },
    });
    expect((await connected()).inventoryPath).toBe(HARNESS);
  });

  it("clones a GitHub repository below the home folder and connects it", async () => {
    const { cloned, connect, connected } = world();

    expect(await connect(GITHUB_URL)).toMatchObject({
      status: 200,
      body: { outcome: "joined", inventoryPath: HARNESS },
    });
    expect(cloned).toEqual([HARNESS]);
    expect((await connected()).inventoryPath).toBe(HARNESS);
  });

  it("connects the clone that is already there", async () => {
    const { disk, cloneAt, cloned, connect } = world();
    cloneAt(HARNESS);
    disk.write(`${HARNESS}/apm.yml`, "dependencies: []\n");

    expect(await connect(GITHUB_URL)).toMatchObject({
      status: 200,
      body: { outcome: "found", inventoryPath: HARNESS },
    });
    expect(cloned).toEqual([]);
  });

  it.each(typed(WORK))("clones into the folder typed as %j", async (parent) => {
    const { cloned, spelling, connect } = world();
    spelling(WORK);

    expect((await connect(GITHUB_URL, parent)).status).toBe(200);
    expect(cloned).toEqual([`${WORK}/harness`]);
  });

  it("refuses to clone outside the home folder", async () => {
    const { cloned, connect } = world();

    expect((await connect(GITHUB_URL, system.outside)).body).toMatchObject({
      error: "invalid-parent",
    });
    expect(cloned).toEqual([]);
  });

  it("scaffolds an empty repository and connects it", async () => {
    const w = world();
    w.emptyOnGitHub.value = true;

    expect(await w.connect(GITHUB_URL)).toEqual({
      status: 422,
      body: { error: "scaffoldable", path: HARNESS },
    });
    expect(
      await w.send("POST", "/api/harness/scaffold", { path: HARNESS }),
    ).toMatchObject({
      status: 200,
      body: { outcome: "scaffolded", inventoryPath: HARNESS },
    });

    expect(w.scaffolded).toEqual([
      { root: HARNESS, paths: expect.arrayContaining(["apm.yml"]) },
    ]);
    expect(w.disk.read(`${HARNESS}/apm.yml`)?.toString()).toContain(
      "name: harness",
    );
    expect((await w.connected()).inventoryPath).toBe(HARNESS);
  });

  it("neither offers nor scaffolds a subfolder of a repository", async () => {
    const { disk, cloneAt, connect, send, scaffolded } = world();
    cloneAt(HARNESS);
    disk.write(`${HARNESS}/docs/notes.md`, "mine");
    const [, inside = ""] = typed(`${HARNESS}/docs`);

    expect((await connect(inside)).body).toMatchObject({
      error: "not-an-inventory",
    });
    expect(
      (await send("POST", "/api/harness/scaffold", { path: inside })).body,
    ).toMatchObject({ error: "not-offered" });
    expect(scaffolded).toEqual([]);
    expect(disk.read(`${HARNESS}/docs/apm.yml`)).toBeUndefined();
  });

  it("answers a picked folder in the form it connects", async () => {
    const { send } = world({
      folderChooser: {
        isPresent: async () => true,
        open: async () => ({
          kind: "picked",
          output: system.chooserOutput(WORK),
        }),
      },
    });

    expect(await send("POST", "/api/folder-chooser", { path: "" })).toEqual({
      status: 200,
      body: { path: WORK },
    });
  });

  it("deletes a skill from a Harness connected before, and restores it there", async () => {
    const skills = `${HARNESS}/.apm/skills`;
    const harness = new InMemoryHarnessGit().settled({ tdd: "tdd" }, "release");
    harness.root = HARNESS;
    const disk = new InMemoryCopyTree();
    disk.write(`${HARNESS}/apm.yml`, "dependencies: []\n");
    disk.write(`${skills}/other/SKILL.md`, "other");
    disk.write(`${skills}/tdd/SKILL.md`, "tdd");
    disk.write(
      `${home}/.maestro/config.json`,
      JSON.stringify({ repos: [], inventoryPath: system.stored }),
    );
    const useCases = composeUseCases(
      inMemoryPorts({
        fs: disk.fileSystem(),
        copyTree: disk,
        env,
        platform,
        home: () => env.HOME,
        git: { harness },
      }),
    );
    const tdd = { type: "skill", name: "tdd" } as const;
    const inspected = await useCases.deleteLocal.inspect();
    const check = inspected.ok ? inspected.checks.skill.tdd : undefined;

    await expect(
      useCases.deleteLocal.execute(
        tdd,
        check?.inClone ? check.workingTree : "",
      ),
    ).resolves.toEqual({ ok: true, name: "tdd" });
    expect(await disk.listNames(skills)).toEqual(["other"]);

    await expect(useCases.restore.execute(tdd, "release")).resolves.toEqual({
      ok: true,
      name: "tdd",
      commit: "release",
    });
    expect(harness.written.map(({ into }) => into)).toEqual([
      expect.stringMatching(
        new RegExp(`^${skills.replaceAll(".", "\\.")}/[^/]+$`),
      ),
    ]);
  });
});
