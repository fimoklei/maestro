import { execFileSync } from "node:child_process";

export function unprefixedHashes(lockfileText) {
  const files = [];
  let inHashes = false;
  for (const line of lockfileText.split("\n")) {
    if (/^ {2}deployed_file_hashes:/.test(line)) {
      inHashes = true;
      continue;
    }
    const entry = inHashes ? /^ {4}(\S.*?): (\S+)$/.exec(line) : null;
    if (entry === null) {
      inHashes = false;
      continue;
    }
    if (!entry[2].startsWith("sha256:")) files.push(entry[1]);
  }
  return files;
}

export function releaseMirrorProblem({ expected, mirrored }) {
  if (Object.keys(mirrored).length === 0)
    return (
      "the fixture Harness clone holds no releases under refs/maestro/tags: " +
      "the GIT_CONFIG_* redirect did not reach the cockpit's git, so its fetch " +
      "went to the empty GitHub name holder. Restart `pnpm smoke` and re-run."
    );
  for (const [tag, commit] of Object.entries(expected)) {
    if (mirrored[tag] !== commit)
      return `refs/maestro/tags/${tag} is ${mirrored[tag] ?? "missing"}, expected ${commit}`;
  }
  return null;
}

export function mirroredReleases(clone) {
  const out = execFileSync(
    "git",
    [
      "-C",
      clone,
      "for-each-ref",
      "--format=%(refname:lstrip=3) %(objectname)",
      "refs/maestro/tags",
    ],
    { encoding: "utf8" },
  ).trim();
  return Object.fromEntries(
    out === "" ? [] : out.split("\n").map((line) => line.split(" ")),
  );
}
