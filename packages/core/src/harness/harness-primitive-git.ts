import { access, lstat, rm } from "node:fs/promises";
import { join } from "../filesystem/path-form";
import { makeTempDir } from "../filesystem/temp-dir";
import { gitOptions, indexOptions } from "../git/non-interactive";
import { runGit, runGitText } from "../git/run-git-text";
import {
  type ProcessFailure,
  type ProcessOptions,
  runProcess,
  stdoutOf,
} from "../process/run-process";
import {
  HARNESS_PRIMITIVE_TYPES,
  type HarnessObject,
  type HarnessPrimitiveType,
  PROPOSAL_REFS,
  type PrimitiveRef,
  parseProposalBranch,
  primitiveDir,
  primitiveEntry,
  primitiveObject,
  primitivePath,
  primitivePathspec,
} from "./harness-primitive";
import { readBranchAuthorship, readCommitEmail } from "./proposal-branch-git";
import {
  type ListSubject,
  type ProposalSubject,
  subjectBranchLeaf,
  subjectKey,
  subjectObject,
  subjectPath,
  subjectPathspec,
} from "./proposal-subject";
import type { HarnessPromoteRef, ListProposalRefs } from "./read-harness-state";
import type { ReleasedContentReader } from "./released-content";

const run = async (file: string, args: string[], options: ProcessOptions) => ({
  stdout: stdoutOf(await runProcess(file, args, options)),
});

const NO_CONVERSION = ["-c", "core.autocrlf=false", "-c", "core.eol=lf"];

const UNQUOTED_NAMES = "-z";

const PROPOSAL_FORMAT = `%(refname:lstrip=${PROPOSAL_REFS.split("/").length})\t%(objectname)`;

export type PrimitiveObject = { hash: string; mode: string };

const ranAndRefused = (failure: ProcessFailure): boolean =>
  failure.failure === "failed" && failure.exitCode !== null;

const pathExists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

export const primitiveOnDisk = (
  root: string,
  ref: PrimitiveRef,
): Promise<boolean> =>
  lstat(join(root, primitivePath(ref))).then(
    () => true,
    () => false,
  );

export async function listWorkingPrimitives(
  root: string,
  content: Pick<ReleasedContentReader, "primitives">,
  platform: NodeJS.Platform,
): Promise<HarnessObject[] | null> {
  const dirs = HARNESS_PRIMITIVE_TYPES.map(primitiveDir);
  const present = (
    await Promise.all(
      dirs.map(async (dir) =>
        (await pathExists(join(root, dir))) ? [dir] : [],
      ),
    )
  ).flat();
  // Every other failure below must throw: read as "nothing on disk" it would
  // show the whole harness as locally deleted.
  if (present.length === 0) {
    return [];
  }
  const absent = dirs.filter((dir) => !present.includes(dir));

  const indexDir = await makeTempDir("maestro-harness-index-", platform);
  const options = indexOptions(join(indexDir, "index"));
  try {
    // Only an unborn HEAD fails here.
    await run("git", ["-C", root, "read-tree", "HEAD"], options).catch(
      () => {},
    );
    if (absent.length > 0) {
      await run(
        "git",
        [
          "-C",
          root,
          "rm",
          "-r",
          "-q",
          "--cached",
          "--ignore-unmatch",
          "--",
          ...absent,
        ],
        options,
      );
    }
    await run("git", ["-C", root, "add", "-A", "--", ...present], options);
    const { stdout } = await run("git", ["-C", root, "write-tree"], options);
    return await content.primitives(root, stdout.trim());
  } finally {
    await rm(indexDir, { recursive: true, force: true });
  }
}

export async function readWorkingDifferences(
  root: string,
  refs: readonly PrimitiveRef[],
  commit: string,
  platform: NodeJS.Platform,
): Promise<string[] | null> {
  const onDisk = await Promise.all(
    refs.map((ref) => primitiveOnDisk(root, ref)),
  );
  const present = refs.filter((_, at) => onDisk[at]).map(primitivePathspec);
  const absent = refs.filter((_, at) => !onDisk[at]).map(primitivePathspec);

  const indexDir = await makeTempDir("maestro-harness-index-", platform);
  const options = indexOptions(join(indexDir, "index"));
  try {
    await run("git", ["-C", root, "read-tree", "HEAD"], options).catch(
      () => {},
    );
    if (absent.length > 0) {
      await run(
        "git",
        [
          "-C",
          root,
          "rm",
          "-r",
          "-q",
          "--cached",
          "--ignore-unmatch",
          "--",
          ...absent,
        ],
        options,
      );
    }
    if (present.length > 0) {
      await run("git", ["-C", root, "add", "-A", "--", ...present], options);
    }
    const { stdout } = await run(
      "git",
      [
        "-C",
        root,
        "diff",
        "--cached",
        UNQUOTED_NAMES,
        "--name-only",
        "--no-renames",
        "--diff-filter=AMT",
        `${commit}^{commit}`,
        "--",
        ...refs.map(primitivePathspec),
      ],
      options,
    );
    return stdout
      .split("\0")
      .filter((path) => path !== "")
      .sort();
  } catch {
    return null;
  } finally {
    await rm(indexDir, { recursive: true, force: true });
  }
}

