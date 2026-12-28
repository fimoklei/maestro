import {
  cp,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect } from "node:util";
import { afterAll } from "vitest";
import { removeGitTempTree } from "./git-fixture";

async function spellings(base: string): Promise<string[]> {
  return [base, await realpath(base)].flatMap((path) => [
    path.replaceAll("\\", "\\\\"),
    path.replaceAll("\\", "/"),
  ]);
}

const copyTree = (from: string, to: string) =>
  cp(from, to, {
    recursive: true,
    preserveTimestamps: true,
    verbatimSymlinks: true,
  });

async function pointConfigsAt(from: string[], base: string): Promise<void> {
  const to = await spellings(base);
  const entries = await readdir(base, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (entry.name !== "config" || !entry.isFile()) continue;
    const config = join(entry.parentPath, entry.name);
    const text = await readFile(config, "utf8");
    await writeFile(
      config,
      from.reduce((now, old, at) => now.replaceAll(old, to[at] ?? old), text),
      "utf8",
    );
  }
}

async function empty(base: string): Promise<void> {
  for (const entry of await readdir(base)) {
    await removeGitTempTree(join(base, entry));
  }
}

function refusePaths(facts: unknown, builtAt: string[]): void {
  const text = inspect(facts, {
    depth: null,
    maxArrayLength: null,
    maxStringLength: null,
  });
  if (builtAt.some((path) => text.includes(path))) {
    throw new Error(
      "The build returned a path of the tree it built. The next test gets a copy elsewhere, so take the path from its own base.",
    );
  }
}

export function preparedTree<Built = void>() {
  let kept: { copy: string; builtAt: string[]; facts: Built } | null = null;

  afterAll(async () => {
    if (kept !== null) await removeGitTempTree(kept.copy);
  });

  return async (base: string, build: () => Promise<Built>): Promise<Built> => {
    if (kept !== null) {
      await empty(base);
      await copyTree(kept.copy, base);
      await pointConfigsAt(kept.builtAt, base);
      return structuredClone(kept.facts);
    }
    const facts = await build();
    const builtAt = await spellings(base);
    refusePaths(facts, builtAt);
    const copy = await mkdtemp(join(tmpdir(), "maestro-prepared-"));
    await copyTree(base, copy);
    kept = { copy, builtAt, facts };
    return structuredClone(facts);
  };
}
