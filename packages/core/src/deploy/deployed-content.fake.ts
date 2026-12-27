import { createHash } from "node:crypto";
import { InMemoryCopyTree } from "../filesystem/copy-tree-fs.fake";
import { skillTree } from "../skill-content/skill-content";
import type { DeployedContentState, DeployTarget } from "./deploy-skill";
import {
  deployTargetSubtrees,
  SUPPORTED_TOOLS,
  type SupportedTool,
} from "./deploy-tools";
import { DeployedContentAdapter } from "./deployed-content";
import { DeployedLocation } from "./deployed-location";

const FAKE_HOME = "/home/fake";

type ClassifyInput = Parameters<DeployedContentAdapter["classify"]>[0];

export function placedOnRead(
  content: DeployedContentAdapter,
  place: (target: DeployTarget, name: string) => boolean,
) {
  let placements = 0;
  let readAfter = 0;
  const placeCounted = (target: DeployTarget, name: string) => {
    if (place(target, name)) {
      placements += 1;
    }
  };
  return {
    place: placeCounted,
    readLockfile: (target: DeployTarget) => {
      readAfter = placements;
      return content.readLockfile(target);
    },
    classify: async (input: ClassifyInput) => {
      placeCounted(input.target, input.name);
      return content.classify(
        placements > readAfter
          ? { ...input, lockfile: await content.readLockfile(input.target) }
          : input,
      );
    },
  };
}

export const workingHarnessAt = (root: string | undefined) => ({
  resolveRoot: async () => root,
  git: {
    readWorkingSkillTrees: async () => null,
    readSkillTreeFiles: async () => null,
  },
});

const sha = (bytes: Buffer) =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

export type ToolCopyState =
  | "clean"
  | "diverged"
  | "unverifiable"
  | "hand-made"
  | "not-deployed"
  | "deleted";

export type CopyStates =
  | DeployedContentState
  | Partial<Record<SupportedTool, ToolCopyState>>;

