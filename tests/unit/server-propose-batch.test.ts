// Propose changes over HTTP: the composition over the in-memory Harness, each
// item its own branch and pull request, followed as a run the server owns.
import type { BatchItemOutcome, ReviewRequest, RunEnd } from "@maestro/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  InMemoryHarnessGit,
  treeHash,
} from "../../packages/core/src/harness/harness-git.fake";
import { InMemoryFileSystem } from "../../packages/core/src/registry/file-system.fake";
import { inMemoryApp } from "../helpers/in-memory-app";
import { type StubReview, stubReview } from "../helpers/stub-review";

const HARNESS = "/harness";

type Ref = {
  type: "skill" | "prompt";
  name: string;
  change: "addition" | "edit";
};

// One released commit everywhere; each test then edits the working clone.
const world = (options: { review?: StubReview } = {}) => {
  const harness = new InMemoryHarnessGit().settled(
    { tdd: "tdd as released", "lint-fix": "lint as released" },
    "released",
    { "pr-review": "Review $ARGUMENTS\n" },
  );
  const review = options.review ?? stubReview();
  const env: NodeJS.ProcessEnv = {
    HOME: "/home",
    MAESTRO_HOME: "/maestro-home",
    MAESTRO_INVENTORY_PATH: HARNESS,
  };
  const app = inMemoryApp({
    env,
    fs: new InMemoryFileSystem({ directories: { [HARNESS]: HARNESS } }),
    git: { harness },
    gh: review,
  });
  return { app, harness, review, env };
};

type App = ReturnType<typeof world>["app"];

type Progress = {
  outcomes: BatchItemOutcome[];
  running: { type: string; name: string } | null;
  end: RunEnd | null;
};

const startBatch = async (app: App, items: unknown) => {
  const response = await app.request("/api/harness/promote/batch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ items }),
  });
  return { status: response.status, text: await response.text() };
};

const readRun = async (app: App, runId: string) => {
  const response = await app.request(`/api/harness/promote/batch/${runId}`);
  return { status: response.status, text: await response.text() };
};

