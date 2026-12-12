import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { bandSummary } from "../ui/band-summary";
import {
  COLUMNS,
  EMPTY_SENTENCE,
  EMPTY_TITLE,
  FOLDER_HINT,
  FOLDER_LABEL,
  READY,
  REGISTER_TITLE,
  REPOS_NOT_READ,
  REPOSITORIES_FACT,
  registerMessage,
  repositoriesCounts,
  SCREEN,
  STATUS_READINGS,
  UNREGISTER_REPOSITORY,
  UNREGISTER_WHAT_STOPS,
  unregisterNotice,
  unregisterTitle,
  WRITE_PROMISE,
} from "./repositories-copy";

const refusal = (code: string, status = 400) =>
  new HttpError(status, "ignored", code);

const REGISTER_CODES = [
  "missing",
  "relative",
  "not-found",
  "not-a-directory",
  "central-inventory",
  "not-a-git-repo",
  "already-registered",
] as const;

const CATALOGUE: readonly CopyExample[] = [
  ["Screen", SCREEN],
  ["Register title", REGISTER_TITLE],
  ...Object.entries(COLUMNS).map(
    ([column, label]): CopyExample => [`Column · ${column}`, label],
  ),
  ["Folder field label", FOLDER_LABEL],
  ["Folder field hint", FOLDER_HINT],
  ["Empty title", EMPTY_TITLE],
  ["Empty sentence", EMPTY_SENTENCE],
  ...Object.entries(STATUS_READINGS).map(
    ([status, { word }]): CopyExample => [`Status · ${status}`, word],
  ),
  ["Repositories fact", REPOSITORIES_FACT],
  ["Ready", READY],
  ["Repositories not read", REPOS_NOT_READ],
  ...REGISTER_CODES.map(
    (code): CopyExample => [
      `Register refusal · ${code}`,
      registerMessage(refusal(code)),
    ],
  ),
  [
    "Register refusal · uncovered code",
    registerMessage(new HttpError(500, "Request failed with status 500.")),
  ],
  [
    "Register refusal · no answer",
    registerMessage(new TypeError("network down")),
  ],
  ["Write promise", WRITE_PROMISE],
  ["Unregister title", unregisterTitle("acme-web")],
  ["Unregister repository", UNREGISTER_REPOSITORY],
  ["Unregister what stops", UNREGISTER_WHAT_STOPS],
  [
    "Unregister failed · already unregistered",
    unregisterNotice(refusal("not-registered", 404)) ?? "",
  ],
  [
    "Unregister failed · other failure",
    unregisterNotice(new TypeError("network down")) ?? "",
  ],
];

describe("Repositories copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

describe("registerMessage", () => {
  it("keeps the server's own words for a request the server could not read", () => {
    const serverWords =
      "No path reached the server. Reload the page, then name the folder again.";
    expect(
      registerMessage(
        new HttpError(400, serverWords, "invalid-body", {
          detail: "The request carries a path: { path: string }.",
        }),
      ),
    ).toBe(serverWords);
  });

  it("never renders the wrapper's own status line for an uncovered code", () => {
    expect(
      registerMessage(new HttpError(500, "Request failed with status 500.")),
    ).toBe(registerMessage(new TypeError("network down")));
  });
});

describe("the screen's readings", () => {
  it("gives each reading its family and glyph", () => {
    expect(
      Object.fromEntries(
        Object.entries(STATUS_READINGS).map(([status, { family, glyph }]) => [
          status,
          { family, glyph },
        ]),
      ),
    ).toEqual({
      ready: { family: "good", glyph: "✓" },
      "folder-missing": { family: "failed", glyph: "✕" },
      "not-a-git-repo": { family: "attention", glyph: "⚠" },
    });
  });

  it("states the failed read as an error", () => {
    expect(REPOS_NOT_READ.level).toBe("error");
  });
});

describe("unregisterNotice", () => {
  it("states a repository already gone as info and any other failure as an error", () => {
    expect(unregisterNotice(refusal("not-registered", 404))?.level).toBe(
      "info",
    );
    expect(unregisterNotice(new TypeError("network down"))?.level).toBe(
      "error",
    );
  });
});

describe("repositoriesCounts", () => {
  it("counts Folder missing as failed, Not a Git repository and Behind as attention, worst first", () => {
    expect(
      repositoriesCounts(
        ["ready", "folder-missing", "not-a-git-repo", "not-a-git-repo"],
        3,
      ),
    ).toEqual([
      { word: "Folder missing", count: 1, family: "failed" },
      { word: "Not a Git repository", count: 2, family: "attention" },
      { word: "Behind", count: 3, family: "attention" },
    ]);
  });

  it("turns the dot red for a missing folder even when others are behind", () => {
    const now = new Date("2026-01-01T12:00:00Z");
    expect(
      bandSummary(
        {
          freshness: { readAt: [now.toISOString()], outcome: "fetched" },
          healthy: "Ready",
          counts: repositoriesCounts(["folder-missing"], 4),
        },
        now,
      ).family,
    ).toBe("failed");
  });

  it("names the band 2 fact Repositories", () => {
    expect(REPOSITORIES_FACT).toBe("Repositories");
  });
});
