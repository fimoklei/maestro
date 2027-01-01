import { cpSync, rmSync } from "node:fs";
import { join } from "node:path";
import { FIXTURE_RELEASES } from "./fixture-harness.mjs";
import { removeCodexPresence } from "./seed-sandbox.mjs";
import {
  editCopyByHand,
  putOlderCopy,
  recordFormerCopiesIn,
} from "./smoke-copies.mjs";
import { NO_TOOLS_SCENARIO } from "./smoke-no-tools.mjs";

const [V1_0] = FIXTURE_RELEASES;
const CLAUDE = ".claude/skills";
const AGENTS = ".agents/skills";
const EDITED = ["code-review", "commit-message"];
export const FORMER_ROOT = ".claude-work";

const FORMER_FOLDER = `${FORMER_ROOT}/skills`;

const globalLockfile = (home) => join(home, ".apm", "apm.lock.yaml");

const editCopies = (home, folder) => {
  for (const skill of EDITED) editCopyByHand(join(home, folder, skill));
};

const clean = { missing: 0, notUpdated: 0, localEdits: 0 };
const upToDate = { word: "Up to date", counts: clean };

const DEFAULT = {
  name: "global-folders",
  summary:
    "Global at v1.1.0 while v2.0.0 is out; its folders hold local edits, a missing copy and a v1.0.0 copy.",
  atV1: async (s, { home, fixtureDir, skills }) => {
    await s.deploy(null, skills);
    for (const folder of [CLAUDE, AGENTS])
      editCopyByHand(join(home, folder, "code-review"));
    rmSync(join(home, AGENTS, "release-notes"), { recursive: true });
    putOlderCopy({
      root: home,
      lockfilePath: globalLockfile(home),
      releaseTree: join(fixtureDir, V1_0),
      copyDir: CLAUDE,
      skill: "commit-message",
    });
  },
  expect: {
    status: "Local edits",
    release: "v1.1.0 → v2.0.0",
    folders: {
      [`~/${CLAUDE}`]: {
        word: "Local edits",
        counts: { missing: 0, notUpdated: 1, localEdits: 1 },
      },
      [`~/${AGENTS}`]: {
        word: "Local edits",
        counts: { missing: 1, notUpdated: 0, localEdits: 1 },
      },
    },
  },
};

const ALTERNATIVES = [
  {
    name: "global-one-tool",
    summary:
      "Global at v2.0.0 with Codex not detected: two skills with local edits in ~/.claude/skills, and no copy in ~/.agents/skills.",
    atV2: async (s, { home, skills }) => {
      removeCodexPresence(home);
      await s.deploy(null, skills);
      editCopies(home, CLAUDE);
    },
    expect: {
      status: "Local edits",
      folders: {
        [`~/${CLAUDE}`]: {
          word: "Local edits",
          counts: { ...clean, localEdits: EDITED.length },
        },
      },
      unwritten: {
        [`~/${AGENTS}`]: { former: false, copies: 0, differing: 0 },
      },
    },
  },
  {
    name: "global-differing-copies",
    summary:
      "Global at v2.0.0 with Codex no longer detected: two of its three copies in ~/.agents/skills differ from the release, so Global reads Not updated.",
    atV2: async (s, { home, skills }) => {
      await s.deploy(null, skills);
      editCopies(home, AGENTS);
      removeCodexPresence(home);
    },
    expect: {
      status: "Not updated",
      folders: { [`~/${CLAUDE}`]: upToDate },
      unwritten: {
        [`~/${AGENTS}`]: {
          former: false,
          copies: 3,
          differing: EDITED.length,
        },
      },
    },
  },
  {
    name: "global-former-folder",
    summary:
      "Global at v2.0.0, in sync, with three copies left in the former Claude Code folder ~/.claude-work/skills.",
    atV2: async (s, { home, skills }) => {
      await s.deploy(null, skills);
      cpSync(join(home, CLAUDE), join(home, FORMER_FOLDER), {
        recursive: true,
      });
      recordFormerCopiesIn(globalLockfile(home), FORMER_ROOT);
    },
    expect: {
      status: "In sync",
      folders: { [`~/${CLAUDE}`]: upToDate, [`~/${AGENTS}`]: upToDate },
      unwritten: {
        [`~/${FORMER_FOLDER}`]: { former: true, copies: 3, differing: 0 },
      },
    },
  },
];

export const GLOBAL_SCENARIOS = [DEFAULT, ...ALTERNATIVES];

const isAlternative = (name) =>
  ALTERNATIVES.some((scenario) => scenario.name === name);

export const withoutGlobalAlternatives = (names) =>
  names.filter((name) => !isAlternative(name));

export function refuseSecondGlobalState(names) {
  const states = [
    ...new Set(
      names.filter(
        (name) =>
          name === NO_TOOLS_SCENARIO ||
          GLOBAL_SCENARIOS.some((scenario) => scenario.name === name),
      ),
    ),
  ];
  if (states.length > 1 && states.some(isAlternative))
    throw new Error(
      `${states.join(", ")} each set up Global: seed them in separate runs`,
    );
}
