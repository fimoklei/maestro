import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { machineValues, unselectedControls } from "../test-utils";
import { plainText } from "../ui/phrase";
import * as skillsCopy from "./skills-copy";
import {
  BEHIND_FACT,
  BULK_DEPLOY_NO_ANSWER,
  BULK_DEPLOY_TARGET,
  bulkDeployDescription,
  bulkDeployDescriptionWithDuplicates,
  bulkDeployDidNotRun,
  bulkDeployReportHeading,
  bulkDeployTitle,
  bulkRemoveReportHeading,
  bulkRemoveTitle,
  CHOOSE_A_TARGET,
  checkingTargetsLine,
  DEPLOY_SKILLS,
  DEPLOYED_ELSEWHERE,
  deployedElsewhereLegend,
  deployedToLine,
  deployedToPlacesLine,
  globalOptionLabel,
  leftOutNote,
  moreTargetsLine,
  NO_FILTER_MATCH,
  NO_RELEASED_SKILLS,
  NO_SEARCH_MATCH,
  NO_SKILL_TO_DEPLOY,
  NO_TARGET_CHOSEN,
  NO_TARGET_REMOVABLE,
  NOT_DEPLOYED_ANYWHERE,
  REMOVE_FROM_TARGET,
  removeFromAllLabel,
  removeFromCountLabel,
  SEARCH_LABEL,
  SELECT_ALL_SKILLS,
  SELECT_SKILLS,
  SKILLS_FACT,
  SOME_TARGETS_NOT_READ,
  STATUS_FACT,
  scopeNotCheckedNotice,
  selectSkillLabel,
  skillStateLine,
  skillsFactValue,
  TARGETS_LOADING,
  targetsWithoutLocalEditsNotice,
  toDeployLegend,
  upToDateLegend,
} from "./skills-copy";

const LONG_TARGET = "…/clients/acme/a-repository-with-a-very-long-name";

const BEHIND = {
  kind: "behind" as const,
  count: 2,
  total: 3,
  from: "v1.3.2",
  to: "v1.4.0",
  updatable: true,
};

