import { composeUseCases, type UseCasePorts } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { InMemoryCopyTree } from "../../packages/core/src/filesystem/copy-tree-fs.fake";
import { InMemoryHarnessGit } from "../../packages/core/src/harness/harness-git.fake";
import { homesWith } from "../helpers/homes";
import { inMemoryApp, inMemoryPorts } from "../helpers/in-memory-app";

const GITHUB_URL = "https://github.com/acme/harness";
const ORIGIN = "git@github.com:acme/harness.git";

const HOMES = homesWith({
  macos: {
    typed: (path: string) => [path, `${path}/`],
    chooserOutput: (path: string) => `${path}/\n`,
  },
  windows: {
    typed: (path: string) => [
      path,
      path.replaceAll("/", "\\"),
      `${path.replaceAll("/", "\\").replace("C:", "c:")}\\`,
      path.toUpperCase(),
    ],
    chooserOutput: (path: string) => path.replaceAll("/", "\\"),
  },
});

describe.each(HOMES)("connecting a Harness with $system", (system) => {
  const { platform, env, home, native, typed } = system;
  const HARNESS = `${home}/harness`;
  const LOCATION = `${home}/.maestro/harnesses/acme/harness`;
  const WORK = `${home}/Work`;
  const OUTSIDE = `${home}-too`;

  const world = (ports: Partial<UseCasePorts> = {}) => {
    const disk = new InMemoryCopyTree();
    disk.write(`${home}/notes.txt`, "mine");
    disk.write(`${OUTSIDE}/notes.txt`, "other");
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
          committedManifest: async () => "absent",
          lastKnownGitHubManifest: async () => "absent",
          readCommitIdentity: async () => "set",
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
      connect: (path: string) =>
        send("POST", "/api/inventory/connect", { path }),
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

  it("clones a GitHub repository into Maestro's folder and connects it", async () => {
    const { cloned, connect, connected } = world();

    expect(await connect(GITHUB_URL)).toMatchObject({
      status: 200,
      body: { outcome: "joined", inventoryPath: LOCATION },
    });
    expect(cloned).toEqual([LOCATION]);
    expect((await connected()).inventoryPath).toBe(LOCATION);
  });

  it("clones a repository named like a Windows device only where that name works", async () => {
    const { cloned, connect } = world();

    const { body } = await connect("https://github.com/acme/con");

    if (platform === "win32") {
      expect(body).toEqual({ error: "not-a-github-url" });
      expect(cloned).toEqual([]);
    } else {
      expect(cloned).toEqual([`${home}/.maestro/harnesses/acme/con`]);
    }
  });

  it("connects the clone that is already there", async () => {
    const { disk, cloneAt, cloned, connect } = world();
    cloneAt(LOCATION);
    disk.write(`${LOCATION}/apm.yml`, "dependencies: []\n");

    expect(await connect(GITHUB_URL)).toMatchObject({
      status: 200,
      body: { outcome: "found", inventoryPath: LOCATION },
    });
    expect(cloned).toEqual([]);
  });

  it("connects a folder outside the home folder", async () => {
    const { disk, cloneAt, connect } = world();
    cloneAt(OUTSIDE);
    disk.write(`${OUTSIDE}/apm.yml`, "dependencies: []\n");

    expect(await connect(native(OUTSIDE))).toMatchObject({
      status: 200,
      body: { outcome: "found", inventoryPath: OUTSIDE },
    });
  });

  it("names the folder in the way of a clone and leaves it", async () => {
    const { disk, cloned, connect } = world();
    disk.write(`${LOCATION}/notes.txt`, "mine");

    expect(await connect(GITHUB_URL)).toEqual({
      status: 409,
      body: { error: "destination-occupied", path: LOCATION },
    });
    expect(cloned).toEqual([]);
    expect(disk.read(`${LOCATION}/notes.txt`)?.toString()).toBe("mine");
  });

  it("scaffolds an empty repository and connects it", async () => {
    const w = world();
    w.emptyOnGitHub.value = true;

    expect(await w.connect(GITHUB_URL)).toEqual({
      status: 422,
      body: { error: "scaffoldable", path: LOCATION },
    });
    expect(
      await w.send("POST", "/api/harness/scaffold", { path: LOCATION }),
    ).toMatchObject({
      status: 200,
      body: { outcome: "scaffolded", inventoryPath: LOCATION },
    });

    expect(w.scaffolded).toEqual([
      { root: LOCATION, paths: expect.arrayContaining(["apm.yml"]) },
    ]);
    expect(w.disk.read(`${LOCATION}/apm.yml`)?.toString()).toContain(
      "name: harness",
    );
    expect((await w.connected()).inventoryPath).toBe(LOCATION);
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
      JSON.stringify({ repos: [], inventoryPath: native(HARNESS) }),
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
