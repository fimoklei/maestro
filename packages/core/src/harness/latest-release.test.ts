import { describe, expect, it } from "vitest";
import { InMemoryHarnessGit } from "./harness-git.fake";
import { latestReleaseInClone, readLatestRelease } from "./latest-release";

const taggedWorld = () => {
  const git = new InMemoryHarnessGit().settled({ tdd: "same" }, "bbb");
  git.tags = [
    { name: "v0.9.0", commit: "aaa" },
    { name: "v0.10.0", commit: "bbb" },
    { name: "nightly", commit: "ccc" },
  ];
  return git;
};

describe("readLatestRelease", () => {
  it("reads the highest release tag in the clone", async () => {
    const git = taggedWorld();

    const { latest } = await readLatestRelease(git, git.root);

    expect(latest).toEqual({
      known: true,
      tag: { name: "v0.10.0", commit: "bbb" },
      tags: git.tags,
    });
  });

  it("knows no release in a clone without release tags that records no fetch, and does not fetch", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "same" });
    git.tags = [{ name: "nightly", commit: "settled" }];

    const { latest } = await readLatestRelease(git, git.root);

    expect(latest).toEqual({ known: false });
    expect(git.fetches).toBe(0);
  });

  it("knows no release when the tag namespace cannot be read", async () => {
    const git = taggedWorld();
    git.tags = null;

    const { latest } = await readLatestRelease(git, git.root);

    expect(latest).toEqual({ known: false });
  });

  it("reports a fetched harness without release tags as never released", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "same" });
    git.tags = [{ name: "nightly", commit: "settled" }];
    git.fetched = true;

    const { latest } = await readLatestRelease(git, git.root);

    expect(latest).toEqual({ known: true, tag: null, tags: git.tags });
  });
});

describe("latestReleaseInClone", () => {
  const reading = (git: InMemoryHarnessGit) =>
    latestReleaseInClone({ git, fetchHarness: (root) => git.fetch(root) });

  it("answers from the tags in the clone without fetching", async () => {
    const git = taggedWorld();

    const latest = await reading(git)(git.root);

    expect(latest).toMatchObject({ known: true, tag: { name: "v0.10.0" } });
    expect(git.fetches).toBe(0);
  });

  it("fetches a clone that was never read before it answers", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "same" }, "bbb");
    git.arrivals.push(() => {
      git.tags = [{ name: "v1.0.0", commit: "bbb" }];
    });

    await expect(reading(git)(git.root)).resolves.toMatchObject({
      known: true,
      tag: { name: "v1.0.0" },
    });
  });

  it("answers that nothing is released once a fetch has shown it, and asks GitHub no more", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "same" });
    const read = reading(git);

    await read(git.root);
    await expect(read(git.root)).resolves.toEqual({
      known: true,
      tag: null,
      tags: [],
    });

    expect(git.fetches).toBe(1);
  });

  it("knows no release while the fetch fails, and fetches again on the next read", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "same" });
    git.fetchOutcomes = ["offline", "fetched"];
    const read = reading(git);

    await expect(read(git.root)).resolves.toEqual({ known: false });
    await expect(read(git.root)).resolves.toMatchObject({ known: true });
  });

  it("knows no release when a broken-off fetch left only another tag", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "same" });
    git.tags = [{ name: "nightly", commit: "settled" }];
    git.fetchOutcomes = ["fetch-failed"];

    await expect(reading(git)(git.root)).resolves.toEqual({ known: false });
  });

  it("knows no release when the fetch rejects", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "same" });
    const read = latestReleaseInClone({
      git,
      fetchHarness: async () => {
        throw new Error("config not writable");
      },
    });

    await expect(read(git.root)).resolves.toEqual({ known: false });
  });

  it("knows no release and does not fetch when the tags cannot be read", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "same" });
    git.tags = null;

    await expect(reading(git)(git.root)).resolves.toEqual({ known: false });
    expect(git.fetches).toBe(0);
  });
});
