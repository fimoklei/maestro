import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isOnDisk, listedFiles } from "./repo-files.mjs";

export function sourceFiles(root, { under, match }) {
  const uniqueFiles = new Set(listedFiles(root));
  return [...uniqueFiles]
    .filter(
      (file) =>
        under.some((dir) => file.startsWith(`${dir}/`)) &&
        match(file) &&
        isOnDisk(root, file),
    )
    .sort((a, b) => a.localeCompare(b))
    .map((file) => ({ file, text: readFileSync(join(root, file), "utf8") }));
}
