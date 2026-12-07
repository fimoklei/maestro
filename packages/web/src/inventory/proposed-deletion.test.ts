import { describe, expect, it } from "vitest";
import { RELEASED, row, withStages } from "../harness/harness-flow-fixture";
import { proposedDeletions } from "./proposed-deletion";

describe("proposed deletions", () => {
  it("reads a deletion under both stages as Pending review", () => {
    const state = withStages(RELEASED, {
      proposal: [
        row("pending-proposal", "tdd", "not-yet-proposed", {
          change: "deletion",
        }),
      ],
      review: [
        row("pending-review", "tdd", "waiting-for-review", {
          change: "deletion",
        }),
      ],
    });

    expect(proposedDeletions(state, "skill")).toEqual(
      new Map([["tdd", "pending-review"]]),
    );
  });

  it.each([
    "draft",
    "waiting-for-review",
    "changes-requested",
    "approved-awaiting-merge",
    "multiple-pull-requests",
    "proposed-by-other",
  ] as const)(
    "reads a deletion whose pull request is open as %s under Pending review",
    (status) => {
      const state = withStages(RELEASED, {
        review: [row("pending-review", "tdd", status, { change: "deletion" })],
      });

      expect(proposedDeletions(state, "skill")).toEqual(
        new Map([["tdd", "pending-review"]]),
      );
    },
  );

  it.each([
    "proposal-closed",
    "proposal-merged",
    "pull-request-missing",
  ] as const)(
    "leaves out a deletion under Pending review whose pull request is not open: %s",
    (status) => {
      const state = withStages(RELEASED, {
        review: [row("pending-review", "tdd", status, { change: "deletion" })],
      });

      expect(proposedDeletions(state, "skill")).toEqual(new Map());
    },
  );

  it("leaves out another type's deletion and an item's other change", () => {
    const state = withStages(RELEASED, {
      proposal: [
        row("pending-proposal", "tdd", "not-yet-proposed", {
          type: "prompt",
          change: "deletion",
        }),
        row("pending-proposal", "grill", "not-yet-proposed"),
      ],
    });

    expect(proposedDeletions(state, "skill")).toEqual(new Map());
  });
});
