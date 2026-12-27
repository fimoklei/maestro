import { readFileSync } from "node:fs";
import { join } from "node:path";

export function nodeVersionNotice(repoRoot) {
  const wanted = readFileSync(join(repoRoot, ".nvmrc"), "utf8")
    .trim()
    .replace(/^v/, "");
  const running = process.versions.node;
  if (running === wanted) return null;
  return `This run uses Node ${running}. The project uses Node ${wanted}, set in .nvmrc.`;
}
