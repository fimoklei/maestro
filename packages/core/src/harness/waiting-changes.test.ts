import { describe, expect, it } from "vitest";
import type { HarnessStageRow, HarnessStages } from "./harness-stages";
import { stageRow } from "./stage-row-fixture";
import { waitingChanges } from "./waiting-changes";

const stages = (
  rows: Partial<Record<keyof HarnessStages, HarnessStageRow[]>>,
): HarnessStages => ({
  proposal: { outcome: "read", rows: rows.proposal ?? [], bound: null },
  review: { outcome: "read", rows: rows.review ?? [], bound: null },
  release: { outcome: "read", rows: rows.release ?? [], bound: null },
});

const deletion = (
  stage: HarnessStageRow["stage"],
  status: HarnessStageRow["status"],
  name = "tdd",
) => stageRow(stage, name, status, { change: "deletion" });

describe("the change waiting on each skill and prompt", () => {
  it("reads a deletion under Pending proposal", () => {
    expect(
      waitingChanges(
        stages({
          proposal: [deletion("pending-proposal", "not-yet-proposed")],
        }),
      ),
    ).toEqual([
      {
        type: "skill",
        name: "tdd",
        stage: "pending-proposal",
        change: "deletion",
        renamedTo: null,
      },
    ]);
  });

  it.each([
    "draft",
    "waiting-for-review",
    "changes-requested",
    "approved-awaiting-merge",
    "multiple-pull-requests",
    "proposed-by-other",
  ] as const)(
    "reads a deletion under Pending review whose pull request is open: %s",
    (status) => {
      expect(
        waitingChanges(
          stages({
            proposal: [deletion("pending-proposal", "not-yet-proposed")],
            review: [deletion("pending-review", status)],
          }),
        ),
      ).toEqual([
        {
          type: "skill",
          name: "tdd",
          stage: "pending-review",
          change: "deletion",
          renamedTo: null,
        },
      ]);
    },
  );

  it.each([
    "proposal-closed",
    "proposal-merged",
    "pull-request-missing",
  ] as const)(
    "leaves out a deletion under Pending review whose pull request is not open: %s",
    (status) => {
      expect(
        waitingChanges(
          stages({ review: [deletion("pending-review", status)] }),
        ),
      ).toEqual([]);
    },
  );

  it("reads a merged change under Pending release before any other stage", () => {
    expect(
      waitingChanges(
        stages({
          proposal: [deletion("pending-proposal", "not-yet-proposed")],
          review: [deletion("pending-review", "waiting-for-review")],
          release: [stageRow("pending-release", "tdd", "not-yet-released")],
        }),
      ),
    ).toEqual([
      {
        type: "skill",
        name: "tdd",
        stage: "pending-release",
        change: "edit",
        renamedTo: null,
      },
    ]);
  });

  it("keys a rename under Pending release by its released name", () => {
    expect(
      waitingChanges(
        stages({
          release: [
            stageRow("pending-release", "pr-check", "not-yet-released", {
              type: "prompt",
              change: "rename",
              previousName: "pr-review",
            }),
          ],
        }),
      ),
    ).toEqual([
      {
        type: "prompt",
        name: "pr-review",
        stage: "pending-release",
        change: "rename",
        renamedTo: "pr-check",
      },
    ]);
  });

  it("leaves out an addition, the categories list, and a change other than a deletion before the merge", () => {
    expect(
      waitingChanges(
        stages({
          proposal: [stageRow("pending-proposal", "grill", "not-yet-proposed")],
          release: [
            stageRow("pending-release", "new-skill", "not-yet-released", {
              change: "addition",
            }),
            stageRow("pending-release", "categories", "not-yet-released", {
              type: "categories",
            }),
          ],
        }),
      ),
    ).toEqual([]);
  });

  it("reads nothing from a stage it could not read", () => {
    expect(
      waitingChanges({
        proposal: { outcome: "unknown" },
        review: { outcome: "unavailable" },
        release: { outcome: "unknown" },
      }),
    ).toEqual([]);
  });
});
