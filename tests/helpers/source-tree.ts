import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export function makeSourceTree(name: string): string {
  const root = mkdtempSync(join(tmpdir(), `maestro-${name}-`));
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}

export function plantIn(root: string, path: string, content: string): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}
