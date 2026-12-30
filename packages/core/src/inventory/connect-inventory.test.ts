import { describe, expect, it } from "vitest";
import { ConfigStore } from "../registry/config-store";
import { InMemoryFileSystem } from "../registry/file-system.fake";
import type { CloneOutcome, CloneRepositoryPort } from "./clone-repository";
import { ConnectInventory } from "./connect-inventory";
import { ScaffoldOffers } from "./scaffold-offers";

const CONFIG_PATH = "/home/me/.maestro/config.json";
const PARSEABLE_ORIGIN = "git@github.com:acme/harness.git";
const MAESTRO_HOME = "/home/me/.maestro";

class FakeClone implements CloneRepositoryPort {
  readonly calls: { url: string; destination: string }[] = [];
  async clone(url: string, destination: string): Promise<CloneOutcome> {
    this.calls.push({ url, destination });
    return "cloned";
  }
}

const unreadGitHub = async (): Promise<never> => {
  throw new Error("GitHub was read");
};

function makeConnect(
  fs: InMemoryFileSystem,
  originUrl: string | null = PARSEABLE_ORIGIN,
  defaultBranch: string | null = "main",
  clone: CloneRepositoryPort = new FakeClone(),
  offers: ScaffoldOffers = new ScaffoldOffers(),
): ConnectInventory {
  return new ConnectInventory({
    platform: "linux",
    fs,
    store: new ConfigStore({
      platform: "linux",
      fs,
      configPath: () => CONFIG_PATH,
    }),
    originUrl: async () => originUrl,
    defaultBranch: async () => defaultBranch,
    isRepositoryRoot: async () => true,
    probeHead: async () => "commit",
    maestroHome: () => MAESTRO_HOME,
    offers,
    clone,
    updateClone: unreadGitHub,
    lastKnownGitHubManifest: unreadGitHub,
  });
}

function harnessSeed() {
  return {
    directories: { "/Users/me/harness": "/Users/me/harness" },
    files: { "/Users/me/harness/apm.yml": "dependencies: []\n" },
  };
}

