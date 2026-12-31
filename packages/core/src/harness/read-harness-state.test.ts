import { describe, expect, it } from "vitest";
import { HarnessFetchGate } from "./harness-fetch-gate";
import { InMemoryHarnessGit } from "./harness-git.fake";
import type {
  HarnessReviewPort,
  HarnessReviewRead,
} from "./harness-review-port";
import type { HarnessFreshness } from "./read-harness-state";
import { ReadHarnessState } from "./read-harness-state";

const FETCHED: HarnessFreshness = {
  outcome: "fetched",
  lastFetchedAt: "2026-08-01T07:00:00.000Z",
};

const FETCH_TIME = new Date("2026-08-03T09:14:00.000Z");

function stubFreshness(
  initial: HarnessFreshness = {
    outcome: null,
    lastFetchedAt: null,
  },
) {
  let current = initial;
  return {
    read: async (_root: string) => current,
    record: async (_root: string, freshness: HarnessFreshness) => {
      current = freshness;
    },
  };
}

const releasedWorld = (skills: Record<string, string> = { tdd: "same" }) => {
  const git = new InMemoryHarnessGit().settled(skills, "aaa");
  git.tags = [
    { name: "v0.4.0", commit: "old" },
    { name: "v0.5.0", commit: "aaa" },
  ];
  return git;
};

const mergedSinceRelease = (
  atRelease: Record<string, string>,
  atTip: Record<string, string>,
) => {
  const git = releasedWorld(atRelease);
  git.commit("bbb", atTip, { parent: "aaa" });
  git.tip = "bbb";
  git.head = "bbb";
  git.working = { ...atTip };
  return git;
};

function buildRead(
  git: InMemoryHarnessGit,
  overrides?: {
    root?: string | undefined;
    resolveRoot?: () => Promise<string | undefined>;
    freshness?: ReturnType<typeof stubFreshness>;
    review?: HarnessReviewRead;
    readReviews?: HarnessReviewPort["readReviews"];
    readViewer?: HarnessReviewPort["readViewer"];
  },
) {
  const freshness = overrides?.freshness ?? stubFreshness(FETCHED);
  const gate = new HarnessFetchGate({
    git,
    freshness,
    now: () => FETCH_TIME,
    fetched: () => {},
  });
  return new ReadHarnessState({
    resolveRoot:
      overrides?.resolveRoot ??
      (async () =>
        overrides && "root" in overrides ? overrides.root : "/harness"),
    git,
    freshness,
    fetchHarness: (root) => gate.fetchFresh(root),
    review: {
      readReviews:
        overrides?.readReviews ??
        (async (_origin, branches) => {
          const review = overrides?.review ?? {
            outcome: "read",
            requests: [],
          };
          return review.outcome === "read"
            ? {
                ...review,
                requests: review.requests.filter((request) =>
                  branches.includes(request.headBranch),
                ),
              }
            : review;
        }),
      readViewer:
        overrides?.readViewer ??
        (async () => ({ outcome: "read", login: "fimoklei" })),
    },
  });
}

