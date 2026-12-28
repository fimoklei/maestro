import { execFile } from "node:child_process";
import {
  cp,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { inspect, promisify } from "node:util";
import { afterAll } from "vitest";
import { removeGitTempTree } from "./git-fixture";

const run = promisify(execFile);

const escaped = (path: string) => path.replaceAll("\\", "\\\\");
const withSlashes = (path: string) => path.replaceAll("\\", "/");

async function pathSpellings(base: string) {
  const real = await realpath(base);
  return {
    escaped: escaped(base),
    slashes: withSlashes(base),
    realEscaped: escaped(real),
    realSlashes: withSlashes(real),
  };
}

type PathSpellings = Awaited<ReturnType<typeof pathSpellings>>;

async function filesNamed(name: string, base: string): Promise<string[]> {
  const entries = await readdir(base, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.name === name && entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

const copyTree = (from: string, to: string) =>
  cp(from, to, {
    recursive: true,
    preserveTimestamps: true,
    verbatimSymlinks: true,
  });

async function pointConfigsAt(
  from: PathSpellings,
  base: string,
): Promise<void> {
  const to = await pathSpellings(base);
  for (const config of await filesNamed("config", base)) {
    const text = await readFile(config, "utf8");
    await writeFile(
      config,
      text
        .replaceAll(from.escaped, to.escaped)
        .replaceAll(from.slashes, to.slashes)
        .replaceAll(from.realEscaped, to.realEscaped)
        .replaceAll(from.realSlashes, to.realSlashes),
      "utf8",
    );
  }
}

async function refreshIndexes(base: string): Promise<void> {
  for (const index of await filesNamed("index", base)) {
    const gitFolder = dirname(index);
    if (basename(gitFolder) !== ".git") continue;
    await run("git", ["update-index", "-q", "--refresh"], {
      cwd: dirname(gitFolder),
    });
  }
}

async function emptyFolder(base: string): Promise<void> {
  for (const entry of await readdir(base)) {
    await removeGitTempTree(join(base, entry));
  }
}

function refusePaths(facts: unknown, builtAt: PathSpellings): void {
  const text = inspect(facts, {
    depth: null,
    maxArrayLength: null,
    maxStringLength: null,
  });
  if (Object.values(builtAt).some((path) => text.includes(path))) {
    throw new Error(
      "The build returned a path of the tree it built. The next test gets a copy elsewhere, so take the path from its own base.",
    );
  }
}

export function preparedTree<Built = void>() {
  let kept: { copy: string; builtAt: PathSpellings; facts: Built } | null =
    null;

  afterAll(async () => {
    if (kept !== null) await removeGitTempTree(kept.copy);
  });

  return async (base: string, build: () => Promise<Built>): Promise<Built> => {
    if (kept !== null) {
      await emptyFolder(base);
      await copyTree(kept.copy, base);
      await pointConfigsAt(kept.builtAt, base);
      await refreshIndexes(base);
      return structuredClone(kept.facts);
    }
    const facts = await build();
    const builtAt = await pathSpellings(base);
    refusePaths(facts, builtAt);
    const copy = await mkdtemp(join(tmpdir(), "maestro-prepared-"));
    await copyTree(base, copy);
    kept = { copy, builtAt, facts };
    return structuredClone(facts);
  };
}
