import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { BaseSequencer } from "vitest/node";

const GIT_LANE = "git";
const secondsByFile = JSON.parse(
  readFileSync(
    new URL("../../tests/git/file-times.json", import.meta.url),
    "utf8",
  ),
);
const sortedSeconds = Object.values(secondsByFile).sort((a, b) => a - b);
const fallbackSeconds =
  sortedSeconds[Math.floor(sortedSeconds.length / 2)] ?? 1;

const secondsOf = (name) => secondsByFile[name] ?? fallbackSeconds;

const isGitLane = (files) =>
  files.every(({ project }) => project.name === GIT_LANE);

const byName = (a, b) => (a.name < b.name ? -1 : 1);

function splitByTime(files, count) {
  const named = files.map((file) => ({ file, name: basename(file.moduleId) }));
  const known = named
    .filter(({ name }) => name in secondsByFile)
    .sort(
      (a, b) => secondsByFile[b.name] - secondsByFile[a.name] || byName(a, b),
    );
  const unknown = named
    .filter(({ name }) => !(name in secondsByFile))
    .sort(byName);

  const shards = Array.from({ length: count }, () => ({ total: 0, files: [] }));
  for (const { file, name } of [...known, ...unknown]) {
    const lightest = shards.reduce((least, shard) =>
      shard.total < least.total ? shard : least,
    );
    lightest.total += secondsOf(name);
    lightest.files.push(file);
  }
  return shards.map((shard) => shard.files);
}

export class TimedShardSequencer extends BaseSequencer {
  async shard(files) {
    if (!isGitLane(files)) return super.shard(files);
    const { index, count } = this.ctx.config.shard;
    return splitByTime(files, count)[index - 1] ?? [];
  }

  async sort(files) {
    const sorted = await super.sort(files);
    if (!isGitLane(files)) return sorted;
    return sorted.toSorted(
      (a, b) =>
        secondsOf(basename(b.moduleId)) - secondsOf(basename(a.moduleId)),
    );
  }
}
