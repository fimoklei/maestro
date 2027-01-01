import type { CategoriesProposalError } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  ADDED_TO_HARNESS,
  ADDED_TO_PULL_REQUEST,
  COMPARED_WITH_NEXT_RELEASE,
  COMPARING,
  CREATE_PULL_REQUEST_BODY,
  comparedWithPullRequest,
  comparingWithPullRequest,
  createAfterCloseBody,
  DELETED_FROM_HARNESS,
  DELETED_FROM_PULL_REQUEST,
  groupLegend,
  itemsCounted,
  MOVED_TO_ANOTHER_CATEGORY,
  NEXT_RELEASE_UNREADABLE,
  PULL_REQUEST_LABEL,
  PULL_REQUEST_NOT_OPENED,
  PULL_REQUEST_ROW,
  pullRequestDeletes,
  pullRequestName,
  pullRequestNotice,
  pullRequestPreviewNotice,
  pullRequestRow,
  pullRequestUnreadable,
  SAME_AS_NEXT_RELEASE,
  sameAsPullRequest,
  updatePullRequestBody,
  updatePullRequestTitle,
  VIEW_ON_HARNESS,
} from "./pull-request-copy";

const PULL = "https://github.com/acme/harness/pull";

type Row = Parameters<typeof pullRequestRow>[0];

const OWN_LISTS = ["same", "differs", "empty", "over-limits"] as const;

const ROWS: readonly [string, Row][] = [
  ["first read running", { state: "reading", listEmpty: false }],
  ["first read running · empty list", { state: "reading", listEmpty: true }],
  ["start", { state: "start" }],
  ["empty list", { state: "empty" }],
  ["list over the limits", { state: "over-limits" }],
  ["Harness or GitHub unread", { state: "unread" }],
  ["no usable origin", { state: "no-usable-origin" }],
  [
    "another contributor's pull request open",
    {
      state: "waiting-on-other",
      author: "mira",
      number: 46,
      url: `${PULL}/46`,
    },
  ],
  [
    "pull request missing · list ready",
    { state: "pull-request-missing", list: "ready" },
  ],
  [
    "pull request missing · empty list",
    { state: "pull-request-missing", list: "empty" },
  ],
  [
    "merged, not released · list ready",
    {
      state: "merged-not-released",
      number: 45,
      url: `${PULL}/45`,
      list: "ready",
    },
  ],
  [
    "merged, not released · list over the limits",
    {
      state: "merged-not-released",
      number: 45,
      url: `${PULL}/45`,
      list: "over-limits",
    },
  ],
  [
    "closed · by the operator",
    {
      state: "closed",
      number: 45,
      url: `${PULL}/45`,
      byOther: false,
      author: "me",
      list: "ready",
    },
  ],
  [
    "closed · by another contributor",
    {
      state: "closed",
      number: 45,
      url: `${PULL}/45`,
      byOther: true,
      author: "mira",
      list: "ready",
    },
  ],
  ...(["waiting-for-review", "changes-requested"] as const).flatMap((status) =>
    OWN_LISTS.map((list): [string, Row] => [
      `own pull request open · ${status} · list ${list}`,
      { state: "own-open", status, number: 45, url: `${PULL}/45`, list },
    ]),
  ),
];

const CODES: readonly CategoriesProposalError[] = [
  "not-configured",
  "categories-unreadable",
  "no-usable-origin",
  "no-answer",
  "list-empty",
  "list-too-large",
  "list-unchanged",
  "proposed-by-other",
  "request-unchanged",
  "proposal-changed",
  "push-elsewhere",
  "git-identity-missing",
  "promote-failed",
  "push-failed-after-delete",
  "promote-in-progress",
];

const MODES = [
  ["create", null],
  ["update", 45],
] as const;