const readRunning = async (app: App) => {
  const response = await app.request("/api/harness/promote/batch");
  return { status: response.status, body: await response.json() };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const proposeBatch = async (app: App, items: unknown) => {
  const started = await startBatch(app, items);
  if (started.status !== 202) {
    return { ...started, runId: undefined, outcomes: [], report: undefined };
  }
  const { runId } = JSON.parse(started.text) as { runId: string };
  for (let read = 0; read < 1000; read += 1) {
    const progress = JSON.parse((await readRun(app, runId)).text) as Progress;
    if (progress.end?.outcome === "reported") {
      return { ...started, runId, ...progress, report: progress.end.report };
    }
    await settle();
  }
  throw new Error("the run never reported");
};

// The edits and additions most tests propose: two skills and a prompt.
const MIXED: Ref[] = [
  { type: "skill", name: "tdd", change: "edit" },
  { type: "skill", name: "code-review", change: "addition" },
  { type: "prompt", name: "pr-review", change: "edit" },
];

const editMixed = (harness: InMemoryHarnessGit) => {
  harness.working = {
    ...harness.working,
    tdd: "tdd, edited",
    "code-review": "a new skill",
  };
  harness.workingPrompts = { "pr-review": "Review $ARGUMENTS twice\n" };
};

const openRequest = (over: Partial<ReviewRequest>): ReviewRequest => ({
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
  author: "fimoklei",
  title: "Edit skill: tdd",
  ...over,
});

describe("POST /api/harness/promote/batch", () => {
  it("proposes skills and prompts, additions and edits, each on its own branch and pull request", async () => {
    const { app, harness, review } = world();
    editMixed(harness);

    const { status, report } = await proposeBatch(app, MIXED);

    expect(status).toBe(202);
    expect(
      harness.pushed.map(({ type, name, kind }) => [type, name, kind]),
    ).toEqual([
      ["skill", "tdd", "edit"],
      ["skill", "code-review", "addition"],
      ["prompt", "pr-review", "edit"],
    ]);
    expect(review.created.map((each) => each.title)).toEqual([
      "Edit skill: tdd",
      "Add skill: code-review",
      "Edit prompt: pr-review",
    ]);
    expect(report).toEqual({
      proposed: [
        {
          type: "skill",
          name: "tdd",
          branch: "maestro/tdd",
          compareUrl:
            "https://github.com/acme/harness/compare/main...maestro/tdd?expand=1",
          pullRequest: {
            state: "opened",
            number: 101,
            url: "https://github.com/acme/harness/pull/101",
          },
        },
        {
          type: "skill",
          name: "code-review",
          branch: "maestro/code-review",
          compareUrl:
            "https://github.com/acme/harness/compare/main...maestro/code-review?expand=1",
          pullRequest: {
            state: "opened",
            number: 102,
            url: "https://github.com/acme/harness/pull/102",
          },
        },
        {
          type: "prompt",
          name: "pr-review",
          branch: "maestro/prompt.pr-review",
          compareUrl:
            "https://github.com/acme/harness/compare/main...maestro/prompt.pr-review?expand=1",
          pullRequest: {
            state: "opened",
            number: 103,
            url: "https://github.com/acme/harness/pull/103",
          },
        },
      ],
      failed: [],
      gh: "available",
    });
  });

  it("answers the start before the items finish, and reads each finished item and the running one", async () => {
    const { app, harness } = world();
    editMixed(harness);
    let release: () => void = () => {};
    harness.fetchHold = new Promise((resolve) => {
      release = resolve;
    });

    const started = await startBatch(app, MIXED);

    expect(started.status).toBe(202);
    const { runId } = JSON.parse(started.text) as { runId: string };
    const first = await readRun(app, runId);
    expect(first.status).toBe(200);
    expect(JSON.parse(first.text)).toEqual({
      items: MIXED,
      outcomes: [],
      running: { type: "skill", name: "tdd" },
      before: expect.objectContaining({ outcome: "read" }),
      end: null,
    });
    expect(harness.pushed).toEqual([]);

    release();
    harness.fetchHold = null;
    let progress: Progress = JSON.parse(first.text);
    while (progress.end === null) {
      await settle();
      progress = JSON.parse((await readRun(app, runId)).text);
    }
    expect(
      progress.outcomes.map((outcome) => `${outcome.name}: ${outcome.ok}`),
    ).toEqual(["tdd: true", "code-review: true", "pr-review: true"]);
    expect(progress.running).toBeNull();
  });

  it("answers 404 for a run it does not know", async () => {
    const { app } = world();

    const { status, text } = await readRun(
      app,
      "6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f",
    );

    expect(status).toBe(404);
    expect(JSON.parse(text)).toEqual({ error: "no-such-run" });
  });

  it("refuses nothing when a teammate merges another skill during the batch", async () => {
    const { app, harness } = world();
    editMixed(harness);
    // Lands with the batch's third fetch, before code-review's re-check: a
    // change to lint-fix only.
    harness.arrivals.push(
      () => {},
      () => {},
      () => {
        harness.commit(
          "merged-lint",
          { tdd: "tdd as released", "lint-fix": "lint, merged by a teammate" },
          {
            parent: "released",
            author: "teammate",
            prompts: { "pr-review": "Review $ARGUMENTS\n" },
          },
        );
        harness.tip = "merged-lint";
      },
    );

    const { report } = await proposeBatch(app, MIXED);

    expect(harness.tip).toBe("merged-lint");
    expect(report).toMatchObject({ failed: [] });
    expect(harness.pushed.map(({ name }) => name)).toEqual([
      "tdd",
      "code-review",
      "pr-review",
    ]);
  });

  it("lands the other items when one push fails, and collapses identical failures into one line", async () => {
    const { app, harness, review } = world();
    editMixed(harness);
    harness.working = { ...harness.working, "lint-fix": "lint, edited" };
    harness.pushOutcomes = {
      tdd: "push-failed",
      "prompt.pr-review": "push-failed",
    };

    const { status, report } = await proposeBatch(app, [
      ...MIXED,
      { type: "skill", name: "lint-fix", change: "edit" },
    ]);

    expect(status).toBe(202);
    expect(harness.pushed.map(({ name }) => name)).toEqual([
      "code-review",
      "lint-fix",
    ]);
    expect(review.created.map((each) => each.head)).toEqual([
      "maestro/code-review",
      "maestro/lint-fix",
    ]);
    expect(report).toMatchObject({
      proposed: [{ name: "code-review" }, { name: "lint-fix" }],
      failed: [
        {
          error: "promote-failed",
          items: [
            { type: "skill", name: "tdd" },
            { type: "prompt", name: "pr-review" },
          ],
        },
      ],
    });
  });

  it("opens no duplicate pull request when the batch runs again after a partial failure", async () => {
    const { app, harness, review } = world();
    editMixed(harness);
    harness.pushOutcomes = { tdd: "push-failed" };
    await proposeBatch(app, MIXED);
    // GitHub now holds the two requests the first run opened.
    review.answer({
      outcome: "read",
      complete: true,
      limit: 100,
      requests: [
        openRequest({
          number: 101,
          url: "https://github.com/acme/harness/pull/101",
          headBranch: "maestro/code-review",
          title: "Add skill: code-review",
        }),
        openRequest({
          number: 102,
          url: "https://github.com/acme/harness/pull/102",
          headBranch: "maestro/prompt.pr-review",
          title: "Edit prompt: pr-review",
        }),
      ],
    });
    harness.pushOutcomes = {};

    const { report } = await proposeBatch(app, MIXED);

    expect(review.created.map((each) => each.head)).toEqual([
      "maestro/code-review",
      "maestro/prompt.pr-review",
      "maestro/tdd",
    ]);
    expect(report).toMatchObject({
      proposed: [
        { name: "tdd", pullRequest: { state: "opened", number: 103 } },
        { name: "code-review", pullRequest: { state: "updated", number: 101 } },
        { name: "pr-review", pullRequest: { state: "updated", number: 102 } },
      ],
      failed: [],
    });
  });

  it("pushes every branch and gives each item its compare page when no pull request opens", async () => {
    const { app, harness, review } = world();
    editMixed(harness);
    // gh answers the read but refuses every request, so each pushed branch
    // stays without one.
    review.answerWrite({ ok: false, error: "unavailable" });

    const { status, report } = await proposeBatch(app, MIXED);

    expect(status).toBe(202);
    expect(harness.pushed.map(({ name }) => name)).toEqual([
      "tdd",
      "code-review",
      "pr-review",
    ]);
    expect(report).toEqual({
      proposed: [
        expect.objectContaining({
          name: "tdd",
          compareUrl:
            "https://github.com/acme/harness/compare/main...maestro/tdd?expand=1",
          pullRequest: { state: "missing", gh: "available" },
        }),
        expect.objectContaining({
          name: "code-review",
          compareUrl:
            "https://github.com/acme/harness/compare/main...maestro/code-review?expand=1",
          pullRequest: { state: "missing", gh: "available" },
        }),
        expect.objectContaining({
          name: "pr-review",
          compareUrl:
            "https://github.com/acme/harness/compare/main...maestro/prompt.pr-review?expand=1",
          pullRequest: { state: "missing", gh: "available" },
        }),
      ],
      failed: [],
      gh: "available",
    });
  });

  it("says gh was not available when the review read found no gh", async () => {
    const review = stubReview({ outcome: "unavailable", reason: "no-gh" });
    review.answerWrite({ ok: false, error: "unavailable" });
    const { app, harness } = world({ review });
    editMixed(harness);

    const { report } = await proposeBatch(app, MIXED);

    expect(harness.pushed).toHaveLength(3);
    expect(report).toMatchObject({ gh: "absent" });
  });

  it("says gh was available when it answered but opened no pull request", async () => {
    const { app, harness, review } = world();
    editMixed(harness);
    review.answerWrite({ ok: false, error: "failed" });

    const { report } = await proposeBatch(app, MIXED);

    expect(report).toMatchObject({ gh: "available" });
  });

  it("refuses an item that waits on another contributor's open proposal, and proposes the rest", async () => {
    const review = stubReview({
      outcome: "read",
      complete: true,
      limit: 100,
      requests: [openRequest({ author: "mvdberg", number: 198 })],
    });
    const { app, harness } = world({ review });
    editMixed(harness);

    const { report } = await proposeBatch(app, MIXED);

    expect(harness.pushed.map(({ name }) => name)).toEqual([
      "code-review",
      "pr-review",
    ]);
    expect(report).toMatchObject({
      failed: [
        {
          error: "proposed-by-other",
          items: [{ type: "skill", name: "tdd" }],
        },
      ],
    });
  });

  it("states an unusable name as that item's refusal", async () => {
    const { app, harness } = world();
    editMixed(harness);

    const { report } = await proposeBatch(app, [
      { type: "skill", name: "Not A Slug", change: "addition" },
      { type: "skill", name: "tdd", change: "edit" },
    ]);

    expect(report).toMatchObject({
      proposed: [{ name: "tdd" }],
      failed: [
        {
          error: "invalid-skill",
          items: [{ type: "skill", name: "Not A Slug" }],
        },
      ],
    });
  });
});

describe("POST /api/harness/promote/batch refusing the whole batch", () => {
  it("answers 409 before any push when no Harness is connected", async () => {
    const { app, harness, env } = world();
    delete env.MAESTRO_INVENTORY_PATH;
    editMixed(harness);

    const { status, text } = await proposeBatch(app, MIXED);

    expect(status).toBe(409);
    expect(JSON.parse(text)).toEqual({ error: "not-configured" });
    expect(harness.pushed).toEqual([]);
  });

  it("answers 422 before any push when the origin is not on GitHub", async () => {
    const { app, harness } = world();
    harness.originUrl = "/srv/git/harness.git";
    editMixed(harness);

    const { status, text } = await proposeBatch(app, MIXED);

    expect(status).toBe(422);
    expect(JSON.parse(text)).toEqual({ error: "no-usable-origin" });
    expect(harness.pushed).toEqual([]);
  });

  it("refuses a second batch while one runs", async () => {
    const { app, harness } = world();
    editMixed(harness);
    let release: () => void = () => {};
    harness.fetchHold = new Promise((resolve) => {
      release = resolve;
    });

    const first = proposeBatch(app, MIXED);
    const second = await proposeBatch(app, MIXED);
    release();
    await first;

    expect(second.status).toBe(409);
    expect(JSON.parse(second.text)).toEqual({ error: "promote-in-progress" });
    expect(harness.pushed.map(({ name }) => name)).toEqual([
      "tdd",
      "code-review",
      "pr-review",
    ]);
  });

  it("refuses an empty item list as a request-shape error", async () => {
    const { app } = world();

    const { status, text } = await proposeBatch(app, []);

    expect(status).toBe(400);
    expect(JSON.parse(text)).toMatchObject({ error: "invalid-body" });
  });

  it("refuses the whole list when one item names no known type", async () => {
    const { app, harness } = world();
    editMixed(harness);

    const { status, text } = await proposeBatch(app, [
      ...MIXED,
      { type: "agent", name: "tdd", change: "edit" },
    ]);

    expect(status).toBe(400);
    expect(JSON.parse(text)).toEqual({
      error: "invalid-body",
      message:
        "Nothing was proposed. Reload the page, then propose the changes again.",
      detail:
        'The request carries a non-empty items array, each item a type, a name and a change, and a seenRemoteTree for a deletion: { items: { type: "skill" | "prompt", name: string, change: string, seenRemoteTree?: string }[] }.',
    });
    expect(harness.pushed).toEqual([]);
  });
});

// `lint-fix` is on the default branch and the author deleted its folder.
const LINT_FIX_SEEN = treeHash("lint as released");
const deleteLintFix = (harness: InMemoryHarnessGit) => {
  const { "lint-fix": _gone, ...rest } = harness.working;
  harness.working = { ...rest, "code-review": "a new skill" };
};
const LINT_FIX_DELETION = {
  type: "skill",
  name: "lint-fix",
  change: "deletion",
  seenRemoteTree: LINT_FIX_SEEN,
};

describe("POST /api/harness/promote/batch with a deletion", () => {
  it("refuses the whole batch before any push when a deleted item moved on the default branch", async () => {
    const { app, harness } = world();
    deleteLintFix(harness);
    harness.commit(
      "moved",
      { tdd: "tdd as released", "lint-fix": "lint, changed upstream" },
      { parent: "released", author: "teammate" },
    );
    harness.tip = "moved";

    const { status, text } = await proposeBatch(app, [
      { type: "skill", name: "code-review", change: "addition" },
      LINT_FIX_DELETION,
    ]);

    expect(status).toBe(409);
    expect(JSON.parse(text)).toEqual({ error: "confirmation-stale" });
    expect(harness.pushed).toEqual([]);
  });

  it("fails a deletion that moved after the batch started alone, and the other items still run", async () => {
    const { app, harness } = world();
    deleteLintFix(harness);
    // Fetches: the batch's check, then code-review's two, then lint-fix's.
    harness.arrivals.push(
      () => {},
      () => {},
      () => {},
      () => {
        harness.commit(
          "merged-lint",
          { tdd: "tdd as released", "lint-fix": "lint, merged by a teammate" },
          { parent: "released", author: "teammate" },
        );
        harness.tip = "merged-lint";
      },
    );

    const { status, report } = await proposeBatch(app, [
      { type: "skill", name: "code-review", change: "addition" },
      LINT_FIX_DELETION,
    ]);

    expect(status).toBe(202);
    expect(harness.pushed.map(({ name }) => name)).toEqual(["code-review"]);
    expect(report).toMatchObject({
      proposed: [{ name: "code-review" }],
      failed: [
        {
          error: "confirmation-stale",
          items: [{ type: "skill", name: "lint-fix" }],
        },
      ],
    });
  });

  it("refuses nothing when another item's change lands before the batch starts", async () => {
    const { app, harness } = world();
    deleteLintFix(harness);
    harness.arrivals.push(() => {
      harness.commit(
        "merged-tdd",
        { tdd: "tdd, merged by a teammate", "lint-fix": "lint as released" },
        { parent: "released", author: "teammate" },
      );
      harness.tip = "merged-tdd";
    });

    const { status, report } = await proposeBatch(app, [
      { type: "skill", name: "code-review", change: "addition" },
      LINT_FIX_DELETION,
    ]);

    expect(status).toBe(202);
    expect(report).toMatchObject({ failed: [] });
    expect(harness.pushed.map(({ name, kind }) => [name, kind])).toEqual([
      ["code-review", "addition"],
      ["lint-fix", "deletion"],
    ]);
  });

  it("gives a deletion's pull request the title and body a single deletion gives it", async () => {
    const batch = world();
    deleteLintFix(batch.harness);
    await proposeBatch(batch.app, [LINT_FIX_DELETION]);

    const single = world();
    deleteLintFix(single.harness);
    const response = await single.app.request("/api/harness/promote/deletion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(LINT_FIX_DELETION),
    });

    expect(response.status).toBe(200);
    expect(batch.review.created).toHaveLength(1);
    expect(batch.review.created[0]?.title).toBe("Delete skill: lint-fix");
    expect(batch.review.created[0]).toEqual(single.review.created[0]);
  });
});

