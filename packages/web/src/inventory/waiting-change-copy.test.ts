import type { PrimitiveRef, WaitingChange } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { waitingChangeCopy } from "./waiting-change-copy";

const REFS = [
  { type: "prompt", name: "standup" },
  { type: "skill", name: "tdd" },
] as const satisfies readonly PrimitiveRef[];

const shown = (ref: PrimitiveRef, waiting: WaitingChange) => {
  const copy = waitingChangeCopy(ref, waiting);
  return copy === null
    ? ""
    : [
        ...copy.facts.map(({ label, value }) => `${label}: ${value}`),
        copy.line,
      ];
};

const CATALOGUE: readonly CopyExample[] = [
  ...REFS.flatMap((ref) =>
    (["pending-proposal", "pending-review"] as const).map(
      (stage): CopyExample => [
        `Waiting change · ${ref.type} · deletion · ${stage}`,
        shown(ref, { ...ref, stage, change: "deletion", renamedTo: null }),
      ],
    ),
  ),
  [
    "Waiting change · skill · edit · pending-release",
    shown(REFS[1], {
      ...REFS[1],
      stage: "pending-release",
      change: "edit",
      renamedTo: null,
    }),
  ],
];

describe("the change waiting on an Inventory pane's item", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("states nothing while no change waits", () => {
    expect(waitingChangeCopy({ type: "skill", name: "tdd" }, null)).toBeNull();
  });
});
