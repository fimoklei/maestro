import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeFileSystem, type UseCasePorts } from "@maestro/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nodeApp } from "../helpers/node-app";
import { realForm } from "../helpers/real-form";

const GITHUB_URL = "https://github.com/acme/harness";

type GitPorts = UseCasePorts["git"];
type CloneCall = { url: string; destination: string };

describe("connecting a Harness by its GitHub URL", () => {
  let base: string;
  let home: string;
  let maestroHome: string;
  let location: string;
  let calls: CloneCall[];

  beforeEach(async () => {
    base = await realForm(await mkdtemp(join(tmpdir(), "maestro-connect-")));
    home = `${base}/home`;
    maestroHome = `${home}/.maestro`;
    location = `${maestroHome}/harnesses/acme/harness`;
    calls = [];
    await mkdir(home);
  });

  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  async function writeHarness(folder: string) {
    await mkdir(join(folder, ".git"), { recursive: true });
    await writeFile(join(folder, "apm.yml"), "dependencies: []\n", "utf8");
  }

  function makeApp({
    clone = async (_url, destination) => {
      await writeHarness(destination);
      return "cloned";
    },
    origin = `${GITHUB_URL}.git`,
    head = "commit",
    defaultBranch = "main",
    updateClone = async () => {
      throw new Error("GitHub was read");
    },
    fs = new NodeFileSystem(process.platform),
  }: {
    clone?: GitPorts["clone"]["clone"];
    origin?: string | null;
    head?: Awaited<ReturnType<GitPorts["probeHead"]>>;
    defaultBranch?: string | null;
    updateClone?: GitPorts["updateClone"];
    fs?: UseCasePorts["fs"];
  } = {}) {
    return nodeApp(
      { HOME: home, MAESTRO_HOME: maestroHome },
      {
        fs,
        git: {
          clone: {
            clone: (url, destination) => {
              calls.push({ url, destination });
              return clone(url, destination);
            },
          },
          originUrl: async () => origin,
          defaultBranch: async () => defaultBranch,
          updateClone,
          lastKnownGitHubManifest: async () => "present",
          isRepositoryRoot: async () => true,
          probeHead: async () => head,
        },
      },
    );
  }

  async function connect(app: ReturnType<typeof makeApp>, body: unknown) {
    const res = await app.request("/api/inventory/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as unknown };
  }

  async function connectedPath(app: ReturnType<typeof makeApp>) {
    const res = await app.request("/api/inventory/config");
    return ((await res.json()) as { inventoryPath: string | null })
      .inventoryPath;
  }

  it("clones into the repository's own folder inside Maestro's folder", async () => {
    const app = makeApp();

    const result = await connect(app, { path: GITHUB_URL });

    expect(result).toMatchObject({
      status: 200,
      body: { outcome: "joined", inventoryPath: location },
    });
    expect(calls).toEqual([{ url: GITHUB_URL, destination: location }]);
    expect(await connectedPath(app)).toBe(location);
  });

  it("uses one clone for a repository whatever the casing of its URL", async () => {
    const app = makeApp({ origin: "https://github.com/Acme/Harness" });
    await connect(app, { path: "https://github.com/Acme/Harness" });

    for (const path of [GITHUB_URL, "https://github.com/ACME/HARNESS"]) {
      expect(await connect(app, { path })).toMatchObject({
        status: 200,
        body: { outcome: "found", inventoryPath: location },
      });
    }
    expect(calls).toHaveLength(1);
    expect(await readdir(join(maestroHome, "harnesses"))).toEqual(["acme"]);
  });

  it("connects a finished clone at the location and keeps its files", async () => {
    await writeHarness(location);
    await writeFile(join(location, "draft.md"), "mine\n", "utf8");

    const result = await connect(makeApp(), { path: GITHUB_URL });

    expect(result).toMatchObject({
      status: 200,
      body: { outcome: "found", inventoryPath: location },
    });
    expect(calls).toEqual([]);
    expect(await readFile(join(location, "draft.md"), "utf8")).toBe("mine\n");
  });

  it("clones into an empty folder at the location", async () => {
    await mkdir(location, { recursive: true });

    expect(await connect(makeApp(), { path: GITHUB_URL })).toMatchObject({
      status: 200,
      body: { outcome: "joined", inventoryPath: location },
    });
  });

  it("clones anew and leaves an older clone in the home folder alone", async () => {
    const older = `${home}/harness`;
    await writeHarness(older);
    await writeFile(join(older, "draft.md"), "mine\n", "utf8");
    const app = makeApp();
    await connect(app, { path: older });
    expect(await connectedPath(app)).toBe(older);

    const result = await connect(app, { path: GITHUB_URL });

    expect(result).toMatchObject({
      status: 200,
      body: { outcome: "joined", inventoryPath: location },
    });
    expect((await readdir(older)).sort()).toEqual([
      ".git",
      "apm.yml",
      "draft.md",
    ]);
  });

  it("connects a folder outside the home folder", async () => {
    const elsewhere = `${base}/projects/harness`;
    await writeHarness(elsewhere);

    expect(await connect(makeApp(), { path: elsewhere })).toMatchObject({
      status: 200,
      body: { outcome: "found", inventoryPath: elsewhere },
    });
  });

  it("offers the set-up for an empty repository it just cloned", async () => {
    const app = makeApp({
      clone: async (_url, destination) => {
        await mkdir(join(destination, ".git"), { recursive: true });
        return "cloned";
      },
    });

    expect(await connect(app, { path: GITHUB_URL })).toEqual({
      status: 422,
      body: { error: "scaffoldable", path: location },
    });
  });

  it.each(["clone-auth-failed", "clone-unavailable", "clone-failed"] as const)(
    "reports %s and connects on the next attempt",
    async (failure) => {
      let reachable = false;
      const app = makeApp({
        clone: async (_url, destination) => {
          if (!reachable) return failure;
          await writeHarness(destination);
          return "cloned";
        },
      });

      expect(await connect(app, { path: GITHUB_URL })).toEqual({
        status: 422,
        body: { error: failure },
      });
      expect(await connectedPath(app)).toBeNull();

      reachable = true;
      expect(await connect(app, { path: GITHUB_URL })).toMatchObject({
        status: 200,
        body: { outcome: "joined", inventoryPath: location },
      });
    },
  );

  it("refuses a second attempt while the first is still cloning", async () => {
    let announce: () => void = () => {};
    let release: () => void = () => {};
    const cloning = new Promise<void>((resolve) => {
      announce = resolve;
    });
    const finish = new Promise<void>((resolve) => {
      release = resolve;
    });
    const app = makeApp({
      clone: async (_url, destination) => {
        announce();
        await finish;
        await writeHarness(destination);
        return "cloned";
      },
    });

    const first = connect(app, { path: GITHUB_URL });
    await cloning;
    const second = await connect(app, {
      path: "git@github.com:Acme/Harness.git",
    });
    release();

    expect(second).toEqual({
      status: 409,
      body: { error: "clone-in-progress" },
    });
    expect((await first).status).toBe(200);
  });

  it.each([
    "git@github.com:../repo",
    "git@github.com:acme/..",
    "git@github.com:acme\\..\\../repo",
    "https://github.com/acme\\harness",
  ])("refuses %s before cloning", async (path) => {
    expect(await connect(makeApp(), { path })).toEqual({
      status: 400,
      body: { error: "not-a-github-url" },
    });
    expect(calls).toEqual([]);
  });

  it("offers the set-up for the empty clone that is already there", async () => {
    await mkdir(join(location, ".git"), { recursive: true });

    expect(
      await connect(
        makeApp({ head: "no-head", updateClone: async () => "no-commits" }),
        { path: GITHUB_URL },
      ),
    ).toEqual({ status: 422, body: { error: "scaffoldable", path: location } });
    expect(calls).toEqual([]);
    expect(await readdir(location)).toEqual([".git"]);
  });

  describe("when the clone at the location is not a connectable Harness", () => {
    const states = [
      { name: "no Harness", defaultBranch: "main" },
      { name: "no default branch", defaultBranch: null },
    ];
    const placeClone = async (defaultBranch: string | null) => {
      await writeHarness(location);
      if (defaultBranch !== null) await rm(join(location, "apm.yml"));
    };

    describe.each(states)("with $name", ({ defaultBranch }) => {
      it.each(["no-commits", "no-harness"] as const)(
        "offers the set-up when GitHub has %s",
        async (answer) => {
          await placeClone(defaultBranch);
          const app = makeApp({
            defaultBranch,
            updateClone: async () => answer,
          });

          expect(await connect(app, { path: GITHUB_URL })).toEqual({
            status: 422,
            body: { error: "scaffoldable", path: location },
          });
        },
      );

      it.each([
        "clone-auth-failed",
        "clone-unavailable",
        "clone-failed",
        "no-default-branch",
      ] as const)("reports %s without an offer", async (failure) => {
        await placeClone(defaultBranch);
        const app = makeApp({
          defaultBranch,
          updateClone: async () => failure,
        });

        expect(await connect(app, { path: GITHUB_URL })).toEqual({
          status: 422,
          body: { error: failure },
        });
        const accepted = await app.request("/api/harness/scaffold", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: location }),
        });
        expect(await accepted.json()).toMatchObject({ error: "not-offered" });
      });

      it.each(["differs", "harness"] as const)(
        "names the clone when it still has no Harness of GitHub after %s",
        async (answer) => {
          await placeClone(defaultBranch);
          const app = makeApp({
            defaultBranch,
            updateClone: async () => answer,
          });

          expect(await connect(app, { path: GITHUB_URL })).toEqual({
            status: 409,
            body: { error: "clone-differs-from-github", path: location },
          });
          expect(await connectedPath(app)).toBeNull();
        },
      );
    });
  });

  it("names the location when something landed there during the clone", async () => {
    const app = makeApp({ clone: async () => "occupied" });

    expect(await connect(app, { path: GITHUB_URL })).toEqual({
      status: 409,
      body: { error: "destination-occupied", path: location },
    });
    expect(await connectedPath(app)).toBeNull();
  });

  describe("when something else is in the way", () => {
    async function expectRefusal(
      app: ReturnType<typeof makeApp>,
      path: string,
    ) {
      expect(await connect(app, { path: GITHUB_URL })).toEqual({
        status: 409,
        body: { error: "destination-occupied", path },
      });
      expect(calls).toEqual([]);
      expect(await connectedPath(app)).toBeNull();
    }

    it("names the folder and leaves its files untouched", async () => {
      await mkdir(location, { recursive: true });
      await writeFile(join(location, "notes.txt"), "mine\n", "utf8");

      await expectRefusal(makeApp(), location);

      expect(await readFile(join(location, "notes.txt"), "utf8")).toBe(
        "mine\n",
      );
    });

    it("refuses a file at the location", async () => {
      await mkdir(join(location, ".."), { recursive: true });
      await writeFile(location, "mine\n", "utf8");

      await expectRefusal(makeApp(), location);
    });

    it.each<{
      name: string;
      origin: string | null;
      head: "commit" | "no-head";
    }>([
      {
        name: "a clone of another repository",
        origin: "git@github.com:someone/else.git",
        head: "commit",
      },
      {
        name: "a repository with no readable origin",
        origin: null,
        head: "commit",
      },
      {
        name: "a commitless repository of another origin",
        origin: "git@github.com:someone/else.git",
        head: "no-head",
      },
      {
        name: "a commitless repository with no readable origin",
        origin: null,
        head: "no-head",
      },
    ])("refuses $name", async ({ origin, head }) => {
      await writeHarness(location);

      await expectRefusal(makeApp({ origin, head }), location);
    });

    it("refuses a repository git cannot inspect", async () => {
      await writeHarness(location);

      await expectRefusal(makeApp({ head: "unknown" }), location);
    });

    it("refuses a folder it cannot list", async () => {
      await mkdir(location, { recursive: true });
      const fs = new NodeFileSystem(process.platform);
      fs.listRawEntries = async () => {
        throw new Error("EACCES");
      };

      await expectRefusal(makeApp({ fs }), location);
    });

    it("refuses a link at the location instead of following it", async () => {
      const outside = join(base, "outside");
      await writeHarness(outside);
      await mkdir(join(location, ".."), { recursive: true });
      await symlink(outside, location, "junction");

      await expectRefusal(makeApp(), location);
    });

    it("names a file where the owner's folder belongs", async () => {
      const owner = `${maestroHome}/harnesses/acme`;
      await mkdir(join(owner, ".."), { recursive: true });
      await writeFile(owner, "mine\n", "utf8");

      await expectRefusal(makeApp(), owner);
    });

    it("refuses an owner folder that links outside Maestro's folder", async () => {
      const outside = join(base, "outside");
      await mkdir(outside);
      const owner = `${maestroHome}/harnesses/acme`;
      await mkdir(join(owner, ".."), { recursive: true });
      await symlink(outside, owner, "junction");

      await expectRefusal(makeApp(), owner);
      expect(await readdir(outside)).toEqual([]);
    });
  });
});
