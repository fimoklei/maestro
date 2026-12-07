import {
  type HarnessPrimitiveType,
  type PrimitiveRef,
  primitiveKey,
} from "./harness-primitive";
import type {
  HarnessGitPort,
  HarnessMovementTrees,
} from "./read-harness-state";

export type ThreeWay = {
  base: string | null;
  shared: string | null;
  working: string | null;
};

export const isOwnChange = ({ base, shared, working }: ThreeWay): boolean =>
  working !== shared && working !== base;

export const isSharedChange = ({
  base,
  shared,
}: Pick<ThreeWay, "base" | "shared">): boolean => shared !== base;

export const threeWayOf = (
  trees: HarnessMovementTrees,
  atMergeBase: Record<string, string> | null,
  ref: PrimitiveRef,
): ThreeWay => ({
  base:
    atMergeBase === null
      ? (trees[ref.type].local[ref.name] ?? null)
      : (atMergeBase[primitiveKey(ref)] ?? null),
  shared: trees[ref.type].remote[ref.name] ?? null,
  working: trees[ref.type].working[ref.name] ?? null,
});

export type OwnChanges = { isOwnChange: (ref: PrimitiveRef) => boolean };

const heldByProposal = (
  trees: HarnessMovementTrees,
  { type, name }: { type: HarnessPrimitiveType; name: string },
): boolean => {
  const branch = trees[type].promote[name];
  return (
    branch !== undefined &&
    !branch.landed &&
    branch.tree === (trees[type].working[name] ?? null)
  );
};

export const ownChangesOf = (
  trees: HarnessMovementTrees | null,
  atMergeBase: Record<string, string> | null,
): OwnChanges => ({
  isOwnChange: (ref) =>
    trees === null ||
    (isOwnChange(threeWayOf(trees, atMergeBase, ref)) &&
      !heldByProposal(trees, ref)),
});

export type OwnChangeGit = Pick<
  HarnessGitPort,
  "readFacts" | "readMovementTrees" | "mergeBaseCommit" | "readPrimitives"
>;

export type CloneReading = OwnChanges & {
  trees: HarnessMovementTrees | null;
  mergeBase: string | null;
  atMergeBase: Record<string, string> | null;
};

export const readOwnChanges = async (
  git: OwnChangeGit,
  root: string,
): Promise<CloneReading> => {
  const facts = await git.readFacts(root).catch(() => null);
  return await readCloneAt(git, root, facts?.defaultBranchCommit ?? null);
};

export const readCloneAt = async (
  git: OwnChangeGit,
  root: string,
  head: string | null,
): Promise<CloneReading> => {
  const trees = await git.readMovementTrees(root).catch(() => null);
  const mergeBase =
    head === null
      ? null
      : await git.mergeBaseCommit(root, head).catch(() => null);
  const objects =
    mergeBase === null
      ? null
      : await git.readPrimitives(root, mergeBase).catch(() => null);
  const atMergeBase =
    objects === null
      ? null
      : Object.fromEntries(
          objects.map((object) => [primitiveKey(object), object.hash]),
        );
  return {
    trees,
    mergeBase,
    atMergeBase,
    ...ownChangesOf(trees, atMergeBase),
  };
};
