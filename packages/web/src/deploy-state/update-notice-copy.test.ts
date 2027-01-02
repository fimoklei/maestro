import type { UpdatePreviewError, UpdateRunError } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import { plainText } from "../ui/phrase";
import { deployNotice } from "./notice-copy";
import {
  codes,
  describeNoticeSurfaces,
  type NoticeSurface,
  receiptRefusal,
  refusal,
  surfaceExamples,
  UNKNOWN_CODE,
} from "./notice-surface-test-helpers";
import {
  globalUpdateNotice,
  updateCause,
  updateNotice,
  updatePreviewNotice,
} from "./update-notice-copy";

const UPDATE_PREVIEW = codes<UpdatePreviewError>({
  "repo-not-registered": true,
  "no-supported-tool": true,
  "not-deployed": true,
  "lockfile-malformed": true,
  "deployed-unreadable": true,
  "inventory-not-configured": true,
  "inventory-unreadable": true,
  "no-published-tag": true,
  "skill-not-in-release": true,
  "inventory-origin-unavailable": true,
  "ref-unresolvable": true,
  "preview-failed": true,
  "destination-symlinked": true,
  "hand-made-skill-folder": true,
});

const UPDATE_RUN: UpdateRunError[] = [
  ...UPDATE_PREVIEW,
  ...codes<Exclude<UpdateRunError, UpdatePreviewError>>({
    "status-out-of-date": true,
    "update-in-progress": true,
    "operation-unfinished": true,
    "deployed-diverged-from-lock": true,
    "deployed-unverifiable": true,
    "manifest-not-recognised": true,
    "manifest-legacy-entry": true,
    "deployment-receipt-refused": true,
    "update-incomplete": true,
    "update-timed-out": true,
    "update-failed": true,
  }),
];

const SURFACES: NoticeSurface[] = [
  { name: "Update preview", read: updatePreviewNotice, codes: UPDATE_PREVIEW },
  { name: "Update target", read: updateNotice, codes: UPDATE_RUN },
];

describeNoticeSurfaces(SURFACES);

const KNOWN_CAUSES: readonly [string, HttpError][] = [
  [
    "linked tool folder",
    new HttpError(409, "unused", "destination-symlinked", {
      linked: { kind: "tool-folder", path: "~/.claude/skills" },
    }),
  ],
  [
    "linked skill folder",
    new HttpError(409, "unused", "destination-symlinked", {
      linked: { kind: "skill-folder", path: "~/.claude/skills/tdd" },
    }),
  ],
  ["linked folder, no path", refusal("destination-symlinked")],
  [
    "one hand-made folder",
    new HttpError(409, "unused", "hand-made-skill-folder", {
      handMade: ["~/.claude/skills/tdd"],
    }),
  ],
  [
    "two hand-made folders",
    new HttpError(409, "unused", "hand-made-skill-folder", {
      handMade: ["~/.claude/skills/tdd", "~/.agents/skills/tdd"],
    }),
  ],
  ["hand-made folder, no path", refusal("hand-made-skill-folder")],
  ["deployment receipt", receiptRefusal],
  ["deployment receipt, no file", refusal("deployment-receipt-refused")],
  ["timed out", refusal("update-timed-out")],
];

const stoppedByKnownCause = KNOWN_CAUSES.map(([label, error]): CopyExample => {
  const notice = updateCause(error);
  if (notice === null || notice === "in-failure" || "fallback" in notice)
    throw new Error(`No cause is known: ${label}`);
  return [`Update stopped, beside its report · ${label}`, notice];
});

const failedWithoutCause = (
  ["update-incomplete", "update-failed"] as const
).map((code): CopyExample => {
  const cause = updateCause(refusal(code));
  if (cause === null || cause === "in-failure" || !("fallback" in cause))
    throw new Error(`A cause is known: ${code}`);
  return [`Update failed, beside its report · ${code}`, cause.fallback];
});

const CATALOGUE: readonly CopyExample[] = [
  ...stoppedByKnownCause,
  ...failedWithoutCause,
  ...surfaceExamples(SURFACES),
  [
    "Global update · no known code",
    globalUpdateNotice(refusal(UNKNOWN_CODE)).notice,
  ],
];

