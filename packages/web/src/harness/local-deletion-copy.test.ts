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
  { type: "skill", screen: "harness" },
  { type: "skill", screen: "skills" },
  { type: "prompt", screen: "harness" },
  { type: "prompt", screen: "prompts" },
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
