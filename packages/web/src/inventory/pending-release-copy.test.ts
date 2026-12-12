import type { PendingRelease, PrimitiveRef } from "@maestro/core";
import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { pendingReleaseLine, stageFacts } from "./pending-release-copy";

const waiting = (
  change: NonNullable<PendingRelease>["change"],
  renamedTo: string | null = null,
) => ({ change, renamedTo, defaultBranch: "main" });

const REFS = [
  { type: "prompt", name: "pr-review" },
  { type: "skill", name: "tdd" },
] as const satisfies readonly PrimitiveRef[];

const CATALOGUE: readonly CopyExample[] = [
  ...REFS.flatMap((ref) =>
    (["edit", "deletion"] as const).map(
      (change): CopyExample => [
        `Pending release line · ${ref.type} · ${change}`,
        pendingReleaseLine(ref, waiting(change)),
      ],
    ),
  ),
  [
    "Pending release line · prompt · rename",
    pendingReleaseLine(REFS[0], waiting("rename", "pr-check")),
  ],
  [
    "Pending release line · skill · rename",
    pendingReleaseLine(REFS[1], waiting("rename", "test-first")),
  ],
  [
    "Stage facts · Pending release · edit",
    stageFacts("pending-release", "edit").map(
      ({ label, value }) => `${label}: ${value}`,
    ),
  ],
];

describe("the pending release sentence", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
