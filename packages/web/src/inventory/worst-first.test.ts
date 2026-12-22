import { describe, expect, it } from "vitest";
import { skillMark } from "../deploy-state/skill-mark";
import { unfinishedReading } from "../deploy-state/target-status";
import type { SkillDeployment } from "./skill-deployments";
import { worstFirst } from "./worst-first";

const deployment = (
  label: string,
  mark: SkillDeployment["mark"],
): SkillDeployment => ({
  label,
  release: "v1.0.0",
  version: "v1.0.0",
  status: "up-to-date",
  bucket: "up-to-date",
  edited: false,
  mark,
  target: { kind: "repo", repoPath: `/dev/${label}` },
  removeTarget: { kind: "repo", repoPath: `/dev/${label}`, name: label },
  updateName: label,
  rowId: null,
  updatable: false,
});

const reworded = (mark: SkillDeployment["mark"]) =>
  mark === null ? null : { ...mark, word: `${mark.word} (reworded)` };

describe("worstFirst", () => {
  it("ranks by the kind of mark, whatever words it shows", () => {
    const sorted = worstFirst([
      deployment("unmarked", null),
      deployment("behind", reworded(skillMark(undefined, "behind"))),
      deployment("edited", reworded(skillMark("local-edits", "behind"))),
      deployment("unfinished", {
        ...unfinishedReading("deploy"),
        kind: "unfinished",
      }),
    ]);

    expect(sorted.map(({ label }) => label)).toEqual([
      "unfinished",
      "edited",
      "behind",
      "unmarked",
    ]);
  });
});