const CATALOGUE: readonly CopyExample[] = [
  ["Row", PULL_REQUEST_ROW],
  ["View on Harness", VIEW_ON_HARNESS],
  ["Pull request name", pullRequestName(45)],
  ...Object.entries(PULL_REQUEST_LABEL).map(
    ([mode, label]): CopyExample => [`Control · ${mode}`, label],
  ),
  ...ROWS.flatMap(([variant, row]): CopyExample[] => {
    const { sentence, blocked } = pullRequestRow(row);
    return [
      ...(sentence === null
        ? []
        : [[`Row sentence · ${variant}`, sentence] as CopyExample]),
      ...(blocked?.statedIn === "tooltip"
        ? [[`Row blocked · ${variant}`, blocked.cause] as CopyExample]
        : []),
    ];
  }),
  ["Create pull request body", CREATE_PULL_REQUEST_BODY],
  [
    "Create pull request body · after a close · branch deleted",
    createAfterCloseBody(45, true),
  ],
  [
    "Create pull request body · after a close · branch kept",
    createAfterCloseBody(45, false),
  ],
  ["Comparing with the next release", COMPARING],
  ["Compared with the next release", COMPARED_WITH_NEXT_RELEASE],
  ["Added to the Harness", ADDED_TO_HARNESS],
  ["Deleted from the Harness", DELETED_FROM_HARNESS],
  ["Moved to another category", MOVED_TO_ANOTHER_CATEGORY],
  ["Group legend", groupLegend(ADDED_TO_HARNESS, 2)],
  ["Update pull request title", updatePullRequestTitle(45)],
  ["Update pull request body", updatePullRequestBody(45)],
  ["Comparing with the pull request", comparingWithPullRequest(45)],
  ["Compared with the pull request", comparedWithPullRequest(45)],
  ["Added to the pull request", ADDED_TO_PULL_REQUEST],
  ["Deleted from the pull request", DELETED_FROM_PULL_REQUEST],
  ["Same as the pull request", sameAsPullRequest(45)],
  ["Pull request unreadable", pullRequestUnreadable(45)],
  ["Items counted · skills and prompts", itemsCounted(3, 2) ?? ""],
  ["Items counted · one skill", itemsCounted(1, 0) ?? ""],
  [
    "Merging deletes · several categories with items",
    pullRequestDeletes([
      { name: "Debugging", skills: 1, prompts: 2 },
      { name: "Release", skills: 1, prompts: 0 },
      { name: "Review", skills: 1, prompts: 0 },
      { name: "Writing", skills: 0, prompts: 0 },
    ]),
  ],
  [
    "Merging deletes · one category with one item",
    pullRequestDeletes([{ name: "Release", skills: 1, prompts: 0 }]),
  ],
  [
    "Merging deletes · one empty category",
    pullRequestDeletes([{ name: "Writing", skills: 0, prompts: 0 }]),
  ],
  ["Same as the next release", SAME_AS_NEXT_RELEASE],
  ["Next release unreadable", NEXT_RELEASE_UNREADABLE],
  ["Pull request not opened", PULL_REQUEST_NOT_OPENED],
  ...MODES.flatMap(([mode, update]): CopyExample[] => [
    ...CODES.map(
      (code): CopyExample => [
        `Refusal · ${mode} · ${code}`,
        pullRequestNotice(new HttpError(409, "", code), update, null) ?? "",
      ],
    ),
    [
      `Refusal · ${mode} · no answer`,
      pullRequestNotice(new TypeError("fetch failed"), update, null) ?? "",
    ],
    [
      `Comparison refused · ${mode} · no answer`,
      pullRequestPreviewNotice(new TypeError("fetch failed"), update, null) ??
        "",
    ],
  ]),
  [
    "Refusal · create after a close · push-failed-after-delete",
    pullRequestNotice(
      new HttpError(502, "", "push-failed-after-delete"),
      null,
      45,
    ) ?? "",
  ],
];

describe("Categories pull request copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("lets a row run only where the list can be written", () => {
    for (const [variant, row] of ROWS) {
      const runs = pullRequestRow(row).blocked === null;
      const list = "list" in row ? row.list : null;
      if (list === "empty" || list === "over-limits") {
        expect(runs, variant).toBe(false);
      }
    }
    expect(pullRequestRow({ state: "start" }).blocked).toBeNull();
  });

  it("states each comparison result at its level", () => {
    expect(sameAsPullRequest(45).level).toBe("info");
    expect(SAME_AS_NEXT_RELEASE.level).toBe("info");
    expect(pullRequestUnreadable(45).level).toBe("warning");
    expect(NEXT_RELEASE_UNREADABLE.level).toBe("warning");
    expect(
      pullRequestDeletes([{ name: "Writing", skills: 0, prompts: 0 }]).level,
    ).toBe("warning");
    expect(PULL_REQUEST_NOT_OPENED.level).toBe("error");
  });

  it("counts no items as none", () => {
    expect(itemsCounted(0, 0)).toBeNull();
  });

  // One reason per server code.
  it.each<CategoriesProposalError>([
    "not-configured",
    "categories-unreadable",
    "no-usable-origin",
    "no-answer",
    "list-empty",
    "list-too-large",
    "list-unchanged",
    "proposed-by-other",
    "request-unchanged",
    "proposal-changed",
    "push-elsewhere",
    "git-identity-missing",
    "promote-failed",
    // Shares the heading of promote-failed; its detail differs.
    "push-failed-after-delete",
    "promote-in-progress",
  ])("gives %s its own heading", (code) => {
    const heading = pullRequestNotice(
      new HttpError(409, "", code),
      45,
      null,
    )?.label;
    expect(heading).toBeDefined();
    expect(heading).not.toBe("Pull request not confirmed");
  });

  it("gives each server code a different heading", () => {
    const codes: CategoriesProposalError[] = [
      "not-configured",
      "categories-unreadable",
      "no-usable-origin",
      "no-answer",
      "list-empty",
      "list-too-large",
      "list-unchanged",
      "proposed-by-other",
      "request-unchanged",
      "proposal-changed",
      "push-elsewhere",
      "git-identity-missing",
      "promote-failed",
      "promote-in-progress",
    ];
    const headings = codes.map(
      (code) =>
        pullRequestNotice(new HttpError(409, "", code), 45, null)?.label,
    );
    expect(new Set(headings).size).toBe(codes.length);
  });
});