export async function hashWorkingPrimitive(
  root: string,
  ref: PrimitiveRef,
  indexDir: string,
  content: Pick<ReleasedContentReader, "object">,
): Promise<PrimitiveObject> {
  const path = primitivePath(ref);
  const options = indexOptions(join(indexDir, "working"));
  await run("git", ["-C", root, "read-tree", "HEAD"], options).catch(() => {});
  await run("git", ["-C", root, "add", "-A", "--", path], options);
  const { stdout: tree } = await run(
    "git",
    ["-C", root, "write-tree"],
    options,
  );
  const object = (await content.object(root, tree.trim(), ref))?.object ?? null;
  if (object === null) {
    throw new Error("primitive not in the working tree");
  }
  return object;
}

export type SubjectChange = {
  subject: ProposalSubject;
  object: PrimitiveObject | null;
};

export async function commitSubjectsOnto(
  root: string,
  changes: readonly SubjectChange[],
  {
    treeBase,
    parents,
    indexDir,
    message,
  }: {
    treeBase: string;
    parents: readonly string[];
    indexDir: string;
    message: string;
  },
): Promise<string> {
  const options = indexOptions(join(indexDir, "promote"));
  await run("git", ["-C", root, "read-tree", treeBase], options);
  for (const change of changes) {
    const path = subjectPath(change.subject);
    await run(
      "git",
      [
        "-C",
        root,
        "rm",
        "-r",
        "-f",
        "-q",
        "--cached",
        "--ignore-unmatch",
        "--",
        path,
      ],
      options,
    );
    if (change.object !== null) {
      const add =
        subjectObject(change.subject) === "tree"
          ? ["read-tree", `--prefix=${path}/`, change.object.hash]
          : [
              "update-index",
              "--add",
              "--cacheinfo",
              `${change.object.mode},${change.object.hash},${path}`,
            ];
      await run("git", ["-C", root, ...add], options);
    }
  }
  const { stdout: tree } = await run(
    "git",
    ["-C", root, "write-tree"],
    options,
  );
  // No author, no signing flag: the author's own git config applies (#574).
  const { stdout: commit } = await run(
    "git",
    [
      "-C",
      root,
      "commit-tree",
      tree.trim(),
      ...parents.flatMap((parent) => ["-p", parent]),
      "-m",
      message,
    ],
    options,
  );
  return commit.trim();
}

const emptyByType = <T>(): Record<HarnessPrimitiveType, Record<string, T>> => ({
  skill: {},
  prompt: {},
});

const hasLanded = async (
  root: string,
  content: Pick<ReleasedContentReader, "objectIdsAt">,
  ref: ProposalSubject,
  tip: string,
  tree: string | null,
  base: string,
): Promise<boolean> => {
  const onBase = await runGit(root, ["merge-base", "--is-ancestor", tip, base]);
  if (onBase.ok) {
    return true;
  }
  const commits = await runGitText(root, [
    "rev-list",
    "--full-history",
    `${tip}..${base}`,
    "--",
    subjectPathspec(ref),
  ]);
  if (commits === null) {
    return false;
  }
  const ids = await content.objectIdsAt(root, commits.split("\n"), ref);
  return ids?.includes(tree) ?? false;
};

