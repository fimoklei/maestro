import type { ReportSkill } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { plainText } from "../ui/phrase";
import type { WrittenToRow } from "../ui/written-to";
import {
  type FolderReport,
  folderRows,
  heldLine,
  unconfirmedLine,
  updatedToLine,
  writtenToLine,
} from "./written-to-copy";

const folder = (
  skills: ReportSkill[],
  options: Partial<FolderReport> = {},
): FolderReport => ({
  path: "~/.agents/skills",
  tool: "codex",
  detected: true,
  skills,
  ...options,
});

const written = (name: string): ReportSkill => ({ name, state: "written" });
const missing = (name: string): ReportSkill => ({ name, state: "missing" });
const refused = (name: string): ReportSkill => ({
  name,
  state: "refused",
  reason: "local-diverged-from-tag",
});
const notConfirmed = (name: string): ReportSkill => ({
  name,
  state: "not-confirmed",
});
const notUpdated = (name: string, stillAt: string | null): ReportSkill => ({
  name,
  state: "not-updated",
  stillAt,
});

const deployed = (
  skills: ReportSkill[],
  { retry = false, stated = [] as string[] } = {},
) => writtenToLine(folder(skills), { retry, statedElsewhere: new Set(stated) });

const updated = (skills: ReportSkill[]) =>
  updatedToLine(folder(skills), "v2.0.0");

const skipped = folderRows([folder([], { detected: false })], () =>
  heldLine(2, 0),
);

const LONG_NAME =
  "generate-integration-tests-for-the-payments-service-webhook-flow";

const problemOf = ({ problem }: Pick<WrittenToRow, "problem">) => {
  if (problem === null) throw new Error("The folder names no skill");
  return problem;
};

const CATALOGUE: readonly CopyExample[] = [
  [
    "Deploy · all skills deployed",
    deployed([written("code-review"), written("tdd")]).fact,
  ],
  ["Deploy · one skill deployed", deployed([written("tdd")]).fact],
  [
    "Deploy · one not deployed",
    deployed([written("tdd"), missing("review")]).fact,
  ],
  ["Deploy · none deployed", deployed([missing("tdd")]).fact],
  ["Deploy · nothing confirmed", deployed([notConfirmed("tdd")]).fact],
  [
    "Deploy · one of two confirmed",
    deployed([written("tdd"), notConfirmed("review")]).fact,
  ],
  [
    "Deploy · one missing · retry offered",
    problemOf(deployed([missing("commit-message")], { retry: true })),
  ],
  [
    "Deploy · two missing · retry offered",
    problemOf(deployed([missing("tdd"), missing(LONG_NAME)], { retry: true })),
  ],
  [
    "Deploy · one missing · no retry",
    problemOf(deployed([missing("commit-message")])),
  ],
  [
    "Deploy · not updated, with and without a release",
    problemOf(
      deployed([
        notUpdated("code-review", "v1.1.0"),
        notUpdated("commit-message", null),
      ]),
    ),
  ],
  [
    "Deploy · one not removed",
    problemOf(deployed([{ name: "review", state: "not-removed" }])),
  ],
  [
    "Deploy · two not removed",
    problemOf(
      deployed([
        { name: "review", state: "not-removed" },
        { name: "tdd", state: "not-removed" },
      ]),
    ),
  ],
  [
    "Deploy · one not confirmed",
    problemOf(deployed([written("tdd"), notConfirmed("review")])),
  ],
  [
    "Deploy · two not confirmed",
    problemOf(deployed([notConfirmed("tdd"), notConfirmed("review")])),
  ],
  [
    "Deploy · mixed outcomes · retry offered",
    problemOf(
      deployed(
        [
          missing("tdd"),
          notUpdated("code-review", "v1.1.0"),
          notConfirmed("review"),
        ],
        { retry: true },
      ),
    ),
  ],
  [
    "Update · all at the release",
    updated([written("code-review"), written("tdd")]).fact,
  ],
  [
    "Update · one not at the release",
    updated([written("tdd"), notUpdated("code-review", "v1.1.0")]).fact,
  ],
  ["Update · one of one not at the release", updated([missing("tdd")]).fact],
  [
    "Update · every skill removed",
    updated([{ name: "tdd", state: "removed" }]).fact,
  ],
  ["Update · outcome unknown", unconfirmedLine.fact],
  ["Tool not detected", skipped.map((row) => row.fact)],
  ["Held deploy · several skills", heldLine(2, 0).fact],
  ["Held deploy · one skill", heldLine(1, 0).fact],
  ["Held deploy · beside a skill not confirmed", heldLine(1, 1).fact],
];

describe("Written to copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

describe("Written to line of a deploy", () => {
  it("counts a skill already at the release before the run as deployed", () => {
    expect(
      deployed([
        written("tdd"),
        { name: "code-review", state: "already-at-release" },
      ]),
    ).toEqual(deployed([written("code-review"), written("tdd")]));
  });

  it("counts a refused skill as not deployed and leaves its name to its row", () => {
    const line = deployed([written("commit-message"), refused("code-review")]);

    expect(line.problem).toBeNull();
    expect(line.fact).toBe(
      deployed([written("commit-message"), missing("code-review")]).fact,
    );
  });

  it("counts what is confirmed once one skill's outcome is unknown", () => {
    expect(deployed([written("tdd"), notConfirmed("review")]).fact).toBe(
      "1 of 2 skills confirmed",
    );
    expect(deployed([refused("tdd"), notConfirmed("review")]).fact).toBe(
      "0 of 2 skills confirmed",
    );
    expect(deployed([refused("tdd"), refused("review")]).fact).toBe(
      "0 of 2 skills deployed",
    );
  });

  it("names only the skill no other part of the Report states", () => {
    const { detail } = problemOf(
      deployed([missing("tdd"), missing("review")], { stated: ["tdd"] }),
    );

    expect(plainText(detail ?? "")).toContain("review");
    expect(plainText(detail ?? "")).not.toContain("tdd");
  });

  it("states a problem as failed unless its skills only could not be read back", () => {
    const tone = (...skills: ReportSkill[]) => problemOf(deployed(skills)).tone;

    expect(tone(notConfirmed("tdd"))).toBe("attention");
    expect(tone(notConfirmed("tdd"), missing("review"))).toBe("failed");
  });
});

describe("Written to line after Update target", () => {
  it("names no skill, since the Report's groups do", () => {
    expect(
      updated([missing("tdd"), notUpdated("review", null)]).problem,
    ).toBeNull();
  });

  it("counts what is confirmed once one skill's outcome is unknown", () => {
    expect(updated([written("tdd"), notConfirmed("review")]).fact).toBe(
      "1 of 2 skills confirmed",
    );
  });

  it("leaves a skill the release drops out of the count", () => {
    expect(
      updated([
        written("tdd"),
        { name: "review", state: "removed" },
        { name: "docs", state: "not-removed" },
      ]),
    ).toEqual(updated([written("tdd")]));
  });
});

describe("Written to rows", () => {
  it("leaves out a former Claude Code folder, which no write reaches", () => {
    expect(
      folderRows(
        [
          { path: "~/.claude-work/skills", tool: "claude", detected: true },
          {
            path: "~/.claude/skills",
            tool: "claude",
            detected: false,
            former: true,
          },
        ],
        () => heldLine(2, 0),
      ).map((row) => row.path),
    ).toEqual(["~/.claude-work/skills"]);
  });

  it("shows the folder of an undetected tool muted, with no problem", () => {
    expect(skipped).toEqual([
      expect.objectContaining({
        path: "~/.agents/skills",
        muted: true,
        problem: null,
      }),
    ]);
  });
});
