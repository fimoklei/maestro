import type { InventoryPrimitive, PrimitiveRef } from "@maestro/core";
import { harnessRow } from "../harness/harness-route";
import { PROPOSE_CHANGE } from "../ui/control-labels";
import type { Fact } from "../ui/detail-pane";
import { link, type Phrase, phrase } from "../ui/phrase";
import {
  pendingReleaseFacts,
  pendingReleaseLine,
  stageFacts,
} from "./pending-release-copy";
import type { ProposedDeletionStage } from "./proposed-deletion";

const proposedDeletionLine = (
  ref: PrimitiveRef,
  stage: ProposedDeletionStage,
): Phrase => {
  const harness = link("Harness screen", harnessRow(ref, stage));
  return stage === "pending-proposal"
    ? phrase`To also delete it from the Harness, select ${PROPOSE_CHANGE} on the ${harness}.`
    : phrase`The deletion is waiting for review. See its pull request on the ${harness}.`;
};

export type WaitingChange = { facts: Fact[]; line: Phrase };

export const waitingChange = (
  item: Pick<InventoryPrimitive, "type" | "name" | "pendingRelease">,
  proposedDeletion: ProposedDeletionStage | null,
): WaitingChange | null => {
  const { pendingRelease } = item;
  if (pendingRelease !== null) {
    return {
      facts: pendingReleaseFacts(pendingRelease),
      line: pendingReleaseLine(item, pendingRelease),
    };
  }
  return proposedDeletion === null
    ? null
    : {
        facts: stageFacts(proposedDeletion, "deletion"),
        line: proposedDeletionLine(item, proposedDeletion),
      };
};