export function inMemoryDeployedContent(
  options: {
    release?: (tag: string, name: string) => Record<string, string> | null;
    workingHarness?: string;
  } = {},
) {
  const tree = new InMemoryCopyTree();
  const lockfiles = new Map<string, Map<string, Record<string, string>>>();
  const malformed = new Set<string>();
  const listed = new Map<string, Map<string, string[]>>();

  const location = new DeployedLocation(
    { HOME: FAKE_HOME },
    (path) => path,
    "linux",
  );
  const treeRoot = (target: DeployTarget) => location.treeRoot(target);
  const lockfilePath = (target: DeployTarget) => location.lockfilePath(target);

  const content = new DeployedContentAdapter({
    location,
    fs: tree,
    ...(options.workingHarness === undefined
      ? {}
      : { workingHarness: workingHarnessAt(options.workingHarness) }),
    ...(options.release === undefined
      ? {}
      : {
          inventoryGit: {
            readSkillFilesAtTag: async (tag: string, name: string) => {
              const released = options.release?.(tag, name) ?? null;
              if (released === null) {
                throw new Error("release unreadable");
              }
              return skillTree(Object.entries(released));
            },
          },
        }),
  });

  const writeLockfile = (lockPath: string) => {
    if (malformed.has(lockPath)) {
      tree.write(lockPath, "dependencies: not-a-list\n");
      return;
    }
    const entries = lockfiles.get(lockPath) ?? new Map();
    const blocks = [...entries].map(([name, hashes]) =>
      [
        `  - virtual_path: .apm/skills/${name}`,
        "    package_type: claude_skill",
        "    resolved_ref: v0.5.1",
        ...((listed.get(lockPath)?.get(name) ?? []).length === 0
          ? []
          : [
              "    deployed_files:",
              ...Object.keys(hashes).map((rel) => `      - ${rel}`),
              ...(listed.get(lockPath)?.get(name) ?? []).map(
                (rel) => `      - ${rel}`,
              ),
            ]),
        ...(Object.keys(hashes).length === 0
          ? []
          : [
              "    deployed_file_hashes:",
              ...Object.entries(hashes).map(
                ([rel, hash]) => `      ${rel}: ${hash}`,
              ),
            ]),
        "    content_hash: sha256:opaque",
      ].join("\n"),
    );
    tree.write(
      lockPath,
      blocks.length === 0
        ? "dependencies: []\n"
        : ["dependencies:", ...blocks, ""].join("\n"),
    );
  };

  const setCopy = (
    target: DeployTarget,
    name: string,
    states: CopyStates,
    former: Readonly<Record<string, ToolCopyState>> = {},
  ) => {
    const root = treeRoot(target);
    const lockPath = lockfilePath(target);
    const entries =
      lockfiles.get(lockPath) ?? new Map<string, Record<string, string>>();
    lockfiles.set(lockPath, entries);
    malformed.delete(lockPath);
    const folder = (tool: SupportedTool) =>
      `${root}/${deployTargetSubtrees(name, location.toolRoots(target), [tool])[0]}`;
    for (const tool of SUPPORTED_TOOLS) {
      tree.remove(folder(tool));
    }
    const skillFile = (tool: SupportedTool) => `${folder(tool)}/SKILL.md`;

    if (states === "not-deployed") {
      entries.delete(name);
    } else if (states === "lockfile-malformed") {
      for (const tool of SUPPORTED_TOOLS) {
        tree.write(skillFile(tool), `${name}\n`);
      }
      malformed.add(lockPath);
    } else if (states === "unreadable") {
      tree.write(folder("claude"), "not a directory\n");
      entries.set(name, {});
    } else {
      const perTool: Record<SupportedTool, ToolCopyState> =
        typeof states === "string"
          ? {
              claude: toolState(states),
              codex: toolState(states),
            }
          : {
              claude: states.claude ?? "clean",
              codex: states.codex ?? "clean",
            };
      const places = [
        ...SUPPORTED_TOOLS.map((tool) => ({
          folder: folder(tool),
          state: perTool[tool],
        })),
        ...Object.entries(former).map(([formerRoot, state]) => ({
          folder: `${root}/${formerRoot}/skills/${name}`,
          state,
        })),
      ];
      for (const place of places) {
        tree.remove(place.folder);
        if (place.state !== "not-deployed") {
          tree.write(`${place.folder}/SKILL.md`, `${name}\n`);
        }
      }
      const recorded = Object.fromEntries(
        places
          .filter((place) =>
            ["clean", "diverged", "deleted"].includes(place.state),
          )
          .flatMap((place) =>
            tree
              .filePaths()
              .filter((abs) => abs.startsWith(`${place.folder}/`))
              .map((abs) => [
                abs.slice(root.length + 1),
                sha(tree.read(abs) ?? Buffer.alloc(0)),
              ]),
          ),
      );
      entries.set(name, recorded);
      const unhashed = places
        .filter((place) => place.state === "unverifiable")
        .flatMap((place) =>
          tree
            .filePaths()
            .filter((abs) => abs.startsWith(`${place.folder}/`))
            .map((abs) => abs.slice(root.length + 1)),
        );
      const lockListed = listed.get(lockPath) ?? new Map<string, string[]>();
      listed.set(lockPath, lockListed);
      if (unhashed.length > 0 && Object.keys(recorded).length > 0) {
        lockListed.set(name, unhashed);
      } else {
        lockListed.delete(name);
      }
      for (const place of places) {
        if (place.state === "diverged") {
          tree.write(`${place.folder}/SKILL.md`, `${name}, edited\n`);
        }
        if (place.state === "deleted") {
          tree.remove(place.folder);
        }
      }
    }
    writeLockfile(lockPath);
  };

  const editFile = (path: string, contents: string) =>
    tree.write(path, contents);

  const recordedHashes = (target: DeployTarget, name: string) => ({
    ...lockfiles.get(lockfilePath(target))?.get(name),
  });

  return {
    tree,
    content,
    setCopy,
    editFile,
    lockfilePath,
    treeRoot,
    recordedHashes,
  };
}

function toolState(state: DeployedContentState): ToolCopyState {
  switch (state) {
    case "diverged":
      return "diverged";
    case "unverifiable":
      return "unverifiable";
    case "hand-made":
      return "hand-made";
    case "not-deployed":
      return "not-deployed";
    default:
      return "clean";
  }
}

export function deployedCopies(
  copies: { target: DeployTarget; name: string; state: CopyStates }[],
) {
  const fake = inMemoryDeployedContent();
  for (const copy of copies) {
    fake.setCopy(copy.target, copy.name, copy.state);
  }
  return fake;
}

export function copiesIn(states: CopyStates | ((name: string) => CopyStates)) {
  const fake = inMemoryDeployedContent();
  const placed = new Set<string>();
  const place = (target: DeployTarget, name: string) => {
    const key = `${fake.treeRoot(target)}/${name}`;
    if (placed.has(key)) {
      return false;
    }
    placed.add(key);
    fake.setCopy(
      target,
      name,
      typeof states === "function" ? states(name) : states,
    );
    return true;
  };
  const onRead = placedOnRead(fake.content, place);
  return {
    ...fake,
    content: {
      readLockfile: onRead.readLockfile,
      classify: onRead.classify,
      contentDigest: (
        input: Parameters<typeof fake.content.contentDigest>[0],
      ) => {
        onRead.place(input.target, input.name);
        return fake.content.contentDigest(input);
      },
      linkedDestination: (
        input: Parameters<typeof fake.content.linkedDestination>[0],
      ) => fake.content.linkedDestination(input),
      handMadeFolders: (
        input: Parameters<typeof fake.content.handMadeFolders>[0],
      ) => {
        onRead.place(input.target, input.name);
        return fake.content.handMadeFolders(input);
      },
      heldInHarness: (
        input: Parameters<typeof fake.content.heldInHarness>[0],
      ) => fake.content.heldInHarness(input),
    },
  };
}
