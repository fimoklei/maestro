import type { ReportSkill, WriteReport } from "@maestro/core";
import { describe, expect, it } from "vitest";
import {
  type UpdateRow,
  updateOutcomeReport,
  updateRows,
} from "./update-outcome-report";
import { outcomeProblem } from "./update-target-copy";

const RELEASES = { from: "v0.3.2", to: "v0.3.4" };

const report = (rows: UpdateRow[], retry = true) =>
  updateOutcomeReport({
    outcome: { kind: "skills", rows },
    releases: RELEASES,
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
  it("states a clean update in its heading, with no row", () => {
    expect(
      report(
        [
          { name: "tdd", tool: null, state: "written" },
          { name: "review", tool: null, state: "removed" },
        ],
        false,
      ),
    ).toStrictEqual({
      heading: "Updated to v0.3.4",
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
    const { heading, groups } = report([
      { name: "grill", tool: null, state: "not-updated" },
      { name: "tdd", tool: null, state: "missing" },
      { name: "review", tool: null, state: "not-removed" },
      { name: "spec", tool: null, state: "not-confirmed" },
    ]);

    expect(heading).toBe("Not every skill reached v0.3.4");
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
      ]).heading,
    ).toBe("Maestro couldn't confirm every skill reached v0.3.4");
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

    expect(groups[0]?.rows.map((row) => row.name)).toStrictEqual(["tdd"]);
    expect(stoppedHalfway).toBe(false);
  });

  it("names the tool on each row where the tools disagree", () => {
    const { groups, stoppedHalfway } = report([
      { name: "grill", tool: "claude", state: "written" },
      { name: "grill", tool: "codex", state: "not-updated" },
    ]);

    expect(groups[0]?.rows.map((row) => row.name)).toStrictEqual([
      "grill in Codex",
    ]);
    expect(stoppedHalfway).toBe(true);
  });
});

describe("Global update outcome report", () => {
  const WRITTEN: ReportSkill[] = [{ name: "tdd", state: "written" }];

  it("states a finished update in its heading", () => {
    expect(onGlobal(WRITTEN, WRITTEN, false).heading).toBe("Updated to v0.3.4");
  });

  it("claims no success while the update is incomplete, though every folder reads at the release", () => {
    expect(onGlobal(WRITTEN).heading).toBe("Update incomplete");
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

    expect(onGlobal([skill]).heading).toBe(onRepository.heading);
    expect(onGlobal([skill]).groups).toStrictEqual(onRepository.groups);
  });

  it("names the folder where the folders disagree", () => {
    const { groups, unlanded, stoppedHalfway } = onGlobal(WRITTEN, [
      { name: "tdd", state: "missing" },
    ]);

    expect(groups[0]?.rows.map((row) => row.name)).toStrictEqual([
      "tdd in ~/.agents/skills",
    ]);
    expect(unlanded).toStrictEqual(new Set(["tdd"]));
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