export async function readProposalRefs(
  root: string,
  content: ReleasedContentReader,
  base: string,
): Promise<Record<HarnessPrimitiveType, Record<string, HarnessPromoteRef>>> {
  const refs = emptyByType<HarnessPromoteRef>();
  const listing = await runGitText(root, [
    "for-each-ref",
    `--format=${PROPOSAL_FORMAT}`,
    PROPOSAL_REFS,
  ]);
  if (listing === null) {
    return refs;
  }
  const email = await readCommitEmail(root);
  await Promise.all(
    listing.split("\n").map(async (line) => {
      const [leaf = "", commit = ""] = line.split("\t");
      const ref = parseProposalBranch(leaf);
      if (ref === null) {
        return;
      }
      const tree =
        (await content.object(root, commit, ref))?.object?.hash ?? null;
      refs[ref.type][ref.name] = {
        tree,
        commit: commit || null,
        authorship: await readBranchAuthorship(root, ref, base, email),
        landed: await hasLanded(root, content, ref, commit, tree, base),
      };
    }),
  );
  return refs;
}

export async function readListProposal(
  root: string,
  content: ReleasedContentReader,
  subject: ListSubject,
  base: string,
): Promise<ListProposalRefs | null> {
  const remote = await content.object(root, base, subject);
  if (remote === null) {
    return null;
  }
  const branch = `${PROPOSAL_REFS}/${subjectBranchLeaf(subject)}`;
  const tip = await runGit(root, [
    "rev-parse",
    "--verify",
    "--quiet",
    `${branch}^{commit}`,
  ]);
  if (!tip.ok) {
    return { remote: remote.object?.hash ?? null, promote: null };
  }
  const tree =
    (await content.object(root, tip.stdout, subject))?.object ?? null;
  return {
    remote: remote.object?.hash ?? null,
    promote: {
      tree: tree?.hash ?? null,
      commit: tip.stdout,
      authorship: await readBranchAuthorship(
        root,
        subject,
        base,
        await readCommitEmail(root),
      ),
      landed: await hasLanded(
        root,
        content,
        subject,
        tip.stdout,
        tree?.hash ?? null,
        base,
      ),
    },
  };
}

export async function readAuthors(
  root: string,
  ref: string,
  refs: ProposalSubject[],
): Promise<Record<string, string | null>> {
  const authors = await Promise.all(
    refs.map(async (each) => [
      subjectKey(each),
      await runGitText(root, [
        "log",
        "-1",
        "--format=%an",
        ref,
        "--",
        subjectPathspec(each),
      ]),
    ]),
  );
  return Object.fromEntries(authors);
}

// Exit 1 is a staged difference; anything but 0 or 1, a killed run included, is no answer (#888).
export async function readStagedDifference(
  root: string,
  ref: PrimitiveRef,
): Promise<boolean | null> {
  const outcome = await runProcess(
    "git",
    [
      "-C",
      root,
      "diff-index",
      "--cached",
      "--quiet",
      "HEAD",
      "--",
      primitivePath(ref),
    ],
    gitOptions(),
  );
  if (outcome.ok) {
    return false;
  }
  return outcome.failure === "failed" && outcome.exitCode === 1 ? true : null;
}

// Writes the primitive into `into` under its own folder or file name. A
// throwaway index, so nothing the author staged moves (#888).
export async function writePrimitiveInto(
  root: string,
  ref: PrimitiveRef,
  commit: string,
  into: string,
  content: Pick<ReleasedContentReader, "object">,
  platform: NodeJS.Platform,
): Promise<"written" | "missing" | "failed"> {
  const indexDir = await makeTempDir("maestro-harness-restore-", platform);
  const options = indexOptions(join(indexDir, "index"));
  const path = primitivePath(ref);
  try {
    if (primitiveObject(ref.type) === "tree") {
      const read = await runProcess(
        "git",
        [
          "-C",
          root,
          "read-tree",
          `--prefix=${primitiveEntry(ref)}/`,
          `${commit}:${path}`,
        ],
        options,
      );
      if (!read.ok) {
        return ranAndRefused(read) ? "missing" : "failed";
      }
    } else {
      const read = await content.object(root, commit, ref);
      if (read === null) {
        return "failed";
      }
      const { object } = read;
      if (object === null) {
        return "missing";
      }
      await run(
        "git",
        [
          "-C",
          root,
          "update-index",
          "--add",
          "--cacheinfo",
          `${object.mode},${object.hash},${primitiveEntry(ref)}`,
        ],
        options,
      );
    }
    await run(
      "git",
      [
        "-C",
        root,
        ...NO_CONVERSION,
        "checkout-index",
        "-a",
        "-f",
        `--prefix=${into}/`,
      ],
      options,
    );
    return "written";
  } catch {
    return "failed";
  } finally {
    await rm(indexDir, { recursive: true, force: true });
  }
}