describe("ReadHarnessState", () => {
  it("reads the released harness when the highest tag is the default branch tip", async () => {
    const read = buildRead(releasedWorld());

    await expect(read.execute()).resolves.toEqual({
      ok: true,
      state: {
        origin: "github.com/acme/harness",
        github: {
          kind: "link",
          url: "https://github.com/acme/harness",
        },
        latestRelease: { known: true, version: "v0.5.0" },
        defaultBranch: "main",
        releaseState: "released",
        freshness: FETCHED,
        cloneSync: "current",
        localHeadCommit: "aaa",
        stages: {
          proposal: { outcome: "read", rows: [] },
          review: { outcome: "read", rows: [] },
          release: { outcome: "read", rows: [] },
        },
        waiting: [],
      },
    });
  });

  it("names the change waiting on each released item that merged since the release", async () => {
    const read = buildRead(
      mergedSinceRelease(
        { tdd: "t1", grilling: "g1" },
        { tdd: "t2", research: "r1" },
      ),
    );

    const result = await read.execute();

    expect(result.ok ? result.state.waiting : null).toEqual(
      expect.arrayContaining([
        {
          type: "skill",
          name: "tdd",
          stage: "pending-release",
          change: "edit",
          renamedTo: null,
        },
        {
          type: "skill",
          name: "grilling",
          stage: "pending-release",
          change: "deletion",
          renamedTo: null,
        },
      ]),
    );
    expect(result.ok ? result.state.waiting : null).toHaveLength(2);
  });

  it("lists what merged since the release as green Pending release rows", async () => {
    const read = buildRead(
      mergedSinceRelease(
        { tdd: "t1", grilling: "g1" },
        { tdd: "t2", research: "r1" },
      ),
    );

    const result = await read.execute();

    expect(result).toMatchObject({
      ok: true,
      state: {
        stages: {
          release: {
            outcome: "read",
            rows: [
              {
                name: "grilling",
                status: "not-yet-released",
                change: "deletion",
              },
              {
                name: "research",
                status: "not-yet-released",
                change: "addition",
              },
              { name: "tdd", status: "not-yet-released", change: "edit" },
            ],
          },
        },
      },
    });
  });

  it("calls the comparison unknown when a ref's skills could not be read", async () => {
    const git = mergedSinceRelease({ tdd: "t1" }, { tdd: "t2" });
    git.unreadable.add("aaa");

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        releaseState: "unknown",
        stages: { release: { outcome: "unknown" } },
      },
    });
  });

  it("reads a never-released harness without calling it a failure", async () => {
    const git = releasedWorld();
    git.tags = [];
    git.fetched = true;

    const result = await buildRead(git).execute();

    expect(result).toMatchObject({
      ok: true,
      state: {
        latestRelease: { known: true, version: null },
        releaseState: "never-released",
      },
    });
  });

  it("reads merged work the released harness does not carry as pending release", async () => {
    const read = buildRead(mergedSinceRelease({ tdd: "t1" }, { tdd: "t2" }));

    const result = await read.execute();

    expect(result).toMatchObject({
      ok: true,
      state: {
        latestRelease: { known: true, version: "v0.5.0" },
        releaseState: "pending-release",
      },
    });
  });

  it("reads a default branch that moved without touching a skill as released", async () => {
    const read = buildRead(mergedSinceRelease({ tdd: "t1" }, { tdd: "t1" }));

    await expect(read.execute()).resolves.toMatchObject({
      ok: true,
      state: {
        latestRelease: { known: true, version: "v0.5.0" },
        releaseState: "released",
        stages: { release: { outcome: "read", rows: [] } },
      },
    });
  });

  it("does not claim work is waiting while the default branch is unknown", async () => {
    const git = releasedWorld();
    git.defaultBranch = null;
    git.tip = null;

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        latestRelease: { known: true, version: "v0.5.0" },
        releaseState: "unknown",
        stages: { release: { outcome: "unknown" } },
      },
    });
  });

  it("never calls a harness unreleased on a clone that was never read, whatever the config remembers", async () => {
    const git = releasedWorld();
    git.tags = [];
    const read = buildRead(git);

    await expect(read.execute()).resolves.toMatchObject({
      ok: true,
      state: {
        latestRelease: { known: false },
        releaseState: "unknown",
      },
    });
  });

  it("never calls a harness unreleased on tags it could not read", async () => {
    const git = releasedWorld();
    git.tags = null;

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        latestRelease: { known: false },
        releaseState: "unknown",
      },
    });
  });

  it("refuses when no harness is connected", async () => {
    const read = buildRead(releasedWorld(), { root: undefined });

    await expect(read.execute()).resolves.toEqual({
      ok: false,
      error: "not-configured",
    });
  });

  it("refuses an origin apm could never resolve, rather than showing a guess", async () => {
    const git = releasedWorld();
    git.originUrl = "/srv/mirrors/harness.git";

    await expect(buildRead(git).execute()).resolves.toEqual({
      ok: false,
      error: "no-usable-origin",
    });
  });
});

