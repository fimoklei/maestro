import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export const isOnDisk = (root, path) => existsSync(join(root, path));

export function listedFiles(root) {
  return execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    {
      cwd: root,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    },
  )
    .toString()
    .split("\0")
    .filter((path) => path !== "" && !path.endsWith("/"));
}

export const repoFiles = (root) =>
  listedFiles(root).filter((path) => isOnDisk(root, path));
