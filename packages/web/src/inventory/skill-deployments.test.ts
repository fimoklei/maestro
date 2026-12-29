import type { ReadDriftEntry, ReleaseHead } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { driftViewModel } from "../drift/drift-view-model";
import type { DeploymentTarget } from "./deployed-rollup";
import { skillDeployments } from "./skill-deployments";

const ranDrift = (behind: ReadDriftEntry[] = []) =>
  driftViewModel({ data: { behind }, isError: false });

// A ready target with the given label and versioned primitives.
const target = (
  label: string,
  primitives: { name: string; version: string }[],
  behind: ReadDriftEntry[] = [],
): DeploymentTarget => ({
  pending: undefined,
  label,
  target: label.startsWith("/")
    ? { kind: "repo", repoPath: label }
    : { kind: "global" },
  deployed: {
    status: "ready",
    names: primitives.map((primitive) => primitive.name),
    skippedCount: 0,
    attentionCount: 0,
    followsRelease: false,
  },
  primitives: primitives.map((primitive) => ({
    type: "skill" as const,
    ...primitive,
  })),
  drift: ranDrift(behind),
});

// The same target, now following one Harness release. An undefined
// `changedSkills` is the comparison that could not be read.
const onRelease = (
  label: string,
  names: string[],
  changedSkills: string[] | undefined,
  absentSkills: string[] = [],
): DeploymentTarget => {
  const releaseHead: ReleaseHead = {
    release: "v0.3.2",
    latestRelease: "v0.3.4",
    changed: changedSkills?.length ?? null,
    ...(changedSkills ? { changedSkills, absentSkills } : {}),
    selected: names.length,
    comparedAt: "2026-09-12T10:00:00.000Z",
  };
  return {
    ...target(
      label,
      names.map((name) => ({ name, version: "v0.3.2" })),
    ),
    drift: driftViewModel(
      { data: { behind: [] }, isError: false },
      releaseHead,
    ),
    releaseHead,
  };
};

