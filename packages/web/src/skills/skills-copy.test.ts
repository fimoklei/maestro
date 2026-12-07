import { describe, expect, it } from "vitest";
import { machineValues, unselectedControls } from "../test-utils";
import { plainText } from "../ui/phrase";
import * as skillsCopy from "./skills-copy";
import {
  BULK_DEPLOY_NO_ANSWER,
  bulkDeployDescription,
  bulkDeployReportHeading,
  deployedToLine,
  globalOptionLabel,
  NO_FILTER_MATCH,
  NO_RELEASED_SKILLS,
  NO_TARGET_CHOSEN,
  NO_TARGET_REMOVABLE,
  NOT_DEPLOYED_ANYWHERE,
  OTHER_SKILLS_EDITED,
  skillStateLine,
  TARGETS_LOADING,
} from "./skills-copy";

// Contract tests: the words live once, in the copy module and the rendered
// tests of the Skills screen, its pane and its bulk dialogs. These prove the
// rules every sentence keeps, and the branches no rendered test reaches.

describe("the bulk causes", () => {
  it("keeps the approved sentences", () => {
    expect(TARGETS_LOADING).toBe("Loading targets…");
    expect(NO_TARGET_CHOSEN).toBe("Choose a target.");
    expect(NO_TARGET_REMOVABLE).toBe("No target can be removed.");
    expect(OTHER_SKILLS_EDITED).toBe("Other skills have local edits");
    expect(BULK_DEPLOY_NO_ANSWER).toBe(
      "The Maestro server didn't respond. Deploy to this target again.",
    );
  });
});

describe("the Deploy skills description", () => {
  const read = (count: number, target: string) =>
    plainText(bulkDeployDescription(count, target));

  it("says every skill is already up to date when the deploy sends none", () => {
    const description = bulkDeployDescription(0, "maestro");

    expect(plainText(description)).toBe(
      "Every skill is already up to date on maestro.",
    );
    expect(description).toEqual(
      expect.objectContaining({
        parts: expect.arrayContaining([{ kind: "name", text: "maestro" }]),
      }),
    );
  });

  it("counts the skills the deploy sends, in one and many", () => {
    expect(read(1, "maestro")).toBe(
      "Deploys 1 skill to maestro. Deploy skips skills that are already up to date.",
    );
    expect(read(2, "maestro")).toBe(
      "Deploys 2 skills to maestro. Deploy skips skills that are already up to date.",
    );
  });

  it("sets a long target name whole, as a name", () => {
    const target = "…/clients/acme/a-repository-with-a-very-long-name";
    const description = bulkDeployDescription(2, target);

    expect(plainText(description)).toBe(
      "Deploys 2 skills to …/clients/acme/a-repository-with-a-very-long-name. Deploy skips skills that are already up to date.",
    );
    expect(description).toEqual(
      expect.objectContaining({
        parts: expect.arrayContaining([{ kind: "name", text: target }]),
      }),
    );
  });
});

describe("the Deploy skills Report heading", () => {
  it("counts the deployed skills against the skills the run tried, in one and many", () => {
    expect(bulkDeployReportHeading(0, 1, "Global")).toBe(
      "Deployed 0 of 1 skill to Global",
    );
    expect(bulkDeployReportHeading(1, 3, "Global")).toBe(
      "Deployed 1 of 3 skills to Global",
    );
    expect(bulkDeployReportHeading(3, 3, "Global")).toBe(
      "Deployed 3 of 3 skills to Global",
    );
  });

  it("says what the dialog said when the run tried no skill", () => {
    expect(bulkDeployReportHeading(0, 0, "Global")).toBe(
      "Every skill is already up to date on Global",
    );
    expect(`${bulkDeployReportHeading(0, 0, "maestro")}.`).toBe(
      plainText(bulkDeployDescription(0, "maestro")),
    );
  });

  it("sets a long target name whole", () => {
    expect(
      bulkDeployReportHeading(
        1,
        2,
        "…/clients/acme/a-repository-with-a-very-long-name",
      ),
    ).toBe(
      "Deployed 1 of 2 skills to …/clients/acme/a-repository-with-a-very-long-name",
    );
  });
});

describe("the empty screen", () => {
  it("says how to begin: import skills on the Harness screen", () => {
    expect(NO_RELEASED_SKILLS).toEqual({
      title: "No released skills yet",
      description:
        "Select Import skills on the Harness screen to add skills to the Harness.",
    });
  });
});

describe("the filtered-out screen", () => {
  it("says the way back is to clear the filters", () => {
    expect(NO_FILTER_MATCH).toEqual({
      title: "No skills match the filters",
      description: "Clear filters to show the skills.",
    });
  });
});

describe("a skill on no target", () => {
  it("keeps the hover card's sentence", () => {
    expect(deployedToLine(0)).toBe("Not deployed to any target.");
  });

  it("tells the pane's reader where to deploy it", () => {
    expect(NOT_DEPLOYED_ANYWHERE).toBe(
      "Not deployed to any target. Deploy it to a repository or to Global.",
    );
  });
});

describe("globalOptionLabel", () => {
  it("names no tool, since several tools read one folder", () => {
    expect(globalOptionLabel(["claude", "codex"])).toBe("Global");
    expect(globalOptionLabel(["claude"])).toBe("Global");
  });

  it("keeps plain Global while the tool set is unknown", () => {
    expect(globalOptionLabel(undefined)).toBe("Global");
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