describe("ConnectInventory", () => {
  it("persists inventoryPath for a clone carrying an apm.yml manifest", async () => {
    const fs = new InMemoryFileSystem(harnessSeed());
    const connect = makeConnect(fs);

    const result = await connect.connect("/Users/me/harness");

    expect(result).toEqual({
      ok: true,
      outcome: "found",
      inventoryPath: "/Users/me/harness",
    });
    const stored = await new ConfigStore({
      platform: "linux",
      fs,
      configPath: () => CONFIG_PATH,
    }).read();
    expect(stored.inventoryPath).toBe("/Users/me/harness");
  });

  it("rejects a directory without an apm.yml manifest and persists nothing", async () => {
    const fs = new InMemoryFileSystem({
      directories: { "/Users/me/not-harness": "/Users/me/not-harness" },
    });
    const connect = makeConnect(fs, null);

    const result = await connect.connect("/Users/me/not-harness");

    expect(result).toEqual({ ok: false, error: "not-an-inventory" });
    const stored = await new ConfigStore({
      platform: "linux",
      fs,
      configPath: () => CONFIG_PATH,
    }).read();
    expect(stored.inventoryPath).toBeUndefined();
  });

  it("rejects a directory named apm.yml, which manifests nothing", async () => {
    const fs = new InMemoryFileSystem({
      directories: {
        "/Users/me/odd": "/Users/me/odd",
        "/Users/me/odd/apm.yml": "/Users/me/odd/apm.yml",
      },
    });

    await expect(makeConnect(fs).connect("/Users/me/odd")).resolves.toEqual({
      ok: false,
      error: "scaffoldable",
      scaffoldPath: "/Users/me/odd",
    });
  });

  it("records the offer it hands out, and records nothing when it refuses", async () => {
    const offers = new ScaffoldOffers();
    const offered = new InMemoryFileSystem({
      directories: { "/Users/me/empty": "/Users/me/empty" },
    });
    await makeConnect(
      offered,
      PARSEABLE_ORIGIN,
      "main",
      new FakeClone(),
      offers,
    ).connect("/Users/me/empty");
    expect(offers.standing("/Users/me/empty")).toBe("github-unread");

    const refused = new InMemoryFileSystem({
      directories: { "/Users/me/plain": "/Users/me/plain" },
    });
    await makeConnect(refused, null, "main", new FakeClone(), offers).connect(
      "/Users/me/plain",
    );
    expect(offers.standing("/Users/me/plain")).toBeNull();
  });

  it("rejects the retired root skills/ shape, which is no longer a fallback", async () => {
    const fs = new InMemoryFileSystem({
      directories: {
        "/Users/me/old-harness": "/Users/me/old-harness",
        "/Users/me/old-harness/skills": "/Users/me/old-harness/skills",
      },
    });

    await expect(
      makeConnect(fs).connect("/Users/me/old-harness"),
    ).resolves.toEqual({
      ok: false,
      error: "scaffoldable",
      scaffoldPath: "/Users/me/old-harness",
    });
  });

  it("offers the scaffold for a GitHub repository that has no apm.yml", async () => {
    const fs = new InMemoryFileSystem({
      directories: { "/Users/me/empty-repo": "/Users/me/empty-repo" },
    });

    const result = await makeConnect(fs).connect("/Users/me/empty-repo");

    expect(result).toEqual({
      ok: false,
      error: "scaffoldable",
      scaffoldPath: "/Users/me/empty-repo",
    });
    const stored = await new ConfigStore({
      platform: "linux",
      fs,
      configPath: () => CONFIG_PATH,
    }).read();
    expect(stored.inventoryPath).toBeUndefined();
  });

  it("never offers the scaffold for a subdirectory of a repository", async () => {
    const fs = new InMemoryFileSystem({
      directories: { "/Users/me/repo/docs": "/Users/me/repo/docs" },
    });
    const connect = new ConnectInventory({
      platform: "linux",
      fs,
      store: new ConfigStore({
        platform: "linux",
        fs,
        configPath: () => CONFIG_PATH,
      }),
      originUrl: async () => PARSEABLE_ORIGIN,
      defaultBranch: async () => "main",
      isRepositoryRoot: async () => false,
      probeHead: async () => "commit",
      maestroHome: () => MAESTRO_HOME,
      clone: new FakeClone(),
      updateClone: unreadGitHub,
      lastKnownGitHubManifest: unreadGitHub,
      offers: new ScaffoldOffers(),
    });

    await expect(connect.connect("/Users/me/repo/docs")).resolves.toEqual({
      ok: false,
      error: "not-an-inventory",
    });
  });

  it("never offers the scaffold for a repository whose origin is not GitHub", async () => {
    const fs = new InMemoryFileSystem({
      directories: { "/Users/me/mirror": "/Users/me/mirror" },
    });

    await expect(
      makeConnect(fs, "https://gitlab.com/o/r.git").connect("/Users/me/mirror"),
    ).resolves.toEqual({ ok: false, error: "not-an-inventory" });
  });

  it("rejects a clone without an origin remote as no-usable-origin and persists nothing", async () => {
    const fs = new InMemoryFileSystem(harnessSeed());
    const connect = makeConnect(fs, null);

    const result = await connect.connect("/Users/me/harness");

    expect(result).toEqual({ ok: false, error: "no-usable-origin" });
    const stored = await new ConfigStore({
      platform: "linux",
      fs,
      configPath: () => CONFIG_PATH,
    }).read();
    expect(stored.inventoryPath).toBeUndefined();
  });

  it("rejects a clone whose origin is unparseable as no-usable-origin", async () => {
    const fs = new InMemoryFileSystem(harnessSeed());
    const connect = makeConnect(fs, "/Users/me/some-local-mirror");

    await expect(connect.connect("/Users/me/harness")).resolves.toEqual({
      ok: false,
      error: "no-usable-origin",
    });
  });

  it("connects a Harness whose default branch is not named main", async () => {
    const fs = new InMemoryFileSystem(harnessSeed());
    const connect = makeConnect(fs, PARSEABLE_ORIGIN, "trunk");

    await expect(connect.connect("/Users/me/harness")).resolves.toEqual({
      ok: true,
      outcome: "found",
      inventoryPath: "/Users/me/harness",
    });
  });

  it("rejects a clone whose default branch cannot be established and persists nothing", async () => {
    const fs = new InMemoryFileSystem(harnessSeed());
    const connect = makeConnect(fs, PARSEABLE_ORIGIN, null);

    const result = await connect.connect("/Users/me/harness");

    expect(result).toEqual({ ok: false, error: "no-default-branch" });
    const stored = await new ConfigStore({
      platform: "linux",
      fs,
      configPath: () => CONFIG_PATH,
    }).read();
    expect(stored.inventoryPath).toBeUndefined();
  });

  it("refuses a non-GitHub remote url without cloning anything", async () => {
    const fs = new InMemoryFileSystem();
    const clone = new FakeClone();
    const connect = makeConnect(fs, PARSEABLE_ORIGIN, "main", clone);

    const result = await connect.connect("https://gitlab.com/o/r.git");

    expect(result).toEqual({ ok: false, error: "not-a-github-url" });
    expect(clone.calls).toEqual([]);
  });

  it("refuses every remote address when asked for a local clone only, cloning nothing", async () => {
    const fs = new InMemoryFileSystem();
    const clone = new FakeClone();
    const connect = makeConnect(fs, PARSEABLE_ORIGIN, "main", clone);

    for (const url of [
      "https://github.com/acme/harness.git",
      "git@github.com:acme/harness.git",
      "https://gitlab.com/o/r.git",
    ]) {
      expect(await connect.connect(url, { localOnly: true })).toEqual({
        ok: false,
        error: "not-a-folder-path",
      });
    }
    expect(clone.calls).toEqual([]);
  });

  it("rejects a relative or traversal path as relative", async () => {
    const fs = new InMemoryFileSystem();
    const connect = makeConnect(fs);

    await expect(connect.connect("../../etc")).resolves.toEqual({
      ok: false,
      error: "relative",
    });
  });

  it("rejects a path that exists but is a file as not-a-directory", async () => {
    const fs = new InMemoryFileSystem({
      files: { "/Users/me/notes.txt": "hello" },
    });
    const connect = makeConnect(fs);

    await expect(connect.connect("/Users/me/notes.txt")).resolves.toEqual({
      ok: false,
      error: "not-a-directory",
    });
  });
});