describe("ReadHarnessState stages", () => {
  it("gives each skill a row in every stage it belongs to, in name order", async () => {
    const git = releasedWorld({ docs: "same", tdd: "same" });
    git.commit("tdd-tip", { docs: "same", tdd: "pushed" }, { parent: "aaa" });
    git.promote = { tdd: "tdd-tip" };
    git.working = { docs: "edited", tdd: "same" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: {
            rows: [
              { name: "docs", status: "not-yet-proposed" },
              {
                name: "tdd",
                status: "new-local-work",
                concurrentChange: false,
              },
            ],
          },
          review: { rows: [{ name: "tdd", status: "pull-request-missing" }] },
        },
      },
    });
  });

  it("finds a skill that exists only on a promote branch", async () => {
    const git = releasedWorld({});
    git.commit("fresh-tip", { fresh: "pushed" }, { parent: "aaa" });
    git.promote = { fresh: "fresh-tip" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          review: {
            rows: [{ name: "fresh", status: "pull-request-missing" }],
          },
        },
      },
    });
  });

  it("surfaces a promote branch that proposes deleting its skill", async () => {
    const git = releasedWorld();
    git.commit("tdd-tip", {}, { parent: "aaa" });
    git.promote = { tdd: "tdd-tip" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: {
            rows: [
              {
                name: "tdd",
                status: "new-local-work",
                concurrentChange: false,
              },
            ],
          },
          review: {
            rows: [
              {
                name: "tdd",
                status: "pull-request-missing",
                change: "deletion",
              },
            ],
          },
        },
      },
    });
  });

  it("marks a skill deleted from disk as a local deletion", async () => {
    const git = releasedWorld();
    git.working = {};

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: {
            rows: [
              { name: "tdd", status: "not-yet-proposed", change: "deletion" },
            ],
          },
        },
      },
    });
  });

  it("reads a renamed directory as one deletion and one addition", async () => {
    const git = releasedWorld({ "old-name": "same" });
    git.working = { "new-name": "same" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: {
            rows: [
              {
                name: "new-name",
                status: "not-yet-proposed",
                change: "addition",
              },
              {
                name: "old-name",
                status: "not-yet-proposed",
                change: "deletion",
              },
            ],
          },
        },
      },
    });
  });

  it("leaves a clone that is only behind with nothing of its own waiting", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "older" }, "older");
    git.commit("newer", { tdd: "newer" }, { parent: "older" });
    git.tip = "newer";

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: { stages: { proposal: { rows: [] }, review: { rows: [] } } },
    });
  });

  it("never reads a skill this clone has not pulled yet as a local deletion", async () => {
    const git = new InMemoryHarnessGit().settled({}, "mine");
    git.commit("theirs", { tdd: "newer" }, { parent: "mine" });
    git.tip = "theirs";

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: { stages: { proposal: { rows: [] } } },
    });
  });

  it("flags a skill this clone has not pulled yet as a concurrent change once it is edited locally", async () => {
    const git = new InMemoryHarnessGit().settled({}, "mine");
    git.commit("theirs", { tdd: "newer" }, { parent: "mine" });
    git.tip = "theirs";
    git.working = { tdd: "new" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: { rows: [{ name: "tdd", concurrentChange: true }] },
        },
      },
    });
  });

  it("calls the local stages unknown when a local ref could not be read", async () => {
    const git = releasedWorld();
    git.unreadable.add("HEAD");

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        releaseState: "unknown",
        stages: {
          proposal: { outcome: "unknown" },
          review: { outcome: "unknown" },
        },
      },
    });
  });

  it("flags a local edit whose remote content already moved on as a concurrent change", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "same" }, "fork");
    git.commit("theirs", { tdd: "theirs" }, { parent: "fork" });
    git.tip = "theirs";
    git.working = { tdd: "mine" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: {
            rows: [
              {
                name: "tdd",
                status: "not-yet-proposed",
                concurrentChange: true,
              },
            ],
          },
        },
      },
    });
  });

  it("leaves a plain local edit with no concurrent change", async () => {
    const git = releasedWorld();
    git.working = { tdd: "edited" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: {
            rows: [
              {
                name: "tdd",
                status: "not-yet-proposed",
                change: "edit",
                concurrentChange: false,
              },
            ],
          },
        },
      },
    });
  });

  it("never flags the author's own unpushed commit as a teammate's change", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "old" }, "base");
    git.commit("mine", { tdd: "mine-1" }, { parent: "base" });
    git.head = "mine";
    git.working = { tdd: "mine-2" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: { rows: [{ name: "tdd", concurrentChange: false }] },
        },
      },
    });
  });

  it("never flags the author's own merged change as a teammate's while the clone lags", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "old" }, "base");
    git.ownAuthor = "fimoklei";
    git.commit("merged", { tdd: "mine-1" }, { parent: "base" });
    git.tip = "merged";
    git.working = { tdd: "mine-2" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: { rows: [{ name: "tdd", concurrentChange: false }] },
        },
      },
    });
  });

  it("flags a teammate's merged change while the clone lags, whoever the author is", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "old" }, "base");
    git.ownAuthor = "fimoklei";
    git.commit(
      "merged",
      { tdd: "theirs" },
      { parent: "base", author: "teammate" },
    );
    git.tip = "merged";
    git.working = { tdd: "mine" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: { rows: [{ name: "tdd", concurrentChange: true }] },
        },
      },
    });
  });

  it("lists a change committed on a feature branch in Pending proposal", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "old" }, "base");
    git.commit("feature", { tdd: "mine" }, { parent: "base" });
    git.head = "feature";
    git.working = { tdd: "mine" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: {
            rows: [{ name: "tdd", change: "edit", concurrentChange: false }],
          },
        },
      },
    });
  });

  it("lists a deletion committed on a feature branch in Pending proposal", async () => {
    const git = new InMemoryHarnessGit().settled({ tdd: "old" }, "base");
    git.commit("feature", {}, { parent: "base" });
    git.head = "feature";
    git.working = {};

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: { proposal: { rows: [{ name: "tdd", change: "deletion" }] } },
      },
    });
  });

  it("never lets a teammate's change to a different skill block this one's promotion", async () => {
    const git = new InMemoryHarnessGit();
    git.commit("base", { tdd: "same", grilling: "old" });
    git.commit(
      "theirs",
      { tdd: "same", grilling: "theirs" },
      { parent: "base" },
    );
    git.commit("mine", { tdd: "mine", grilling: "old" }, { parent: "base" });
    git.tip = "theirs";
    git.head = "mine";
    git.working = { tdd: "mine-2", grilling: "old" };

    await expect(buildRead(git).execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: { rows: [{ name: "tdd", concurrentChange: false }] },
        },
      },
    });
  });

  it("reads GitHub once for the whole Harness, asking for the proposal branch of each item and the categories list", async () => {
    const seen: { origin: string; branches: readonly string[] }[] = [];
    const git = mergedSinceRelease(
      { tdd: "t1" },
      { tdd: "t2", research: "r1" },
    );
    git.commit(
      "grill-tip",
      { tdd: "t2", research: "r1", grilling: "g1" },
      {
        parent: "bbb",
      },
    );
    git.promote = { grilling: "grill-tip" };
    const read = buildRead(git, {
      readReviews: async (origin, branches) => {
        seen.push({ origin: origin.ownerRepo, branches });
        return { outcome: "read", requests: [] };
      },
    });

    await read.execute();

    expect(seen).toHaveLength(1);
    expect(seen[0]?.origin).toBe("acme/harness");
    expect([...(seen[0]?.branches ?? [])].sort()).toEqual([
      "maestro/grilling",
      "maestro/list.categories",
      "maestro/research",
      "maestro/tdd",
    ]);
  });

  it("asks for the old name's branch of a rename waiting for release", async () => {
    const asked: string[] = [];
    const read = buildRead(
      mergedSinceRelease({ tdd: "t1" }, { "test-first": "t1" }),
      {
        readReviews: async (_origin, branches) => {
          asked.push(...branches);
          return { outcome: "read", requests: [] };
        },
      },
    );

    const result = await read.execute();

    expect(result).toMatchObject({
      ok: true,
      state: {
        stages: {
          release: { rows: [{ name: "test-first", previousName: "tdd" }] },
        },
      },
    });
    expect(asked).toContain("maestro/tdd");
  });

  it("finds the merged request of a deletion waiting for release after GitHub deleted its branch", async () => {
    const world = mergedSinceRelease(
      { tdd: "t1", research: "r1" },
      { research: "r1" },
    );
    const read = buildRead(world, {
      review: {
        outcome: "read",
        requests: [
          {
            number: 8,
            url: "https://github.com/acme/harness/pull/8",
            state: "merged",
            draft: false,
            decision: null,
            reviewers: [],
            headOwner: "acme",
            headRepo: "harness",
            headBranch: "maestro/tdd",
            headCommit: "a7cbf2efbd0eb978503342906593ef81ca724894",
            baseBranch: "main",
            author: "fimoklei",
            title: "Delete skill: tdd",
          },
        ],
      },
    });

    await expect(read.execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          release: { rows: [{ name: "tdd", mergedRequest: 8 }] },
        },
      },
    });
  });

  it("reads another contributor's open request as the one the skill waits on", async () => {
    const seen: string[] = [];
    const git = releasedWorld();
    git.commit("tdd-tip", { tdd: "theirs" }, { parent: "aaa" });
    git.promote = { tdd: "tdd-tip" };
    const read = buildRead(git, {
      review: {
        outcome: "read",
        requests: [
          {
            number: 45,
            url: "https://github.com/acme/harness/pull/45",
            state: "open",
            draft: false,
            decision: null,
            reviewers: [],
            headOwner: "acme",
            headRepo: "harness",
            headBranch: "maestro/tdd",
            headCommit: "3d0f1a9c5b7e2846f0a1c3d5e7b9081726354adf",
            baseBranch: "main",
            author: "teammate",
            title: "Edit skill: tdd",
          },
        ],
      },
      readViewer: async (origin) => {
        seen.push(origin.ownerRepo);
        return { outcome: "read", login: "fimoklei" };
      },
    });

    await expect(read.execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          review: {
            rows: [
              {
                name: "tdd",
                status: "proposed-by-other",
                waitingOn: "teammate",
              },
            ],
          },
        },
      },
    });
    expect(seen).toEqual(["acme/harness"]);
  });

  it("asks nobody who is signed in when no review read came back", async () => {
    let asked = false;
    const read = buildRead(releasedWorld(), {
      review: { outcome: "unavailable", reason: "no-gh" },
      readViewer: async () => {
        asked = true;
        return { outcome: "unavailable" };
      },
    });

    await read.execute();

    expect(asked).toBe(false);
  });

  it("leaves the local stages readable when the review check is unavailable", async () => {
    const git = releasedWorld();
    git.working = { tdd: "edited" };
    const read = buildRead(git, {
      review: { outcome: "unavailable", reason: "no-gh" },
    });

    await expect(read.execute()).resolves.toMatchObject({
      ok: true,
      state: {
        stages: {
          proposal: { rows: [{ name: "tdd", status: "not-yet-proposed" }] },
          review: { outcome: "unavailable" },
          release: { outcome: "read" },
        },
      },
    });
  });
});