const CATALOGUE: readonly CopyExample[] = [
  ["No released skills · title", NO_RELEASED_SKILLS.title],
  ["No released skills · description", NO_RELEASED_SKILLS.description],
  ["No search match · title", NO_SEARCH_MATCH.title],
  ["No search match · description", NO_SEARCH_MATCH.description],
  ["No filter match · title", NO_FILTER_MATCH.title],
  ["No filter match · description", NO_FILTER_MATCH.description],
  ["Search label", SEARCH_LABEL],
  ["Select skills column", SELECT_SKILLS],
  ["Select one skill", selectSkillLabel("tdd")],
  ["Select all skills", SELECT_ALL_SKILLS],
  ["Skills fact", SKILLS_FACT],
  ["Skills fact value · every skill shown", skillsFactValue(3, 3)],
  ["Skills fact value · some skills hidden", skillsFactValue(1, 3)],
  ["Deploy skills action", DEPLOY_SKILLS],
  ["Deploy skills title · one", bulkDeployTitle(1)],
  ["Deploy skills title · several", bulkDeployTitle(3)],
  ["Deploy skills target field", BULK_DEPLOY_TARGET],
  ["Choose a target placeholder", CHOOSE_A_TARGET],
  ["Targets loading", TARGETS_LOADING],
  ["No target chosen", NO_TARGET_CHOSEN],
  ["Global option · tools detected", globalOptionLabel(["claude", "codex"])],
  ["Global option · tools unknown", globalOptionLabel(undefined)],
  ["Global option · no tool detected", globalOptionLabel([])],
  ["To deploy legend", toDeployLegend(2)],
  ["Already up to date legend", upToDateLegend(1)],
  [
    "Deploy skills description · every skill up to date",
    bulkDeployDescription(0, "maestro"),
  ],
  ["Deploy skills description · one", bulkDeployDescription(1, "maestro")],
  ["Deploy skills description · several", bulkDeployDescription(2, "maestro")],
  [
    "Deploy skills description · long target name",
    bulkDeployDescription(2, LONG_TARGET),
  ],
  ["Already deployed elsewhere legend", deployedElsewhereLegend(1)],
  ["Already deployed elsewhere · one place", deployedToPlacesLine(["Global"])],
  [
    "Already deployed elsewhere · several places",
    deployedToPlacesLine(["maestro", LONG_TARGET, "web-app"]),
  ],
  [
    "Deploy skills description · every skill left out",
    bulkDeployDescriptionWithDuplicates({
      count: 0,
      target: "maestro",
      otherScope: "global",
    }),
  ],
  [
    "Deploy skills description · one beside a copy in Global",
    bulkDeployDescriptionWithDuplicates({
      count: 1,
      target: "maestro",
      otherScope: "global",
    }),
  ],
  [
    "Deploy skills description · several beside copies in repositories",
    bulkDeployDescriptionWithDuplicates({
      count: 3,
      target: "Global",
      otherScope: "repos",
    }),
  ],
  ["Every skill left out", NO_SKILL_TO_DEPLOY],
  ["Other scope not checked · one skill", scopeNotCheckedNotice(["Global"], 1)],
  [
    "Other scope not checked · several",
    scopeNotCheckedNotice(["maestro", LONG_TARGET], 3),
  ],
  ["Report group of skills left out", DEPLOYED_ELSEWHERE],
  ["Report note · one skill left out", leftOutNote(1)],
  ["Report note · several skills left out", leftOutNote(2)],
  ["Deploy did not run", bulkDeployDidNotRun("Global")],
  ["Deploy got no answer", BULK_DEPLOY_NO_ANSWER],
  [
    "Deploy skills Report heading · none of one deployed",
    bulkDeployReportHeading(0, 1, "Global"),
  ],
  [
    "Deploy skills Report heading · some of several deployed",
    bulkDeployReportHeading(1, 3, "Global"),
  ],
  [
    "Deploy skills Report heading · every one deployed",
    bulkDeployReportHeading(3, 3, "Global"),
  ],
  [
    "Deploy skills Report heading · nothing tried",
    bulkDeployReportHeading(0, 0, "Global"),
  ],
  [
    "Deploy skills Report heading · long target name",
    bulkDeployReportHeading(1, 2, LONG_TARGET),
  ],
  ["Remove title · one target", bulkRemoveTitle("tdd", 1)],
  ["Remove title · several targets", bulkRemoveTitle("tdd", 3)],
  ["Checking targets · one", checkingTargetsLine(1, 0)],
  ["Checking targets · several", checkingTargetsLine(3, 2)],
  ["Remove Report heading · every target", bulkRemoveReportHeading(3, 3)],
  ["Remove Report heading · some targets", bulkRemoveReportHeading(2, 3)],
  ["Targets without local edits · one", targetsWithoutLocalEditsNotice(1)],
  ["Targets without local edits · several", targetsWithoutLocalEditsNotice(3)],
  ["Remove from count · one", removeFromCountLabel(1)],
  ["Remove from count · several", removeFromCountLabel(3)],
  ["Deployed to · no target", deployedToLine(0)],
  ["Deployed to · one target", deployedToLine(1)],
  ["Deployed to · several targets", deployedToLine(3)],
  ["More targets", moreTargetsLine(2)],
  ["Some targets not read", SOME_TARGETS_NOT_READ],
  ["Status fact", STATUS_FACT],
  ["Behind fact", BEHIND_FACT],
  [
    "Skill state · local edits · one of several",
    skillStateLine({ kind: "local-edits", count: 1, total: 3 }),
  ],
  [
    "Skill state · local edits · every target",
    skillStateLine({ kind: "local-edits", count: 2, total: 2 }),
  ],
  [
    "Skill state · edits in the Harness",
    skillStateLine({ kind: "edits-in-harness", count: 1, total: 2 }),
  ],
  ["Skill state · behind · several", skillStateLine(BEHIND)],
  [
    "Skill state · behind · one",
    skillStateLine({ ...BEHIND, count: 1, total: 1 }),
  ],
  [
    "Skill state · behind · different older releases",
    skillStateLine({ ...BEHIND, from: null }),
  ],
  [
    "Skill state · behind · latest release tag not read",
    skillStateLine({ ...BEHIND, to: null }),
  ],
  [
    "Skill state · behind · not updatable",
    skillStateLine({ ...BEHIND, updatable: false }),
  ],
  ["Skill state · unknown", skillStateLine({ kind: "unknown" })],
  ["Skill state · up to date", skillStateLine({ kind: "up-to-date" })],
  ["Not deployed anywhere", NOT_DEPLOYED_ANYWHERE],
  ["Remove from target", REMOVE_FROM_TARGET],
  ["Remove from all targets", removeFromAllLabel(3)],
  ["No target removable", NO_TARGET_REMOVABLE],
];