describe("Update notice copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

describe("an update's sentence about the whole run", () => {
  const WITH: readonly UpdateRunError[] = [
    "deployed-unreadable",
    "ref-unresolvable",
    "skill-not-in-release",
    "destination-symlinked",
    "hand-made-skill-folder",
    "preview-failed",
    "status-out-of-date",
    "deployed-diverged-from-lock",
    "deployed-unverifiable",
    "manifest-not-recognised",
    "manifest-legacy-entry",
  ];
  const wholeRunOf = (code: UpdateRunError) =>
    WITH.includes(code) ? "Nothing was changed." : undefined;

  it("stands apart from the step and the cause, in a preview and in a run", () => {
    for (const { read, codes } of SURFACES) {
      for (const code of codes) {
        const { wholeRun, message, detail } = read(refusal(code));
        expect(wholeRun, code).toBe(wholeRunOf(code as UpdateRunError));
        expect(plainText(message ?? ""), code).not.toMatch(/Nothing was/);
        expect(plainText(detail ?? ""), code).not.toMatch(/Nothing was/);
      }
    }
  });

  it("stands apart where the refusal names the folder", () => {
    for (const error of [
      new HttpError(409, "unused", "destination-symlinked", {
        linked: { kind: "tool-folder", path: "~/.claude/skills" },
      }),
      new HttpError(409, "unused", "hand-made-skill-folder", {
        handMade: ["~/.claude/skills/tdd"],
      }),
    ]) {
      for (const notice of [updatePreviewNotice(error), updateNotice(error)]) {
        expect(notice.wholeRun).toBe("Nothing was changed.");
        expect(plainText(notice.message)).not.toMatch(/Nothing was/);
      }
    }
  });

  it("holds for a preview without an answer, never for a run without one", () => {
    const offline = new Error("offline");
    expect(updatePreviewNotice(offline).wholeRun).toBe("Nothing was changed.");
    expect(plainText(updatePreviewNotice(offline).message)).not.toMatch(
      /Nothing was/,
    );
    expect(updateNotice(offline).wholeRun).toBeUndefined();
    expect(globalUpdateNotice(offline).notice.wholeRun).toBeUndefined();
  });
});

describe("an update on any target, Global included", () => {
  it.each([
    ["preview, unknown", updatePreviewNotice(new Error("offline"))],
    ["run, out of date", updateNotice(refusal("status-out-of-date"))],
    ["run, linked folder", updateNotice(refusal("destination-symlinked"))],
  ])("names the control Update target (%s)", (_, notice) => {
    const message = plainText(notice.message);

    expect(message).toMatch(/[Ss]elect Update target again\.$/);
  });
});

describe("a Global update nothing read back", () => {
  it.each([
    ["failed", refusal("update-failed")],
    ["offline", new Error("offline")],
  ])("reads as an unknown outcome (%s)", (_, error) => {
    const { notice, unknown } = globalUpdateNotice(error);

    expect(unknown).toBe(true);
    expect(notice).toEqual(globalUpdateNotice(refusal(UNKNOWN_CODE)).notice);
  });

  it("keeps a named refusal's own notice", () => {
    const { notice, unknown } = globalUpdateNotice(
      refusal("status-out-of-date"),
    );

    expect(unknown).toBe(false);
    expect(notice).toEqual(updateNotice(refusal("status-out-of-date")));
  });
});

describe("an update that may have written files", () => {
  it.each([
    ["unfinished", updateNotice(refusal("operation-unfinished"))],
    ["failed", updateNotice(refusal("update-failed"))],
    ["unknown", updateNotice(new Error("offline"))],
  ])("names the Deploy-state screen (%s)", (_, notice) => {
    expect(notice.message).toContain("on the Deploy-state screen");
    expect(notice.message).not.toContain("target card");
  });
});

describe("an update refused over local edits", () => {
  const edited = refusal("deployed-diverged-from-lock");

  it("keeps the Local edits label on Update target, whose preview offers Discard local edits", () => {
    expect(updateNotice(edited).label).toBe(
      deployNotice(edited, null, []).label,
    );
  });
});