describe("ReadHarnessState refresh", () => {
  it("records the time a fetch succeeded, so the state's age is readable", async () => {
    const read = buildRead(releasedWorld(), { freshness: stubFreshness() });

    const result = await read.refresh();

    expect(result).toMatchObject({
      ok: true,
      state: {
        freshness: {
          outcome: "fetched",
          lastFetchedAt: "2026-08-03T09:14:00.000Z",
        },
      },
    });
  });

  it("keeps the last successful time when a later fetch finds no network", async () => {
    const git = releasedWorld();
    git.fetchOutcomes = ["offline"];
    const read = buildRead(git, {
      freshness: stubFreshness({
        outcome: "fetched",
        lastFetchedAt: "2026-08-01T07:00:00.000Z",
      }),
    });

    const result = await read.refresh();

    expect(result).toMatchObject({
      ok: true,
      state: {
        freshness: {
          outcome: "offline",
          lastFetchedAt: "2026-08-01T07:00:00.000Z",
        },
      },
    });
  });

  it("holds a fetch that got a reply saying no apart from no network at all", async () => {
    const git = releasedWorld();
    git.fetchOutcomes = ["fetch-failed"];
    const read = buildRead(git, { freshness: stubFreshness() });

    const result = await read.refresh();

    expect(result).toMatchObject({
      ok: true,
      state: {
        freshness: { outcome: "fetch-failed", lastFetchedAt: null },
      },
    });
  });

  it("reads back the same harness it fetched, even if the connection changed", async () => {
    const roots = ["/harness-a", "/harness-b"];
    const git = releasedWorld();
    git.root = "/harness-a";
    const read = buildRead(git, {
      resolveRoot: async () => roots.shift() ?? "/harness-b",
    });

    await expect(read.refresh()).resolves.toMatchObject({
      ok: true,
      state: { localHeadCommit: "aaa" },
    });
    expect(git.fetches).toBe(1);
  });

  it("reads what the fetch brought without moving the clone", async () => {
    const git = releasedWorld();
    git.teammatePushes("bbb", { tdd: "theirs" });

    await expect(buildRead(git).refresh()).resolves.toMatchObject({
      ok: true,
      state: {
        cloneSync: "current",
        localHeadCommit: "aaa",
        stages: {
          proposal: { rows: [] },
          release: { rows: [{ name: "tdd" }] },
        },
      },
    });
    expect(git.working).toEqual({ tdd: "same" });
  });

  it("reports a clone whose HEAD cannot be read", async () => {
    const git = releasedWorld();
    git.cloneSync = "unreadable";

    await expect(buildRead(git).refresh()).resolves.toMatchObject({
      ok: true,
      state: { cloneSync: "unreadable" },
    });
  });

  it("answers two refreshes at once with one fetch", async () => {
    let releaseFetch = () => {};
    const git = releasedWorld();
    git.fetchHold = new Promise<void>((resolve) => {
      releaseFetch = resolve;
    });
    const read = buildRead(git);

    const both = Promise.all([read.refresh(), read.refresh()]);
    releaseFetch();
    const [first, second] = await both;

    expect(git.fetches).toBe(1);
    expect(first).toEqual(second);
  });

  it("never fetches from a harness that is not connected", async () => {
    const git = releasedWorld();
    const read = buildRead(git, { root: undefined });

    await expect(read.refresh()).resolves.toEqual({
      ok: false,
      error: "not-configured",
    });
    expect(git.fetches).toBe(0);
  });
});
