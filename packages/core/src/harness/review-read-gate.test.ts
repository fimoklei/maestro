import { describe, expect, it, vi } from "vitest";
import type {
  HarnessReviewPort,
  HarnessReviewRead,
  ReviewWriteOutcome,
} from "./harness-review-port";
import { ReviewReadGate } from "./review-read-gate";

const ORIGIN = {
  host: "github.com",
  ownerRepo: "acme/harness",
};
const ROOT = "/harness";
const START = Date.parse("2026-08-01T07:00:00.000Z");
const VIEWER_MAX_AGE = 30_000;

const BRANCHES = ["maestro/tdd", "maestro/list.categories"];

const readOf = (number: number): HarnessReviewRead => ({
  outcome: "read",
  requests: [
    {
      number,
      url: `https://github.com/acme/harness/pull/${number}`,
      state: "open",
      draft: false,
      decision: null,
      reviewers: [],
      headOwner: "acme",
      headRepo: "harness",
      headBranch: "maestro/tdd",
      headCommit: "a7cbf2efbd0eb978503342906593ef81ca724894",
      baseBranch: "main",
      author: "fimoklei",
      title: "Edit skill: tdd",
    },
  ],
});

function build(written: ReviewWriteOutcome = { ok: true }) {
  let now = START;
  let root: string | undefined = ROOT;
  let next: HarnessReviewRead | null = null;
  let hold: Promise<void> = Promise.resolve();
  const asked = { reviews: 0, viewer: 0 };
  const review: HarnessReviewPort = {
    readReviews: async () => {
      asked.reviews += 1;
      await hold;
      return next ?? readOf(asked.reviews);
    },
    readViewer: async () => {
      asked.viewer += 1;
      return { outcome: "read", login: "fimoklei" };
    },
    createRequest: async () => ({
      ok: true,
      number: 52,
      url: "https://github.com/acme/harness/pull/52",
    }),
    reopenRequest: async () => written,
    closeRequest: async () => written,
    editRequest: async () => written,
  };
  const gate = new ReviewReadGate({
    review,
    root: async () => root,
    now: () => new Date(now),
  });
  return {
    asked,
    gate,
    reads: gate.reads(VIEWER_MAX_AGE),
    writes: gate.writes,
    advance: (ms: number) => {
      now += ms;
    },
    connect: (path: string | undefined) => {
      root = path;
    },
    answer: (read: HarnessReviewRead) => {
      next = read;
    },
    holdReads: () => {
      let release = () => {};
      hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      return release;
    },
  };
}

