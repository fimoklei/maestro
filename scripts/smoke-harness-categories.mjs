import { addToLatestRelease, FIXTURE_RELEASES } from "./fixture-harness.mjs";

export const HARNESS_CATEGORIES_SCENARIO = "harness-categories";

const LATEST = FIXTURE_RELEASES.at(-1);
const CATEGORIES = ["Review", "Writing"];

export const HARNESS_CATEGORIES_SUMMARY = `The Harness's ${LATEST} release lists ${CATEGORIES.length} categories, so Settings offers Copy Harness categories.`;

const HARNESS_CATEGORIES_FILES = {
  ".maestro/categories.yml": [
    "version: 1",
    `categories: [${CATEGORIES.join(", ")}]`,
    "assignments:",
    "  - { type: skill, name: code-review, category: Review }",
    "  - { type: skill, name: commit-message, category: Writing }",
    "  - { type: prompt, name: explain-code, category: Review }",
    "",
  ].join("\n"),
};

export function harnessCategoriesMismatch(read) {
  if (
    read?.kind === "listed" &&
    read.tag === LATEST &&
    read.count === CATEGORIES.length
  )
    return null;
  const got =
    read?.kind === "listed"
      ? `"listed" at ${read.tag} with ${read.count}`
      : `"${read?.kind ?? "nothing"}"`;
  return `scenario "${HARNESS_CATEGORIES_SCENARIO}": ${LATEST} expected to list ${CATEGORIES.length} Harness categories, got ${got}`;
}

export function releaseHarnessCategories(workDir) {
  return addToLatestRelease({ workDir, files: HARNESS_CATEGORIES_FILES });
}

export async function checkHarnessCategories(api) {
  const mismatch = harnessCategoriesMismatch(
    await api.get("/api/categories/harness"),
  );
  return mismatch === null ? [] : [mismatch];
}
