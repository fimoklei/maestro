import type { PrimitiveRef, WaitingChange } from "@maestro/core";
import { harnessRow } from "../harness/harness-route";
import { PROPOSE_CHANGE } from "../ui/control-labels";
import type { Fact } from "../ui/detail-pane";
import { link, type Phrase, phrase } from "../ui/phrase";
import { pendingReleaseLine, stageFacts } from "./pending-release-copy";

type UnmergedStage = Exclude<WaitingChange["stage"], "pending-release">;

const proposedDeletionLine = (
  ref: PrimitiveRef,
  stage: UnmergedStage,
): Phrase => {
  const harness = link("Harness screen", harnessRow(ref, stage));
  return stage === "pending-proposal"
    ? phrase`To also delete it from the Harness, select ${PROPOSE_CHANGE} on the ${harness}.`
    : phrase`The deletion is waiting for review. See its pull request on the ${harness}.`;
};

export const deletionWaits = (
  waiting: WaitingChange | null | undefined,
): boolean => waiting?.change === "deletion";

export type WaitingChangeCopy = { facts: Fact[]; line: Phrase };

export const waitingChangeCopy = (
  ref: PrimitiveRef,
  waiting: WaitingChange | null,
): WaitingChangeCopy | null =>
  waiting === null
    ? null
    : {
        facts: stageFacts(waiting.stage, waiting.change),
        line:
          waiting.stage === "pending-release"
            ? pendingReleaseLine(ref, waiting)
            : proposedDeletionLine(ref, waiting.stage),
      };
