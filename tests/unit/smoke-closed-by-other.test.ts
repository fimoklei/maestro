import { GhCliAdapter, type HarnessStageRow } from "@maestro/core";
import { describe, expect, it } from "vitest";
import {
  CLOSED_BY_OTHER_SCENARIO,
  closedByOtherMismatch,
  closedRequests,
} from "../../scripts/smoke-closed-by-other.mjs";
import { SCENARIO_NAMES } from "../../scripts/smoke-scenarios.mjs";

const HEAD = "a7cbf2efbd0eb978503342906593ef81ca724894";

describe("closedRequests", () => {
  it("reads through the gh adapter as another contributor's closed request", async () => {
    const adapter = new GhCliAdapter({
      run: async () => ({
        stdout: JSON.stringify({
          data: {
            repository: {
              b0: {
                pageInfo: { hasNextPage: false },
                nodes: closedRequests({
                  ownerRepo: "fimoklei/maestro-fixture-harness",
                  headOid: HEAD,
                }),
              },
            },
          },
        }),
        stderr: "",
      }),
    });

    const read = await adapter.readReviews(
      { host: "github.com", ownerRepo: "fimoklei/maestro-fixture-harness" },
      ["maestro/commit-message"],
    );

    expect(read).toMatchObject({
      outcome: "read",
      requests: [
        {
          number: 45,
          state: "closed",
          author: "mira",
          headBranch: "maestro/commit-message",
          headOwner: "fimoklei",
          headRepo: "maestro-fixture-harness",
          baseBranch: "main",
        },
      ],
    });
  });
});

describe("closedByOtherMismatch", () => {
  const review = (rows: Partial<HarnessStageRow>[]) => ({
    stages: { review: { outcome: "read" as const, rows } },
  });
  const closed: Partial<HarnessStageRow> = {
    type: "skill",
    name: "commit-message",
    status: "proposal-closed",
    change: "deletion",
    onDisk: false,
    requests: [
      {
        number: 45,
        url: "https://github.com/o/r/pull/45",
        headBranch: "maestro/commit-message",
        baseBranch: "main",
        author: "mira",
        byOther: true,
      },
    ],
  };

  it("is a scenario smoke:ready seeds", () => {
    expect(SCENARIO_NAMES).toContain(CLOSED_BY_OTHER_SCENARIO);
  });

  it("passes on another contributor's closed deletion under Pending review", () => {
    expect(closedByOtherMismatch(review([closed]))).toBeNull();
  });

  it("names a request the viewer reads as their own", () => {
    expect(
      closedByOtherMismatch(
        review([
          {
            ...closed,
            requests: closed.requests?.map((request) => ({
              ...request,
              byOther: false,
            })),
          },
        ]),
      ),
    ).toBe(
      'scenario "harness-closed-by-other": commit-message expected another contributor\'s closed deletion under Pending review, got "proposal-closed" "deletion" by the viewer',
    );
  });

  it("names a missing row", () => {
    expect(closedByOtherMismatch(review([]))).toBe(
      'scenario "harness-closed-by-other": commit-message expected another contributor\'s closed deletion under Pending review, got none',
    );
  });
});