describe("a batch of ten", () => {
  it("proposes ten items in the in-memory git world", async () => {
    const { app, harness } = world();
    const names = Array.from({ length: 10 }, (_, index) => `skill-${index}`);
    harness.working = {
      ...harness.working,
      ...Object.fromEntries(names.map((name) => [name, `# ${name}`])),
    };

    const { outcomes, report } = await proposeBatch(
      app,
      names.map((name) => ({ type: "skill", name, change: "addition" })),
    );

    expect(outcomes).toHaveLength(10);
    expect(report).toMatchObject({ failed: [] });
    expect(harness.pushed).toHaveLength(10);
  });
});

const restartReport = async (app: App, body: unknown) => {
  const response = await app.request(
    "/api/harness/promote/batch/restart-report",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  return { status: response.status, body: await response.json() };
};

const TDD_REQUEST = openRequest({ number: 45 });

describe("the open pull requests a run started with", () => {
  it("come with the start answer and with every progress read", async () => {
    const review = stubReview({
      outcome: "read",
      complete: true,
      limit: 100,
      requests: [TDD_REQUEST],
    });
    const { app, harness } = world({ review });
    editMixed(harness);
    const before = {
      outcome: "read",
      known: [
        { type: "skill", name: "tdd", numbers: [45] },
        { type: "skill", name: "code-review", numbers: [] },
        { type: "prompt", name: "pr-review", numbers: [] },
      ],
    };

    const started = await startBatch(app, MIXED);

    const answer = JSON.parse(started.text);
    expect(answer.progress.before).toEqual(before);
    const read = JSON.parse((await readRun(app, answer.runId)).text);
    expect(read.before).toEqual(before);
  });
});

describe("POST /api/harness/promote/batch/restart-report", () => {
  it("counts only a pull request the run opened as proposed", async () => {
    const review = stubReview({
      outcome: "read",
      complete: true,
      limit: 100,
      requests: [
        TDD_REQUEST,
        openRequest({
          number: 101,
          url: "https://github.com/acme/harness/pull/101",
          headBranch: "maestro/code-review",
          title: "Add skill: code-review",
        }),
      ],
    });
    const { app, harness } = world({ review });
    editMixed(harness);

    const answer = await restartReport(app, {
      items: [
        { type: "skill", name: "tdd" },
        { type: "skill", name: "code-review" },
      ],
      before: {
        outcome: "read",
        known: [
          { type: "skill", name: "tdd", numbers: [45] },
          { type: "skill", name: "code-review", numbers: [] },
        ],
      },
    });

    expect(answer).toEqual({
      status: 200,
      body: {
        outcome: "read",
        proposed: [
          {
            type: "skill",
            name: "code-review",
            pullRequest: {
              number: 101,
              url: "https://github.com/acme/harness/pull/101",
            },
          },
        ],
        missing: [],
        notProposed: [{ type: "skill", name: "tdd" }],
      },
    });
  });

  it("answers that GitHub was not read when it could not be", async () => {
    const { app, harness } = world({
      review: stubReview({ outcome: "unavailable", reason: "no-gh" }),
    });
    editMixed(harness);

    const answer = await restartReport(app, {
      items: [{ type: "skill", name: "tdd" }],
      before: {
        outcome: "read",
        known: [{ type: "skill", name: "tdd", numbers: [] }],
      },
    });

    expect(answer).toEqual({
      status: 200,
      body: { outcome: "github-unread" },
    });
  });
});

describe("a run whose item throws", () => {
  it("stays readable and reads as failed, and no longer runs", async () => {
    const crashing: StubReview = {
      ...stubReview(),
      createRequest: async () => {
        throw new Error("gh crashed");
      },
    };
    const { app, harness } = world({ review: crashing });
    editMixed(harness);

    const started = await startBatch(app, MIXED);
    const { runId } = JSON.parse(started.text) as { runId: string };
    let read = await readRun(app, runId);
    for (let tries = 0; tries < 100 && read.status === 200; tries += 1) {
      if (JSON.parse(read.text).end !== null) break;
      await settle();
      read = await readRun(app, runId);
    }

    expect(read.status).toBe(200);
    expect(JSON.parse(read.text)).toMatchObject({
      running: null,
      end: { outcome: "failed" },
    });
    expect((await readRunning(app)).body).toEqual({ running: null });
  });
});

describe("GET /api/harness/promote/batch", () => {
  it("names the running run with its progress until it ends, then none", async () => {
    const { app, harness } = world();
    editMixed(harness);
    let release: () => void = () => {};
    harness.fetchHold = new Promise((resolve) => {
      release = resolve;
    });
    expect(await readRunning(app)).toEqual({
      status: 200,
      body: { running: null },
    });

    const started = await startBatch(app, MIXED);
    const { runId } = JSON.parse(started.text) as { runId: string };

    expect(await readRunning(app)).toEqual({
      status: 200,
      body: {
        running: {
          runId,
          progress: expect.objectContaining({
            items: MIXED,
            outcomes: [],
            running: { type: "skill", name: "tdd" },
            end: null,
          }),
        },
      },
    });
    release();
    harness.fetchHold = null;
    let progress = JSON.parse((await readRun(app, runId)).text) as Progress;
    while (progress.end === null) {
      await settle();
      progress = JSON.parse((await readRun(app, runId)).text);
    }
    expect(await readRunning(app)).toEqual({
      status: 200,
      body: { running: null },
    });
  });
});

describe("a finished run", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("stays readable for a while after it ends, then drops", async () => {
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-12-02T12:00:00Z"),
    });
    const { app, harness } = world();
    editMixed(harness);
    const { runId } = await proposeBatch(app, MIXED);

    vi.setSystemTime(new Date("2026-12-02T12:09:00Z"));
    expect((await readRun(app, runId as string)).status).toBe(200);

    vi.setSystemTime(new Date("2026-12-02T12:10:01Z"));
    expect((await readRun(app, runId as string)).status).toBe(404);
  });
});
