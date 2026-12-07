import type { PrimitiveRef, WaitingChange } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { plainText } from "../ui/phrase";
import { waitingChangeCopy } from "./waiting-change-copy";

const copyOf = (ref: PrimitiveRef, waiting: WaitingChange) => {
  const copy = waitingChangeCopy(ref, waiting);
  return copy === null
    ? null
    : { facts: copy.facts, line: plainText(copy.line) };
};

const deletion = (
  ref: PrimitiveRef,
  stage: "pending-proposal" | "pending-review",
): WaitingChange => ({ ...ref, stage, change: "deletion", renamedTo: null });

describe("the change waiting on an Inventory pane's item", () => {
  it.each([
    ["prompt", "standup"],
    ["skill", "tdd"],
  ] as const)(
    "states a %s's deletion under Pending proposal with its next step",
    (type, name) => {
      expect(
        copyOf({ type, name }, deletion({ type, name }, "pending-proposal")),
      ).toEqual({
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
      expect(
        copyOf({ type, name }, deletion({ type, name }, "pending-review")),
      ).toEqual({
        facts: [
          { label: "Stage", value: "Pending review" },
          { label: "Change", value: "Deletion" },
        ],
        line: "The deletion is waiting for review. See its pull request on the Harness screen.",
      });
    },
  );

  it("states a merged change under Pending release", () => {
    expect(
      copyOf(
        { type: "skill", name: "tdd" },
        {
          type: "skill",
          name: "tdd",
          stage: "pending-release",
          change: "edit",
          renamedTo: null,
        },
      ),
    ).toEqual({
      facts: [
        { label: "Stage", value: "Pending release" },
        { label: "Change", value: "Edit" },
      ],
      line: "Select Create a release on the Harness screen to publish the change.",
    });
  });

  it("states nothing while no change waits", () => {
    expect(waitingChangeCopy({ type: "skill", name: "tdd" }, null)).toBeNull();
  });
});
