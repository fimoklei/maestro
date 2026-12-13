import type { HarnessStageRow } from "@maestro/core";
import { describe, expect, it } from "vitest";
import {
  OWN_PROPOSAL_SCENARIO,
  ownProposalMismatch,
} from "../../scripts/smoke-own-proposal.mjs";
import { SCENARIO_NAMES } from "../../scripts/smoke-scenarios.mjs";

describe("ownProposalMismatch", () => {
  const review = (rows: Partial<HarnessStageRow>[]) => ({
    stages: { review: { outcome: "read" as const, rows } },
  });
  const missing: Partial<HarnessStageRow> = {
    type: "skill",
    name: "pr-description",
    status: "pull-request-missing",
    change: "addition",
    ownsBranch: true,
    requests: [],
  };

  it("is a scenario smoke:ready seeds", () => {
    expect(SCENARIO_NAMES).toContain(OWN_PROPOSAL_SCENARIO);
  });

  it("passes on the viewer's own new skill whose pull request is missing", () => {
    expect(ownProposalMismatch(review([missing]))).toBeNull();
  });

  it("names a branch the viewer does not own", () => {
    expect(
      ownProposalMismatch(review([{ ...missing, ownsBranch: false }])),
    ).toBe(
      'scenario "harness-own-proposal": pr-description expected your own new skill with no pull request under Pending review, got "pull-request-missing" "addition" on a branch you do not own',
    );
  });

  it("names a missing row", () => {
    expect(ownProposalMismatch(review([]))).toBe(
      'scenario "harness-own-proposal": pr-description expected your own new skill with no pull request under Pending review, got none',
    );
  });

  it("names a review stage it could not read", () => {
    expect(
      ownProposalMismatch({ stages: { review: { outcome: "unknown" } } }),
    ).toBe(
      'scenario "harness-own-proposal": pr-description expected your own new skill with no pull request under Pending review, got a stage read as "unknown"',
    );
  });
});
