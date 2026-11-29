import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";

import { shaped } from "./lib/shape.mjs";

const FIXTURES = "tests/fixtures/";
const MESSAGE = "test: refresh the apm fixtures on the ceiling apm";

const MUTATION = `mutation ($input: CreateCommitOnBranchInput!) {
  createCommitOnBranch(input: $input) { commit { oid } }
}`;

export function fileChanges(staged, read) {
  const entries = staged
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [status = "", path = ""] = line.split("\t");
      if (!path.startsWith(FIXTURES)) throw new Error(`not a fixture: ${path}`);
      return { status, path };
    });
  if (entries.length === 0) return null;
  return {
    additions: entries
      .filter(({ status }) => status !== "D")
      .map(({ path }) => ({ path, contents: read(path) })),
    deletions: entries
      .filter(({ status }) => status === "D")
      .map(({ path }) => ({ path })),
  };
}

const CommitAnswer = z.object({
  data: z.object({
    createCommitOnBranch: z.object({ commit: z.object({ oid: z.string() }) }),
  }),
});

export const committedOid = (answer) =>
  shaped(CommitAnswer, answer, "commit answer").data.createCommitOnBranch.commit
    .oid;

const required = (name) => {
  const value = process.env[name];
  if (!value) {
    console.error(`apm-fixture-commit: ${name} is not set`);
    process.exit(2);
  }
  return value;
};

function main() {
  const [target] = process.argv.slice(2);
  if (!target) {
    console.error("usage: apm-fixture-commit.mjs <target-repo-root>");
    process.exit(2);
  }
  const root = resolve(target);
  const git = (args) =>
    execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
  git(["add", "--", FIXTURES]);
  const changes = fileChanges(
    git(["diff", "--cached", "--name-status", "--no-renames", "--", FIXTURES]),
    (path) => readFileSync(join(root, path)).toString("base64"),
  );
  const output = required("GITHUB_OUTPUT");
  if (changes === null) {
    console.log("fixtures unchanged: no commit");
    appendFileSync(output, "committed=false\n");
    return;
  }
  const input = {
    branch: {
      repositoryNameWithOwner: required("GITHUB_REPOSITORY"),
      branchName: required("HEAD_REF"),
    },
    expectedHeadOid: required("HEAD_SHA"),
    message: { headline: MESSAGE },
    fileChanges: changes,
  };
  const oid = committedOid(
    JSON.parse(
      execFileSync("gh", ["api", "graphql", "--input", "-"], {
        encoding: "utf8",
        input: JSON.stringify({ query: MUTATION, variables: { input } }),
      }),
    ),
  );
  console.log(`committed: ${oid}`);
  appendFileSync(output, "committed=true\n");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
