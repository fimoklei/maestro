import { describe, expect, it } from "vitest";
import { DeploySkill, type DeployTarget } from "./deploy-skill";
import { deployedCopies } from "./deployed-content.fake";
import { DEFAULT_GLOBAL_LAYOUT } from "./global-layout.fake";
import { InFlightLocks } from "./in-flight-locks";
import { selectionWorld } from "./selection-writer-fake";

const REPO: DeployTarget = { kind: "repo", repoPath: "/registered/repo" };
const GLOBAL: DeployTarget = { kind: "global" };

type State = "diverged" | "unverifiable";
type Case = {
  label: string;
  edited: Record<string, State>;
  selected: string[];
  press: "own-receipt" | "wrong-receipt" | "changed-after-receipt";
  outcome: "deployed" | "deployed-diverged-from-lock" | "deployed-unverifiable";
};

const CASES: Case[] = [
  {
    label: "the skill's own copy edited",
    edited: { tdd: "diverged" },
    selected: ["tdd"],
    press: "own-receipt",
    outcome: "deployed",
  },
  {
    label: "the skill's own copy edited while it is outside the selection",
    edited: { tdd: "diverged" },
    selected: [],
    press: "own-receipt",
    outcome: "deployed",
  },
  {
    label: "another skill's copy holding it",
    edited: { docs: "diverged" },
    selected: ["docs"],
    press: "own-receipt",
    outcome: "deployed",
  },
  {
    label: "an Unverified copy",
    edited: { tdd: "unverifiable" },
    selected: ["tdd"],
    press: "own-receipt",
    outcome: "deployed",
  },
  {
    label: "another skill's Unverified copy beside its own edited one",
    edited: { tdd: "diverged", docs: "unverifiable" },
    selected: ["tdd", "docs"],
    press: "own-receipt",
    outcome: "deployed",
  },
  {
    label: "a wrong receipt",
    edited: { tdd: "diverged" },
    selected: ["tdd"],
    press: "wrong-receipt",
    outcome: "deployed-diverged-from-lock",
  },
  {
    label: "a wrong receipt for an Unverified copy",
    edited: { tdd: "unverifiable" },
    selected: ["tdd"],
    press: "wrong-receipt",
    outcome: "deployed-unverifiable",
  },
  {
    label: "a copy changed after the receipt",
    edited: { tdd: "diverged" },
    selected: ["tdd"],
    press: "changed-after-receipt",
    outcome: "deployed-diverged-from-lock",
  },
  {
    label: "another skill's copy changed after the receipt",
    edited: { docs: "diverged" },
    selected: ["docs"],
    press: "changed-after-receipt",
    outcome: "deployed-diverged-from-lock",
  },
];

type Answer = {
  outcome: string;
  copyReceipt?: string;
  blockingCopies?: unknown;
  report?: unknown;
};
type Press = (
  deploy: DeploySkill,
  target: DeployTarget,
  confirmedCopyReceipt: string,
) => Promise<Answer>;

const throughExecute: Press = async (deploy, target, confirmedCopyReceipt) => {
  const result = await deploy.execute({
    type: "skill",
    name: "tdd",
    target,
    confirmedCopyReceipt,
  });
  return result.ok
    ? { outcome: "deployed", report: result.report }
    : {
        outcome: result.error,
        copyReceipt: result.copyReceipt,
        blockingCopies: result.blockingCopies,
      };
};

const throughDeployAgain: Press = async (
  deploy,
  target,
  confirmedCopyReceipt,
) => {
  const report = await deploy.deployAgain({
    target,
    held: [{ name: "tdd", confirmedCopyReceipt }],
  });
  expect(report.failed).toEqual([]);
  const [row] = report.attention;
  return row === undefined
    ? { outcome: "deployed", report: report.report }
    : {
        outcome: row.error,
        copyReceipt: row.copyReceipt,
        blockingCopies: row.blockingCopies,
      };
};

function heldTarget(target: DeployTarget, input: Case) {
  const fake = deployedCopies(
    Object.entries(input.edited).map(([name, state]) => ({
      target,
      name,
      state,
    })),
  );
  const world = selectionWorld();
  if (input.selected.length > 0) {
    world.seed({ release: "v0.5.1", skills: input.selected });
  }
  const deploy = new DeploySkill({
    platform: "linux",
    inventory: {
      read: async () => ({
        ok: true,
        primitives: ["tdd", "docs"].map((name) => ({
          type: "skill" as const,
          name,
          description: name,
          path: `.apm/skills/${name}`,
          pendingRelease: null,
        })),
        unreadTypes: [],
      }),
    },
    registry: { isRegistered: async () => true },
    apm: {
      resolveLatestTag: async () => ({ ok: true, tag: "v0.5.1" }),
      deploySkill: async () => ({ ok: true }),
    },
    harnessOrigin: async () => ({
      host: "github.com",
      ownerRepo: "acme/harness",
    }),
    syncHarness: async () => {},
    inventoryGit: {
      skillExistsAtTag: async () => true,
      skillDivergesFromTag: async () => false,
      readSkillFilesAtTag: async () => null,
    },
    deployedContent: fake.content,
    globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
    toolPresence: { detectGlobalTools: async () => ["claude", "codex"] },
    recordedPackage: {
      read: async ({ name }) => ({
        kind: "recorded",
        reading: { kind: "skill", name },
      }),
    },
    canonicalPath: async (path) => path,
    locks: new InFlightLocks(),
    selection: world.writer,
    outcomes: { read: async ({ release }) => ({ release, places: [] }) },
  });
  const editAgain = () => {
    for (const name of Object.keys(input.edited)) {
      fake.editFile(
        `${fake.treeRoot(target)}/.claude/skills/${name}/SKILL.md`,
        `${name}, edited twice\n`,
      );
    }
  };
  return { deploy, editAgain, installs: () => world.calls };
}

async function pressed(target: DeployTarget, input: Case, press: Press) {
  const { deploy, editAgain, installs } = heldTarget(target, input);
  const held = await deploy.executeBatch({ names: ["tdd"], target });
  const opened = held.attention[0]?.copyReceipt ?? "";
  expect(opened).toMatch(/^[0-9a-f]{64}$/);
  if (input.press === "changed-after-receipt") editAgain();

  const first = await press(
    deploy,
    target,
    input.press === "wrong-receipt" ? "a".repeat(64) : opened,
  );
  const installsAfterFirst = [...installs()];
  const next =
    first.copyReceipt === undefined
      ? null
      : await press(deploy, target, first.copyReceipt);
  const answer = ({ copyReceipt, ...rest }: Answer) => ({
    ...rest,
    newReceipt: copyReceipt !== undefined && copyReceipt !== opened,
  });
  return {
    first: answer(first),
    installsAfterFirst,
    next: next === null ? null : answer(next),
    installsAfterNext: [...installs()],
  };
}

describe.each([
  { place: "a repository", target: REPO },
  { place: "Global", target: GLOBAL },
])("one held skill on $place", ({ target }) => {
  it.each(CASES)(
    "is admitted or refused alike on both paths: $label",
    async (input) => {
      const single = await pressed(target, input, throughExecute);
      const again = await pressed(target, input, throughDeployAgain);

      expect(again).toEqual(single);
      expect(again.first.outcome).toBe(input.outcome);
      const refused = input.outcome !== "deployed";
      expect(again.installsAfterFirst).toHaveLength(refused ? 0 : 1);
      expect(again.next?.outcome ?? null).toBe(refused ? "deployed" : null);
      expect(again.installsAfterNext).toHaveLength(1);
    },
  );
});
