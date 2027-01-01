import { createHash } from "node:crypto";
import {
  appendFileSync,
  cpSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, posix, relative, sep } from "node:path";

export function forgetRecordedHashes(lockfilePath, skill) {
  const recorded = new RegExp(`^ {4}\\S+/skills/${skill}/\\S*: sha256:`);
  const text = readFileSync(lockfilePath, "utf8");
  writeFileSync(
    lockfilePath,
    text
      .split("\n")
      .filter((line) => !recorded.test(line))
      .join("\n"),
  );
}

export function editCopyByHand(skillDir) {
  appendFileSync(
    join(skillDir, "SKILL.md"),
    "\nA line edited by hand after the deploy.\n",
  );
}

export function recordHashes(lockfileText, hashes) {
  const lines = lockfileText.split("\n");
  for (const [file, hash] of Object.entries(hashes)) {
    const at = lines.findIndex((line) => line.startsWith(`    ${file}: `));
    if (at === -1) throw new Error(`the lockfile records no hash for ${file}`);
    lines[at] = `    ${file}: ${hash}`;
  }
  return lines.join("\n");
}

const fileHash = (path) =>
  `sha256:${createHash("sha256").update(readFileSync(path)).digest("hex")}`;

export function putOlderCopy({
  root,
  lockfilePath,
  releaseTree,
  copyDir,
  skill,
}) {
  const copy = join(root, copyDir, skill);
  rmSync(copy, { recursive: true, force: true });
  cpSync(join(releaseTree, ".apm", "skills", skill), copy, { recursive: true });
  const hashes = Object.fromEntries(
    readdirSync(copy, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = join(entry.parentPath, entry.name);
        const recorded = relative(root, path).split(sep).join(posix.sep);
        return [recorded, fileHash(path)];
      }),
  );
  writeFileSync(
    lockfilePath,
    recordHashes(readFileSync(lockfilePath, "utf8"), hashes),
  );
}

export function forgetRecordedFolder(repo, folder) {
  const lockfilePath = join(repo, "apm.lock.yaml");
  const rows = readFileSync(lockfilePath, "utf8").split(/\n(?=- kind: )/);
  writeFileSync(
    lockfilePath,
    rows
      .filter((row) => !row.includes(`value: ${folder}`))
      .join("\n")
      .split("\n")
      .filter((line) => !line.includes(folder))
      .join("\n"),
  );
}

export function recordFormerCopies(lockfileText, formerRoot) {
  const moved = (text) => text.replaceAll(".claude/", `${formerRoot}/`);
  const at = lockfileText.indexOf("deployments:\n");
  if (at === -1) throw new Error("the lockfile records no deployments");
  const files = lockfileText
    .slice(0, at)
    .split("\n")
    .flatMap((line) =>
      /^(?: {2}- | {4})\.claude\/skills\//.test(line)
        ? [line, moved(line)]
        : [line],
    )
    .join("\n");
  const [heading, ...rows] = lockfileText.slice(at).split(/^(?=- kind: )/m);
  return [
    files,
    heading,
    ...rows.flatMap((row) =>
      row.includes("value: .claude/skills/") ? [row, moved(row)] : [row],
    ),
  ].join("");
}

export function recordFormerCopiesIn(lockfilePath, formerRoot) {
  writeFileSync(
    lockfilePath,
    recordFormerCopies(readFileSync(lockfilePath, "utf8"), formerRoot),
  );
}
