import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function gitPaths(root, args) {
  return execFileSync("git", [...args, "-z"], {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  })
    .toString()
    .split("\0")
    .filter(Boolean);
}

export function filesWithoutLf(root) {
  return gitPaths(root, ["ls-files", "--eol"])
    .filter((entry) => /^\S+\s+w\/(?:crlf|mixed)\s/.test(entry))
    .map((entry) => entry.slice(entry.indexOf("\t") + 1));
}

function recordUnchangedFiles(root) {
  const edited = new Set(gitPaths(root, ["diff", "--name-only"]));
  const touched = gitPaths(root, ["diff-files", "--name-only"]);
  execFileSync("git", ["update-index", "-z", "--stdin"], {
    cwd: root,
    input: touched.filter((path) => !edited.has(path)).join("\0"),
  });
}

export function convertToLf(root) {
  const paths = filesWithoutLf(root);
  try {
    for (const path of paths) {
      const file = join(root, path);
      const text = readFileSync(file, "latin1");
      writeFileSync(file, text.replaceAll("\r\n", "\n"), "latin1");
    }
  } finally {
    recordUnchangedFiles(root);
  }
  return paths;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const fix = args.includes("--fix");
  const root = resolve(
    args.find((arg) => arg !== "--fix") ??
      join(dirname(fileURLToPath(import.meta.url)), ".."),
  );
  if (fix) {
    console.log(`line-endings: ${convertToLf(root).length} files now have LF`);
  } else {
    const paths = filesWithoutLf(root);
    for (const path of paths) console.log(path);
    if (paths.length > 0) {
      console.error(
        `line-endings: ${paths.length} files have CRLF. Run: pnpm line-endings --fix`,
      );
      process.exitCode = 1;
    }
  }
}
