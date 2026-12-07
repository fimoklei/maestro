import type { PrimitiveRef } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { plainText } from "../ui/phrase";
import type { ProposedDeletionStage } from "./proposed-deletion";
import { waitingChange } from "./proposed-deletion-copy";

const proposed = (ref: PrimitiveRef, stage: ProposedDeletionStage) => {
  const waiting = waitingChange({ ...ref, pendingRelease: null }, stage);
  return waiting === null
    ? null
    : { facts: waiting.facts, line: plainText(waiting.line) };
};

describe("a proposed deletion on an Inventory pane", () => {
  it.each([
    ["prompt", "standup"],
    ["skill", "tdd"],
  ] as const)(
    "states a %s's deletion under Pending proposal with its next step",
    (type, name) => {
      expect(proposed({ type, name }, "pending-proposal")).toEqual({
        facts: [
          { label: "Stage", value: "Pending proposal" },
          { label: "Change", value: "Deletion" },
        ],
        line: "To also delete it from the Harness, select Propose change on the Harness screen.",
      });
    },
  );

  it.each([
    ["prompt", "standup"],
    ["skill", "tdd"],
  ] as const)(
    "states a %s's deletion under Pending review with its next step",
    (type, name) => {
      expect(proposed({ type, name }, "pending-review")).toEqual({
        facts: [
          { label: "Stage", value: "Pending review" },
          { label: "Change", value: "Deletion" },
        ],
        line: "The deletion is waiting for review. See its pull request on the Harness screen.",
      });
    },
  );

  it("states the merged change while one waits for a release", () => {
    const waiting = waitingChange(
      {
        type: "skill",
        name: "tdd",
        pendingRelease: {
          change: "deletion",
          renamedTo: null,
          defaultBranch: "main",
        },
      },
      "pending-review",
    );

    expect(waiting?.facts).toEqual([
      { label: "Stage", value: "Pending release" },
      { label: "Change", value: "Deletion" },
    ]);
  });
});
