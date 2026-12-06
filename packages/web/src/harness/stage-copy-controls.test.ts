import type {
  HarnessChange,
  HarnessStage,
  HarnessStageRow,
  StageStatus,
} from "@maestro/core";
import { describe, expect, it } from "vitest";
import { CREATE_RELEASE, rereadLabel } from "../ui/control-labels";
import { plainText } from "../ui/phrase";
import { type RowActionHandlers, rowItems } from "./row-actions";
import {
  detailSentence,
  paneDetailSentence,
  type StageContext,
} from "./stage-copy";
import { pullRequest, stageRow } from "./stage-row-fixture";

const STAGE_OF = {
  "not-yet-proposed": "pending-proposal",
  "new-local-work": "pending-proposal",
  draft: "pending-review",
  "waiting-for-review": "pending-review",
  "changes-requested": "pending-review",
  "approved-awaiting-merge": "pending-review",
  "pull-request-missing": "pending-review",
  "proposal-merged": "pending-review",
  "proposal-closed": "pending-review",
  "multiple-pull-requests": "pending-review",
  "proposed-by-other": "pending-review",
  "not-yet-released": "pending-release",
} satisfies Record<StageStatus, HarnessStage>;

const REQUEST_COUNTS: Partial<Record<StageStatus, number[]>> = {
  "not-yet-proposed": [0],
  "new-local-work": [0, 1],
  "pull-request-missing": [0],
  "multiple-pull-requests": [2],
  "not-yet-released": [0],
};

const BAND_CONTROLS = [rereadLabel("Harness"), CREATE_RELEASE];

const CONTEXT: StageContext = {
  releasedVersion: "v1.4.0",
  origin: "github.com/acme/harness",
};

const noop = () => {};
const HANDLERS: RowActionHandlers = {
  promote: noop,
  create: noop,
  reopen: noop,
  withdraw: noop,
  deleteLocal: noop,
  discard: noop,
  restore: noop,
  edit: noop,
  withdrawFromRelease: noop,
  openCategories: noop,
};

function* rowStates(): Generator<HarnessStageRow> {
  const statuses = Object.keys(STAGE_OF) as StageStatus[];
  const types: HarnessStageRow["type"][] = ["skill", "prompt", "categories"];
  const changes: HarnessChange[] = ["addition", "edit", "deletion", "rename"];
  for (const status of statuses)
    for (const type of types)
      for (const change of changes)
        for (const byOther of [false, true])
          for (const ownsBranch of byOther ? [false] : [false, true])
            for (const onDisk of [false, true])
              for (const waitingOn of [null, "mira"])
                for (const remoteTree of [null, "remote-tdd"])
                  for (const count of REQUEST_COUNTS[status] ?? [1]) {
                    const stage = STAGE_OF[status];
                    if (type === "categories" && stage === "pending-proposal")
                      continue;
                    if (status === "proposed-by-other" && !byOther) continue;
                    yield stageRow(stage, "tdd", status, {
                      type,
                      name: type === "categories" ? "Categories" : "tdd",
                      change,
                      onDisk,
                      ownsBranch,
                      waitingOn,
                      remoteTree,
                      restorable: !onDisk,
                      requests: Array.from({ length: count }, (_, index) => ({
                        ...pullRequest(45 + index),
                        author: byOther ? "mira" : "fimoklei",
                        byOther,
                      })),
                    });
                  }
}

const selectedControls = (text: string) =>
  [
    ...text.matchAll(
      /[Ss]elect (.+?)(?= to | under | in |, |\.(?:\s|$)| then | or |$)/g,
    ),
  ].map((match) => ({
    label: match[1] ?? "",
    elsewhere:
      text.slice(match.index + match[0].length).startsWith(" under ") ||
      text.slice(0, match.index).endsWith("Categories in Settings and "),
  }));

describe("the controls a Harness detail sentence names", () => {
  it("names only a control the row offers, a band control, or a control in another place", () => {
    const strays: string[] = [];
    for (const row of rowStates()) {
      const offered = rowItems(
        row,
        HANDLERS,
        true,
        true,
        { enabled: true, commit: "head" },
        null,
      ).map((item) => item.label);
      for (const sentence of [detailSentence, paneDetailSentence]) {
        const text = plainText(sentence(row, CONTEXT));
        for (const { label, elsewhere } of selectedControls(text)) {
          if (
            !elsewhere &&
            !offered.includes(label) &&
            !BAND_CONTROLS.includes(label)
          ) {
            strays.push(`${row.status} ${row.type} ${row.change}: ${text}`);
          }
        }
      }
    }

    expect([...new Set(strays)]).toEqual([]);
  });
});
