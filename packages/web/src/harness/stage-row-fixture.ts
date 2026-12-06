import type {
  HarnessStage,
  HarnessStageRow,
  ReviewRequestLink,
  StageStatus,
} from "@maestro/core";

// One stage row with every field a story does not care about already settled.
export const stageRow = (
  stage: HarnessStage,
  skill: string,
  status: StageStatus,
  over: Partial<HarnessStageRow> = {},
): HarnessStageRow => ({
  stage,
  type: "skill",
  name: skill,
  path: `.apm/skills/${skill}`,
  branch: `maestro/${skill}`,
  status,
  change: "edit",
  requests: [],
  reviewers: [],
  comparison: stage === "pending-proposal" ? { kind: "default-branch" } : null,
  alsoIn: [],
  concurrentChange: false,
  waitingOn: null,
  localOnly: false,
  remoteTree: null,
  restorable: false,
  onDisk: false,
  ownsBranch: !(over.requests ?? []).some((request) => request.byOther),
  previousName: null,
  openRequests: [],
  openByOther: false,
  mergedRequest: null,
  ...over,
});

export const pullRequest = (
  number: number,
  skill = "tdd",
): ReviewRequestLink => ({
  number,
  url: `https://github.com/acme/harness/pull/${number}`,
  headBranch: `maestro/${skill}`,
  baseBranch: "main",
  author: "fimoklei",
  byOther: false,
});
