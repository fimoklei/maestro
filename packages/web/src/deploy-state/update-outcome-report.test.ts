import type { ReportSkill, WriteReport } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { plainText } from "../ui/phrase";
import {
  type UpdateRow,
  updateOutcomeReport,
  updateRows,
} from "./update-outcome-report";
import {
  outcomeDescription,
  outcomeProblem,
  UPDATE_INCOMPLETE_SENTENCE,
} from "./update-target-copy";

const RELEASES = { from: "v0.3.2", to: "v0.3.4" };

const report = (rows: UpdateRow[], retry = true) =>
  updateOutcomeReport({
    outcome: { kind: "skills", cause: null, rows },
    releases: RELEASES,
    removed: ["review"],
    retry,
  });

const onGlobal = (
  claude: ReportSkill[],
  codex: ReportSkill[] = claude,
  retry = true,
) =>
  updateOutcomeReport({
    outcome: {
      kind: "folders",
      cause: null,
      report: {
        release: "v0.3.4",
        places: [
          {
            tool: "claude",
            path: "~/.claude/skills",
            detected: true,
            skills: claude,
          },
          {
            tool: "codex",
            path: "~/.agents/skills",
            detected: true,
            skills: codex,
          },
        ],
      } satisfies WriteReport,
    },
    releases: RELEASES,
    removed: ["review"],
    retry,
  });

const problem = (over: Partial<Parameters<typeof outcomeProblem>[0]>) =>
  outcomeProblem({
    state: "not-updated",
    stillAt: "v0.3.2",
    release: "v0.3.4",
    retry: true,
    count: 1,
    ...over,
  });

describe("update outcome report", () => {
  // #1776: the dialog lists the release's own groups; no row claims Updated.
  it("states a clean update in its description, with no row", () => {
    expect(
      report(
        [
          { name: "tdd", tool: null, state: "written" },
          { name: "review", tool: null, state: "removed" },
        ],
        false,
      ),
    ).toStrictEqual({
      bar: null,
      description: outcomeDescription("v0.3.4", "landed"),
      groups: [
        { tone: "failed", label: "Failed", landed: false, rows: [] },
        { tone: "attention", label: "Attention", landed: false, rows: [] },
      ],
      writtenTo: null,
      unlanded: new Set(),
      stoppedHalfway: false,
    });
  });

  it("states the cause and the next step of each failure", () => {
    const { description, groups } = report([
      { name: "grill", tool: null, state: "not-updated" },
      { name: "tdd", tool: null, state: "missing" },
      { name: "review", tool: null, state: "not-removed" },
      { name: "spec", tool: null, state: "not-confirmed" },
    ]);

    expect(description).toBe(outcomeDescription("v0.3.4", "failed"));
    expect(groups[0]?.rows).toStrictEqual([
      { name: "grill", problem: problem({ state: "not-updated" }) },
      { name: "tdd", problem: problem({ state: "missing" }) },
      { name: "review", problem: problem({ state: "not-removed" }) },
    ]);
    expect(groups[1]?.rows).toStrictEqual([
      { name: "spec", problem: problem({ state: "not-confirmed" }) },
    ]);
  });

  it("words one reason for all the skills it hit", () => {
    const { groups } = report([
      { name: "review", tool: null, state: "not-removed" },
      { name: "docs", tool: null, state: "not-removed" },
    ]);

    const both = problem({ state: "not-removed", count: 2 });
    expect(groups[0]?.rows).toStrictEqual([
      { name: "review", problem: both },
      { name: "docs", problem: both },
    ]);
  });

  it("claims no failure where a skill could only not be read back", () => {
    expect(
      report([
        { name: "tdd", tool: null, state: "written" },
        { name: "spec", tool: null, state: "not-confirmed" },
      ]).description,
    ).toBe(outcomeDescription("v0.3.4", "unconfirmed"));
  });

  it("sends the reader to the Deploy-state screen where no retry is offered", () => {
    const { groups } = report(
      [{ name: "grill", tool: null, state: "not-updated" }],
      false,
    );

    expect(groups[0]?.rows[0]?.problem).toStrictEqual(
      problem({ retry: false }),
    );
  });

  it("states a skill once where every tool agrees", () => {
    const { groups, stoppedHalfway } = report([
      { name: "tdd", tool: "claude", state: "missing" },
      { name: "tdd", tool: "codex", state: "missing" },
    ]);

    expect(groups[0]?.rows.map((row) => plainText(row.name))).toStrictEqual([
      "tdd",
    ]);
    expect(stoppedHalfway).toBe(false);
  });

  it("names the tool on each row where the tools disagree", () => {
    const { groups, stoppedHalfway } = report([
      { name: "grill", tool: "claude", state: "written" },
      { name: "grill", tool: "codex", state: "not-updated" },
    ]);

    expect(groups[0]?.rows.map((row) => plainText(row.name))).toStrictEqual([
      "grill in Codex",
    ]);
    expect(stoppedHalfway).toBe(true);
  });
});

describe("Global update outcome report", () => {
  const WRITTEN: ReportSkill[] = [{ name: "tdd", state: "written" }];

  it("states a finished update in its description", () => {
    expect(onGlobal(WRITTEN, WRITTEN, false).description).toBe(
      outcomeDescription("v0.3.4", "landed"),
    );
  });

  it("claims no success while the update is incomplete, though every folder reads at the release", () => {
    expect(onGlobal(WRITTEN).description).toBe(UPDATE_INCOMPLETE_SENTENCE);
  });

  it("names the skills the release drops as not confirmed while the update is incomplete", () => {
    const { groups, unlanded } = onGlobal(WRITTEN);

    expect(groups[1]?.rows).toStrictEqual([
      {
        name: "review",
        problem: problem({ state: "not-confirmed", stillAt: null }),
      },
    ]);
    expect(unlanded).toStrictEqual(new Set(["review"]));
    expect(onGlobal(WRITTEN, WRITTEN, false).groups[1]?.rows).toStrictEqual([]);
  });

  it("states a skill in the same words as a repository", () => {
    const skill: ReportSkill = {
      name: "tdd",
      state: "not-updated",
      stillAt: "v0.3.2",
    };
    const onRepository = report(
      updateRows({
        release: "v0.3.4",
        places: [
          { tool: "claude", path: null, detected: true, skills: [skill] },
        ],
      }),
    );

    expect(onGlobal([skill]).description).toBe(onRepository.description);
    expect(onGlobal([skill]).groups[0]).toStrictEqual(onRepository.groups[0]);
  });

  it("names the folder where the folders disagree", () => {
    const { groups, unlanded, stoppedHalfway } = onGlobal(WRITTEN, [
      { name: "tdd", state: "missing" },
    ]);

    expect(groups[0]?.rows.map((row) => plainText(row.name))).toStrictEqual([
      "tdd in ~/.agents/skills",
    ]);
    expect(unlanded).toStrictEqual(new Set(["tdd", "review"]));
    expect(stoppedHalfway).toBe(true);
  });

  it("names no earlier release where the folder's copy matches none", () => {
    const { groups } = onGlobal([
      { name: "tdd", state: "not-updated", stillAt: null },
    ]);

    expect(groups[0]?.rows[0]?.problem).toStrictEqual(
      problem({ stillAt: null }),
    );
  });
});
