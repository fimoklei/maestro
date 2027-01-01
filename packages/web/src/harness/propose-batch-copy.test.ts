import type { ProposeBatchError } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  CREATE_PULL_REQUEST_ON_GITHUB,
  deletionsKept,
  deletionsSentence,
  gitHubUnreadAfterRestartNotice,
  NO_REPORT,
  NOT_IN_NEXT_RELEASE,
  NOT_PROPOSED,
  noGhNotice,
  notInNextReleaseNotice,
  PROPOSE_CHANGES,
  PROPOSED,
  PROPOSED_NOTE,
  PULL_REQUEST_MISSING,
  PULL_REQUEST_MISSING_REASON,
  progressReadFailedNotice,
  proposeBatchHeading,
  proposeBatchNotice,
  proposeBatchTitle,
  proposeReportDescription,
  restartedMissingReason,
  restartedReason,
} from "./propose-batch-copy";
import { codes, refusalExamples } from "./server-codes-fixture";

const BATCH_ERRORS = codes<ProposeBatchError>({
  "not-configured": true,
  "no-usable-origin": true,
  "no-answer": true,
  "confirmation-stale": true,
  "git-identity-missing": true,
  "promote-in-progress": true,
});

const skill = { type: "skill" as const };
const prompt = { type: "prompt" as const };

const CATALOGUE: readonly CopyExample[] = [
  ["Propose changes", PROPOSE_CHANGES],
  ["Title · one change", proposeBatchTitle(1)],
  ["Title · several changes", proposeBatchTitle(9)],
  ["Report heading · one proposed", proposeBatchHeading(1, 1, 1)],
  ["Report heading · none proposed or pushed", proposeBatchHeading(0, 0, 9)],
  ["Report heading · some proposed", proposeBatchHeading(7, 9, 9)],
  ["Report heading · pushed, none proposed", proposeBatchHeading(0, 9, 9)],
  ["Row outcome · not proposed", NOT_PROPOSED],
  ["Row outcome · proposed", PROPOSED],
  ["Proposed note", PROPOSED_NOTE],
  [
    "Report description · a pull request opened",
    proposeReportDescription("Proposed 3 of 4 changes", true),
  ],
  [
    "Report description · one change proposed",
    proposeReportDescription("Proposed 1 of 1 change", true),
  ],
  [
    "Report description · none proposed",
    proposeReportDescription("Proposed 0 of 9 changes", false),
  ],
  [
    "Report description · no pull request opened",
    proposeReportDescription("Pushed 9 of 9 changes", false),
  ],
  ["Row outcome · pull request missing", PULL_REQUEST_MISSING],
  ["Pull request missing reason", PULL_REQUEST_MISSING_REASON],
  ["Create pull request on GitHub", CREATE_PULL_REQUEST_ON_GITHUB],
  [
    "Pull request missing after a restart · one change",
    restartedMissingReason(1),
  ],
  [
    "Pull request missing after a restart · several changes",
    restartedMissingReason(9),
  ],
  ["Restarted · one change", restartedReason(1)],
  ["Restarted · several changes", restartedReason(9)],
  ["No gh · one row", noGhNotice(1)],
  ["No gh · several rows", noGhNotice(9)],
  ["Not in the next release", NOT_IN_NEXT_RELEASE],
  [
    "Not in the next release · one deletion",
    notInNextReleaseNotice(["old-deploy"]),
  ],
  [
    "Not in the next release · several deletions",
    notInNextReleaseNotice(["old-deploy", "legacy-review"]),
  ],
  ...(
    [
      ["one skill", [skill]],
      ["several skills", [skill, skill]],
      ["one prompt", [prompt]],
      ["several prompts", [prompt, prompt]],
      ["skills and prompts", [skill, prompt]],
    ] as const
  ).map(
    ([kind, deleted]): CopyExample => [
      `Deletions · ${kind}`,
      deletionsSentence([...deleted], "fimoklei/harness"),
    ],
  ),
  ...(
    [
      ["one skill", 1, 0],
      ["several skills", 2, 0],
      ["one prompt", 0, 1],
      ["several prompts", 0, 2],
      ["one skill and one prompt", 1, 1],
      ["several skills and prompts", 2, 3],
    ] as const
  ).map(
    ([kind, skills, prompts]): CopyExample => [
      `Deletions kept · ${kind}`,
      deletionsKept(skills, prompts),
    ],
  ),
  ["Progress not read", progressReadFailedNotice],
  ["GitHub not read after a restart", gitHubUnreadAfterRestartNotice],
  ...refusalExamples(
    "Propose changes refused",
    proposeBatchNotice,
    BATCH_ERRORS,
  ),
];

describe("Propose changes copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("keeps no line for a batch without deletions", () => {
    expect(deletionsKept(0, 0)).toEqual([]);
  });

  it("states a run that ended without a report as its fallback", () => {
    expect(proposeBatchNotice(new Error("offline"))).toEqual(NO_REPORT);
  });
});
