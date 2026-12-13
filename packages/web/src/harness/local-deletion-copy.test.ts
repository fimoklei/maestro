import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  deletionCheckNotice,
  type LocalDeletionContext,
  localDeletionNotice,
} from "./local-deletion-copy";
import {
  DELETE_LOCAL_CODES,
  refusal,
  refusalExamples,
} from "./server-codes-fixture";

const CONTEXTS: readonly LocalDeletionContext[] = [
  { type: "skill", name: "tdd", screen: "harness" },
  { type: "skill", name: "tdd", screen: "skills" },
  { type: "prompt", name: "pr-review", screen: "harness" },
  { type: "prompt", name: "pr-review", screen: "prompts" },
];

const CATALOGUE: readonly CopyExample[] = CONTEXTS.flatMap((context) =>
  refusalExamples(
    `Delete ${context.type} on the ${context.screen} screen`,
    (error) => localDeletionNotice(error, context),
    DELETE_LOCAL_CODES,
  ),
);

describe("Delete skill and Delete prompt refusals", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it.each(CONTEXTS)(
    "states a failed check in the words of the matching refusal ($type on $screen)",
    (context) => {
      for (const outcome of ["no-answer", "already-gone"] as const) {
        expect(deletionCheckNotice(outcome, context)).toEqual(
          localDeletionNotice(refusal(outcome), context),
        );
      }
    },
  );
});
