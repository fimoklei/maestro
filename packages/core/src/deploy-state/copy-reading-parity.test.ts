import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { workingHarnessAt } from "../deploy/deployed-content.fake";
import { DEFAULT_GLOBAL_LAYOUT } from "../deploy/global-layout.fake";
import { InMemoryCopyTree } from "../filesystem/copy-tree-fs.fake";
import { DeployedContentAdapter, DeployedLocation } from "../index";
import {
  DeployStateReader,
  GlobalDeployStateReader,
} from "./deploy-state-reader";
import type { CopyKind } from "./reading-order";

const HOME = "/home";
const GLOBAL_ROOT = `${HOME}/.apm`;
const REPO = "/repo";
const HARNESS = "/harness";
const RELEASED = "tdd\n";
const EDITED = "tdd, edited\n";
const CLAUDE = ".claude/skills/tdd/SKILL.md";
const AGENTS = ".agents/skills/tdd/SKILL.md";

type Seed = {
  copies: Record<string, string>;
  recorded: string[];
  hashed: boolean;
  harness?: string;
};

const SEEDS = {
  "local-edits": {
    copies: { [CLAUDE]: EDITED, [AGENTS]: EDITED },
    recorded: [CLAUDE, AGENTS],
    hashed: true,
  },
  "edits-in-harness": {
    copies: { [CLAUDE]: EDITED, [AGENTS]: EDITED },
    recorded: [CLAUDE, AGENTS],
    hashed: true,
    harness: EDITED,
  },
  "hand-made-folder": {
    copies: { [CLAUDE]: RELEASED, [AGENTS]: "by hand\n" },
    recorded: [CLAUDE],
    hashed: true,
  },
  unverified: {
    copies: { [CLAUDE]: RELEASED, [AGENTS]: RELEASED },
    recorded: [CLAUDE, AGENTS],
    hashed: false,
  },
} satisfies Record<CopyKind, Seed>;

const sha = (text: string) =>
  `sha256:${createHash("sha256").update(text).digest("hex")}`;

function lockfile(seed: Seed): string {
  const files = seed.recorded.map((file) => `  - ${file}\n`).join("");
  const hashes = seed.hashed
    ? `  deployed_file_hashes:\n${seed.recorded
        .map((file) => `    ${file}: ${sha(RELEASED)}\n`)
        .join("")}`
    : "";
  return `lockfile_version: '1'\ndependencies:\n- repo_url: acme/harness\n  name: harness\n  host: github.com\n  resolved_commit: 4beb072048aa5952555e8a3941d3d1873abfe6e7\n  resolved_ref: v0.3.2\n  package_type: apm_package\n  deployed_files:\n${files}  skill_subset:\n  - tdd\n${hashes}`;
}

function seeded(seed: Seed, root: string, lockfilePath: string) {
  const tree = new InMemoryCopyTree();
  tree.write(lockfilePath, lockfile(seed));
  for (const [file, text] of Object.entries(seed.copies)) {
    tree.write(`${root}/${file}`, text);
  }
  if (seed.harness !== undefined) {
    tree.write(`${HARNESS}/.apm/skills/tdd/SKILL.md`, seed.harness);
  }
  const content = new DeployedContentAdapter({
    location: new DeployedLocation({ HOME }, (path) => path, "linux"),
    fs: tree,
    workingHarness: workingHarnessAt(
      seed.harness === undefined ? undefined : HARNESS,
    ),
  });
  return { fs: tree.fileSystem(), content };
}

async function repositoryCopy(seed: Seed) {
  const reader = new DeployStateReader({
    platform: "linux",
    ...seeded(seed, REPO, `${REPO}/apm.lock.yaml`),
  });
  const result = await reader.read(REPO);
  return result.ok ? result.primitives.map((each) => each.copy) : null;
}

async function globalCopy(seed: Seed) {
  const reader = new GlobalDeployStateReader({
    platform: "linux",
    ...seeded(seed, HOME, `${GLOBAL_ROOT}/apm.lock.yaml`),
    globalLayout: () => DEFAULT_GLOBAL_LAYOUT,
    toolPresence: { detectGlobalTools: async () => ["claude", "codex"] },
    treeRoot: () => HOME,
  });
  const result = await reader.readGlobal(GLOBAL_ROOT);
  return result.ok ? result.primitives.map((each) => each.copy) : null;
}

describe("a copy reading on a Repository and on Global", () => {
  it.each(Object.entries(SEEDS))("reads %s on both", async (kind, seed) => {
    expect(await repositoryCopy(seed)).toStrictEqual([kind]);
    expect(await globalCopy(seed)).toStrictEqual([kind]);
  });
});