describe("Skills copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

describe("the Deploy skills description", () => {
  it("sets the target whole, as a name", () => {
    for (const [count, target] of [
      [0, "maestro"],
      [2, LONG_TARGET],
    ] as const) {
      expect(bulkDeployDescription(count, target)).toEqual(
        expect.objectContaining({
          parts: expect.arrayContaining([{ kind: "name", text: target }]),
        }),
      );
    }
  });
});

describe("the Deploy skills Report heading", () => {
  it("says what the dialog said when the run tried no skill", () => {
    expect(`${bulkDeployReportHeading(0, 0, "maestro")}.`).toBe(
      plainText(bulkDeployDescription(0, "maestro")),
    );
  });
});

// The skill detail pane's state sentence (#1435).
describe("skillStateLine", () => {
  const line = (state: Parameters<typeof skillStateLine>[0]) =>
    plainText(skillStateLine(state));
  const behind = {
    kind: "behind" as const,
    count: 2,
    total: 3,
    from: "v1.3.2",
    to: "v1.4.0",
    updatable: true,
  };

  it("agrees the verb with the count of edited copies", () => {
    expect(line({ kind: "local-edits", count: 2, total: 2 })).toMatch(
      /^2 of 2 targets have local edits\./,
    );
  });

  it("speaks of one behind target as it", () => {
    expect(line({ ...behind, count: 1, total: 1 })).toMatch(
      /^1 of 1 target follows v1\.3\.2\. .* move it to v1\.4\.0\.$/,
    );
  });

  it("says an older release where the behind targets follow different ones", () => {
    const sentence = skillStateLine({ ...behind, from: null });

    expect(plainText(sentence)).toMatch(/follow an older release\./);
    expect(machineValues(sentence)).toEqual(["v1.4.0"]);
  });

  it("names the latest release in words while its tag is not read", () => {
    const sentence = skillStateLine({ ...behind, to: null });

    expect(plainText(sentence)).toMatch(/to the latest release\.$/);
    expect(machineValues(sentence)).toEqual(["v1.3.2"]);
  });

  it("names Re-read Skills where a check could not answer", () => {
    expect(line({ kind: "unknown" })).toMatch(/Select Re-read Skills/);
  });

  it("names every control it points to as select {Control}", () => {
    for (const state of [
      { kind: "local-edits", count: 1, total: 3 },
      behind,
      { kind: "unknown" },
      { kind: "up-to-date" },
    ] as const) {
      expect(unselectedControls(skillStateLine(state)), state.kind).toEqual([]);
    }
  });
});

describe("Skills copy that names a control", () => {
  const sentences: [string, string][] = [];
  for (const [name, value] of Object.entries(skillsCopy)) {
    if (typeof value === "string") sentences.push([name, value]);
    else if (typeof value === "object")
      for (const [field, text] of Object.entries(value))
        if (typeof text === "string")
          sentences.push([`${name}.${field}`, text]);
  }

  it.each(sentences)(
    "names every control in %s as select {Control}",
    (_name, text) => {
      expect(unselectedControls(text)).toEqual([]);
    },
  );
});