describe("ReviewReadGate", () => {
  it("reuses a review read until the Harness clone is fetched, however old", async () => {
    const { asked, reads, advance } = build();
    await reads.readReviews(ORIGIN, BRANCHES);

    advance(24 * 60 * 60 * 1000);

    await expect(reads.readReviews(ORIGIN, BRANCHES)).resolves.toEqual(
      readOf(1),
    );
    expect(asked.reviews).toBe(1);
  });

  it("reads again after the Harness clone is fetched", async () => {
    const { asked, gate, reads } = build();
    await reads.readReviews(ORIGIN, BRANCHES);

    gate.fetched(ROOT);

    await expect(reads.readReviews(ORIGIN, BRANCHES)).resolves.toEqual(
      readOf(2),
    );
    expect(asked.reviews).toBe(2);
  });

  it("reuses a read asked for the same branches in another order", async () => {
    const { asked, reads } = build();
    await reads.readReviews(ORIGIN, BRANCHES);

    await expect(
      reads.readReviews(ORIGIN, [...BRANCHES].reverse()),
    ).resolves.toEqual(readOf(1));
    expect(asked.reviews).toBe(1);
  });

  it("reads again when asked for branches the remembered read never covered", async () => {
    const { asked, reads } = build();
    await reads.readReviews(ORIGIN, BRANCHES);

    await expect(
      reads.readReviews(ORIGIN, [...BRANCHES, "maestro/research"]),
    ).resolves.toEqual(readOf(2));
    expect(asked.reviews).toBe(2);
  });

  it("drops every remembered read of a Harness when its clone is fetched", async () => {
    const { asked, gate, reads } = build();
    await reads.readReviews(ORIGIN, BRANCHES);
    await reads.readReviews(ORIGIN, ["maestro/research"]);

    gate.fetched(ROOT);
    await reads.readReviews(ORIGIN, BRANCHES);
    await reads.readReviews(ORIGIN, ["maestro/research"]);

    expect(asked.reviews).toBe(4);
  });

  it("keeps another Harness's review read when one clone is fetched", async () => {
    const { asked, gate, reads } = build();
    await reads.readReviews(ORIGIN, BRANCHES);

    gate.fetched("/other-harness");

    await expect(reads.readReviews(ORIGIN, BRANCHES)).resolves.toEqual(
      readOf(1),
    );
    expect(asked.reviews).toBe(1);
  });

  it("never answers a read after a fetch with a read in flight from before it", async () => {
    const { asked, gate, reads, holdReads } = build();
    const release = holdReads();
    const before = reads.readReviews(ORIGIN, BRANCHES);
    await vi.waitFor(() => expect(asked.reviews).toBe(1));

    gate.fetched(ROOT);
    const after = reads.readReviews(ORIGIN, BRANCHES);
    release();

    expect(await before).toEqual(readOf(1));
    expect(await after).toEqual(readOf(2));
    expect(asked.reviews).toBe(2);
  });

  it("answers concurrent reads with one review read", async () => {
    const { asked, reads, holdReads } = build();
    const release = holdReads();

    const all = Promise.all([
      reads.readReviews(ORIGIN, BRANCHES),
      reads.readReviews(ORIGIN, BRANCHES),
      reads.readReviews(ORIGIN, BRANCHES),
    ]);
    release();

    expect(await all).toEqual([readOf(1), readOf(1), readOf(1)]);
    expect(asked.reviews).toBe(1);
  });

  it("remembers each Harness root on its own", async () => {
    const { asked, reads, connect } = build();
    await reads.readReviews(ORIGIN, BRANCHES);

    connect("/other-harness");
    await reads.readReviews(ORIGIN, BRANCHES);

    expect(asked.reviews).toBe(2);
  });

  it("reuses nothing while no Harness root resolves", async () => {
    const { asked, reads, connect } = build();
    connect(undefined);
    await reads.readReviews(ORIGIN, BRANCHES);

    await reads.readReviews(ORIGIN, BRANCHES);

    expect(asked.reviews).toBe(2);
  });

  it("reuses the sign-in read within the window", async () => {
    const { asked, reads, advance } = build();
    await reads.readViewer(ORIGIN);

    advance(VIEWER_MAX_AGE - 1);
    await reads.readViewer(ORIGIN);

    expect(asked.viewer).toBe(1);
  });

  it("reads the sign-in again once the remembered answer is older than the window", async () => {
    const { asked, reads, advance } = build();
    await reads.readViewer(ORIGIN);

    advance(VIEWER_MAX_AGE);
    await reads.readViewer(ORIGIN);

    expect(asked.viewer).toBe(2);
  });

  it.each([
    { outcome: "unavailable", reason: "no-gh" },
    { outcome: "failed" },
  ] as const)("never reuses an $outcome review read", async (unread) => {
    const { asked, reads, answer } = build();
    answer(unread);
    await reads.readReviews(ORIGIN, BRANCHES);

    await reads.readReviews(ORIGIN, BRANCHES);

    expect(asked.reviews).toBe(2);
  });

  it.each([
    {
      action: "create",
      answer: {
        ok: true,
        number: 52,
        url: "https://github.com/acme/harness/pull/52",
      },
      write: (port: HarnessReviewPort) =>
        port.createRequest(ORIGIN, {
          head: "maestro/tdd",
          base: "main",
          title: "Add skill: tdd",
          body: "",
        }),
    },
    {
      action: "reopen",
      answer: { ok: true },
      write: (port: HarnessReviewPort) => port.reopenRequest(ORIGIN, 45),
    },
    {
      action: "withdraw",
      answer: { ok: true },
      write: (port: HarnessReviewPort) => port.closeRequest(ORIGIN, 45),
    },
  ])(
    "drops the remembered answer after a $action",
    async ({ answer, write }) => {
      const { asked, reads, writes } = build();
      await reads.readReviews(ORIGIN, BRANCHES);

      await expect(write(writes)).resolves.toEqual(answer);

      await expect(reads.readReviews(ORIGIN, BRANCHES)).resolves.toEqual(
        readOf(2),
      );
      expect(asked.reviews).toBe(2);
    },
  );

  it("drops the remembered answer after a write GitHub refused, which may still have landed", async () => {
    const { asked, reads, writes } = build({ ok: false, error: "failed" });
    await reads.readReviews(ORIGIN, BRANCHES);

    await writes.closeRequest(ORIGIN, 45);

    await expect(reads.readReviews(ORIGIN, BRANCHES)).resolves.toEqual(
      readOf(2),
    );
    expect(asked.reviews).toBe(2);
  });

  it("gives a Proposal action's recheck a fresh read, never the remembered one", async () => {
    const { asked, reads, writes } = build();
    await reads.readReviews(ORIGIN, BRANCHES);

    await expect(writes.readReviews(ORIGIN, BRANCHES)).resolves.toEqual(
      readOf(2),
    );
    expect(asked.reviews).toBe(2);
  });
});