describe("skillDeployments", () => {
  it("lists the label and deployed release for each target holding the skill", () => {
    const targets = [
      target("Claude Code", [{ name: "tdd", version: "v1.0.0" }]),
      target("/dev/acme-web", [{ name: "tdd", version: "v1.1.0" }]),
    ];

    expect(skillDeployments("tdd", targets)).toMatchObject([
      { label: "Claude Code", release: "v1.0.0", status: "up-to-date" },
      { label: "/dev/acme-web", release: "v1.1.0", status: "up-to-date" },
    ]);
  });

  it("omits targets where the skill is not deployed", () => {
    const targets = [
      target("Claude Code", [{ name: "caveman", version: "v2.0.0" }]),
      target("/dev/acme-web", [{ name: "tdd", version: "v1.0.0" }]),
    ];

    expect(skillDeployments("tdd", targets)).toMatchObject([
      { label: "/dev/acme-web", release: "v1.0.0", status: "up-to-date" },
    ]);
  });

  it("names the target's release and reads behind where this skill changed", () => {
    const targets = [onRelease("Claude Code", ["tdd", "grill"], ["tdd"])];

    expect(skillDeployments("tdd", targets)).toMatchObject([
      { label: "Claude Code", release: "v0.3.2", status: "behind" },
    ]);
  });

  // Update target moves a whole target to its newer release: only a target
  // following one release can take it.
  it("offers an update only where this skill changed on a target following one release", () => {
    const behindOnRelease = onRelease("Claude Code", ["tdd", "grill"], ["tdd"]);
    expect(skillDeployments("tdd", [behindOnRelease])[0]?.updatable).toBe(true);
    expect(skillDeployments("grill", [behindOnRelease])[0]?.updatable).toBe(
      false,
    );
    const behindByDrift = target(
      "Claude Code",
      [{ name: "tdd", version: "v1.0.0" }],
      [{ name: "tdd", current: "v1.0.0", latest: "v1.2.0", reading: "behind" }],
    );
    expect(skillDeployments("tdd", [behindByDrift])[0]?.updatable).toBe(false);
  });

  it("reads a skill the newest release lacks as No longer released, with the update that removes it", () => {
    const [row] = skillDeployments("tdd", [
      onRelease("Claude Code", ["tdd"], ["tdd"], ["tdd"]),
    ]);

    expect(row?.mark?.word).toBe("No longer released");
    expect(row?.updatable).toBe(true);
  });

  it("reads a skill the release left alone as up to date on a behind target", () => {
    const targets = [onRelease("Claude Code", ["tdd", "grill"], ["tdd"])];

    expect(skillDeployments("grill", targets)).toMatchObject([
      { label: "Claude Code", release: "v0.3.2", status: "up-to-date" },
    ]);
  });

  it("reads a target whose comparison could not be read as unknown", () => {
    const targets = [onRelease("Claude Code", ["tdd"], undefined)];

    expect(skillDeployments("tdd", targets)).toMatchObject([
      { label: "Claude Code", release: "v0.3.2", status: "unknown" },
    ]);
  });

  it("carries the drift status when a target is behind", () => {
    const targets = [
      target(
        "Claude Code",
        [{ name: "tdd", version: "v1.0.0" }],
        [
          {
            name: "tdd",
            current: "v1.0.0",
            latest: "v1.2.0",
            reading: "behind",
          },
        ],
      ),
    ];

    expect(skillDeployments("tdd", targets)).toMatchObject([
      { label: "Claude Code", release: "v1.0.0", status: "behind" },
    ]);
  });

  // What the target row's ⋮ acts on (#1065): the write's target, the removal's
  // target with the folders Global writes, the Deploy-state row it opens.
  it("names what each target row's actions act on", () => {
    const targets = [
      {
        ...target("Global", [{ name: "tdd", version: "v1.0.0" }]),
        folders: ["~/.claude/skills", "~/.agents/skills"],
      },
      target("/dev/acme-web", [{ name: "tdd", version: "v1.1.0" }]),
    ];

    expect(skillDeployments("tdd", targets)).toEqual([
      {
        label: "Global",
        release: "v1.0.0",
        version: "v1.0.0",
        status: "up-to-date",
        mark: expect.objectContaining({ word: "Up to date" }),
        target: { kind: "global" },
        removeTarget: {
          kind: "global",
          folders: ["~/.claude/skills", "~/.agents/skills"],
        },
        updateName: "Global",
        rowId: "global",
        updatable: false,
        edited: false,
        bucket: "up-to-date",
      },
      {
        label: "/dev/acme-web",
        release: "v1.1.0",
        version: "v1.1.0",
        status: "up-to-date",
        mark: expect.objectContaining({ word: "Up to date" }),
        target: { kind: "repo", repoPath: "/dev/acme-web" },
        // The removal carries the row's name (#1476).
        removeTarget: {
          kind: "repo",
          repoPath: "/dev/acme-web",
          name: "/dev/acme-web",
        },
        updateName: "/dev/acme-web",
        rowId: "repo:/dev/acme-web",
        updatable: false,
        edited: false,
        bucket: "up-to-date",
      },
    ]);
  });

  it("skips targets whose deploy-state has not resolved or could not be read", () => {
    const targets: DeploymentTarget[] = [
      {
        pending: undefined,
        label: "",
        target: { kind: "global" },
        deployed: { status: "pending" },
        primitives: [],
        drift: ranDrift(),
      },
      {
        pending: undefined,
        label: "",
        target: { kind: "global" },
        deployed: { status: "unknown" },
        primitives: [],
        drift: ranDrift(),
      },
      target("Claude Code", [{ name: "tdd", version: "v1.0.0" }]),
    ];

    expect(skillDeployments("tdd", targets)).toMatchObject([
      { label: "Claude Code", release: "v1.0.0", status: "up-to-date" },
    ]);
  });
});
