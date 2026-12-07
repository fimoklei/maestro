import type {
  BulkDeployReport,
  DeploySkillError,
  PendingOperation,
  RemoveDeployedSkillError,
  RemovePreflightError,
  RetryTargetOperationError,
  UpdatePreviewError,
  UpdateRunError,
} from "@maestro/core";
import { describe, expect, it } from "vitest";
import { HttpError } from "../api/http";
import { machineValues, readNotice, unselectedControls } from "../test-utils";
import { plainText } from "../ui/phrase";
import { localEditsCheckNotice } from "./import-local-edits-copy";
import {
  type DeployStateNotice,
  deployAttentionNotice,
  deployNotice,
  deployNoticeFor,
  deployRecoveryFor,
  globalUpdateNotice,
  removeNotice,
  retryNotice,
  updateNotice,
  updatePreviewNotice,
} from "./notice-copy";

// Contract tests: the words live once, in the copy module and the flow test
// that renders them. These prove the rules every row keeps.

// A Record so a code the server can send, or one it no longer sends, fails the
// typecheck until the list matches the core union.
const codes = <Code extends string>(all: Record<Code, true>) =>
  // Object.keys widens each key to string; the Record holds only Codes.
  Object.keys(all) as Code[];

const DEPLOY = codes<DeploySkillError>({
  "unsupported-primitive-type": true,
  "invalid-name": true,
  "unknown-skill": true,
  "inventory-not-configured": true,
  "inventory-unreadable": true,
  "repo-not-registered": true,
  "inventory-origin-unavailable": true,
  "no-published-tag": true,
  "local-diverged-from-tag": true,
  "target-behind-release": true,
  "deployed-diverged-from-lock": true,
  "deployed-unverifiable": true,
  "deployed-unreadable": true,
  "lockfile-malformed": true,
  "deploy-in-progress": true,
  "ref-unresolvable": true,
  "not-at-target-release": true,
  "target-pinned-per-skill": true,
  "manifest-not-recognised": true,
  "manifest-legacy-entry": true,
  "operation-unfinished": true,
  "deploy-incomplete": true,
  "no-supported-tool": true,
  "auth-required": true,
  "destination-symlinked": true,
  "hand-made-skill-folder": true,
  "tag-check-timed-out": true,
  "deploy-timed-out": true,
  "deploy-failed": true,
  "deploy-not-started": true,
});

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
    "update-incomplete": true,
    "update-timed-out": true,
    "update-failed": true,
  }),
];

const RETRY = codes<RetryTargetOperationError>({
  "repo-not-registered": true,
  "destination-symlinked": true,
  "hand-made-skill-folder": true,
  "nothing-to-retry": true,
  "retry-in-progress": true,
  "deployed-diverged-from-lock": true,
  "deployed-unverifiable": true,
  "deployed-unreadable": true,
  "lockfile-malformed": true,
  "manifest-not-recognised": true,
  "manifest-legacy-entry": true,
  "retry-incomplete": true,
  "retry-timed-out": true,
  "retry-failed": true,
});

const KINDS: PendingOperation["kind"][] = ["deploy", "remove", "update"];
const pending = (kind: PendingOperation["kind"]) =>
  ({ kind, release: "v0.3.4" }) as const;

const refusal = (code: string) => new HttpError(422, "unused", code);

type Surface = {
  name: string;
  read: (error: unknown) => DeployStateNotice;
  codes: readonly string[];
  // A code whose own notice is the surface's fallback: the outcome is as
  // unknown as a failure with no code.
  fallbackCode?: string;
};

const SURFACES: Surface[] = [
  { name: "deployNotice", read: deployNotice, codes: DEPLOY },
  {
    name: "removeNotice",
    read: removeNotice,
    codes: codes<RemoveDeployedSkillError | RemovePreflightError>({
      "unsupported-primitive-type": true,
      "invalid-name": true,
      "repo-not-registered": true,
      "no-supported-tool": true,
      "deployed-diverged-from-lock": true,
      "not-deployed": true,
      "lockfile-malformed": true,
      "ref-unresolvable": true,
      "deployed-unreadable": true,
      "deployed-diverged-pinned-per-skill": true,
      "kept-diverged-from-lock": true,
      "cost-not-acknowledged": true,
      "remove-in-progress": true,
      "remove-incomplete": true,
      "remove-timed-out": true,
      "remove-timed-out-unrecorded": true,
      "remove-failed": true,
      "preflight-failed": true,
      "manifest-not-recognised": true,
      "manifest-legacy-entry": true,
      "operation-unfinished": true,
      "destination-symlinked": true,
      "hand-made-skill-folder": true,
    }),
    // "Removal outcome unknown" is both the fallback and remove-failed's label.
    fallbackCode: "remove-failed",
  },
  {
    name: "updatePreviewNotice",
    read: (error) => updatePreviewNotice(error),
    codes: UPDATE_PREVIEW,
  },
  {
    name: "updateNotice",
    read: (error) => updateNotice(error),
    codes: UPDATE_RUN,
  },
  ...KINDS.map((kind) => ({
    name: `retryNotice for a ${kind}`,
    read: (error: unknown) => retryNotice(error, pending(kind)),
    codes: RETRY,
    // A retry that failed proves no more than one that never answered.
    fallbackCode: "retry-failed",
  })),
];

const UNKNOWN_CODE = "a-code-this-build-predates";

// Every notice a surface can show: one per code, then its fallback.
const noticesOf = ({ read, codes }: Surface) =>
  [...codes, UNKNOWN_CODE].map(
    (code) => [code, readNotice(read(refusal(code)))] as const,
  );

describe.each(SURFACES)("$name", (each) => {
  const fallback = readNotice(each.read(refusal(UNKNOWN_CODE)));

  it("has its own notice for every server code", () => {
    for (const code of each.codes) {
      if (code === each.fallbackCode) continue;
      expect(readNotice(each.read(refusal(code))), code).not.toEqual(fallback);
    }
  });

  it("gives every server code a label", () => {
    for (const [code, notice] of noticesOf(each)) {
      expect(notice?.label, code).toMatch(/^[A-Z]/);
    }
  });

  it("states a failure no row covers as an unknown outcome", () => {
    expect(fallback).toEqual(readNotice(each.read(new Error("offline"))));
    expect(fallback?.label).toMatch(/outcome unknown$/);
    expect(fallback?.detail).toBe(
      "A dropped connection, or a failure this version of Maestro doesn't name.",
    );
  });

  it("names every control it points to as select {Control}", () => {
    for (const [code, notice] of noticesOf(each)) {
      expect(unselectedControls(notice?.message ?? ""), code).toEqual([]);
      expect(unselectedControls(notice?.detail ?? ""), code).toEqual([]);
    }
  });

  // Required return, never the thrown message: an uncovered code would
  // otherwise render the wrapper's own "Request failed with status 422.".
  it("never renders the thrown message", () => {
    const error = new HttpError(
      422,
      "Request failed with status 422.",
      "sunspots",
    );
    expect(JSON.stringify(readNotice(each.read(error)))).not.toContain("422");
  });

  it("keeps the server's request-shape sentence for a malformed request", () => {
    const error = new HttpError(
      400,
      "Maestro couldn't start this change. Reload the page, then try again.",
      "invalid-body",
      { detail: "The request carries a type, a name and a target." },
    );
    expect(each.read(error)).toEqual({
      label: "Maestro couldn't start the action",
      message:
        "Maestro couldn't start this change. Reload the page, then try again.",
    });
  });
});

describe("the fallbacks", () => {
  // One fallback per surface: each failure costs something different (#688).
  it("state a different outcome on every surface", () => {
    const labels = [
      deployNotice(new Error("offline")),
      removeNotice(new Error("offline")),
      updatePreviewNotice(new Error("offline")),
      updateNotice(new Error("offline")),
    ].map(({ label }) => label);

    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("a bulk run's deploy notice", () => {
  it("reads the same as the single deploy's, code by code", () => {
    for (const code of DEPLOY) {
      expect(deployNoticeFor(code, undefined, undefined), code).toEqual(
        deployNotice(refusal(code)),
      );
    }
  });
});

describe("a deploy refused for the target's release", () => {
  it("sends the reader to Update target when the skill changed after the Target release", () => {
    expect(deployNotice(refusal("target-behind-release"))).toEqual({
      label: "Target behind",
      message:
        "Select Update target to update this target to the latest release.",
    });
  });

  it("sends the reader to Update target when the skill isn't in the Target release", () => {
    expect(deployNotice(refusal("not-at-target-release"))).toEqual({
      label: "Not in the Target release",
      message:
        "Select Update target to update this target to the latest release.",
    });
  });
});

describe("a bulk run's row held by other skills' copies", () => {
  type Holder = {
    name: string;
    verdict: "local-edits" | "unverified";
    folders: string[];
  };
  const edited = (name: string): Holder => ({
    name,
    verdict: "local-edits",
    folders: [],
  });
  const unverified = (name: string): Holder => ({
    name,
    verdict: "unverified",
    folders: [],
  });
  const held = (
    blockingCopies: Holder[],
    error: DeploySkillError = "deployed-diverged-from-lock",
  ) => {
    const row = {
      name: "commit-message",
      error,
      forceable: true,
      copyReceipt: "c".repeat(64),
      blockingCopies,
    } satisfies BulkDeployReport["attention"][number];
    const notice = deployAttentionNotice(row);
    return {
      label: notice.label,
      message: plainText(notice.message),
      detail:
        notice.detail === undefined ? undefined : plainText(notice.detail),
    };
  };

  it("names one skill whose local edits Deploy again replaces", () => {
    expect(held([edited("code-review")])).toEqual({
      label: "Local edits",
      message:
        "code-review has local edits. Select Deploy commit-message again to replace its edits with the latest release.",
    });
  });

  it("names every edited skill, the row's own among them", () => {
    expect(
      held([
        edited("code-review"),
        edited("a-skill-with-a-long-descriptive-name"),
        edited("commit-message"),
      ]).message,
    ).toBe(
      "code-review, a-skill-with-a-long-descriptive-name and commit-message have local edits. Select Deploy commit-message again to replace their edits with the latest release.",
    );
  });

  it("names an unverified skill as unverified, not as edited", () => {
    expect(held([unverified("code-review")], "deployed-unverifiable")).toEqual({
      label: "Local edits unverifiable",
      message:
        "code-review is unverified. Select Deploy commit-message again to replace its copy with the latest release.",
      detail:
        "This copy predates content tracking, so any change in it is invisible.",
    });
    expect(
      held(
        [unverified("code-review"), unverified("docs")],
        "deployed-unverifiable",
      ),
    ).toEqual({
      label: "Local edits unverifiable",
      message:
        "code-review and docs are unverified. Select Deploy commit-message again to replace their copies with the latest release.",
      detail:
        "These copies predate content tracking, so any change in them is invisible.",
    });
  });

  it("names edited and unverified skills apart when both hold the row", () => {
    expect(held([edited("code-review"), unverified("docs")]).message).toBe(
      "code-review has local edits. docs is unverified. Select Deploy commit-message again to replace their copies with the latest release.",
    );
  });

  it("reads as a single deploy's notice when only the row's own copy holds it", () => {
    expect(held([edited("commit-message")])).toEqual({
      label: "Local edits",
      message:
        "Deploy this skill again to replace the local edits with the latest release.",
    });
  });
});

describe("a code deploy and removal share", () => {
  it("states the removal's own way through, not the deploy's", () => {
    expect(removeNotice(refusal("repo-not-registered")).message).toContain(
      "remove again",
    );
    expect(deployNotice(refusal("repo-not-registered")).message).toContain(
      "deploy again",
    );
  });
});

describe("an apm write that left the target unfinished", () => {
  it("names the skills a deploy left missing", () => {
    expect(readNotice(deployNotice(refusal("deploy-incomplete")))).toEqual({
      label: "Deploy incomplete",
      message:
        "Some deployed skills are missing from the target. Open the target on the Deploy-state screen and select Retry deploy.",
      detail: "apm reported success, but some files are missing.",
    });
  });

  it("names the files a removal left in the target", () => {
    expect(readNotice(removeNotice(refusal("remove-incomplete")))).toEqual({
      label: "Removal incomplete",
      message:
        "The skill's files are still in the target. Select Retry removal to run the same removal again.",
      detail: "apm reported success, but some files remain.",
    });
  });
});

describe("a removal of something other than a skill", () => {
  it("states that nothing was removed and asks for a skill", () => {
    expect(
      readNotice(removeNotice(refusal("unsupported-primitive-type"))),
    ).toEqual({
      label: "Skills only",
      message:
        "Nothing was removed. Maestro removes skills only. Select a skill, then remove again.",
    });
  });
});

describe("a removal refused over local edits", () => {
  it("names only the way back the dialog can offer", () => {
    expect(removeNotice(refusal("deployed-diverged-from-lock")).detail).toBe(
      "Select Deploy skill to restore the released files. Then remove the skill.",
    );
  });
});

describe("a removal refused over local edits in a skill that stays", () => {
  const keptEdits = (blockingCopies: { name: string; folders: string[] }[]) => {
    const notice = removeNotice(
      new HttpError(409, "unused", "kept-diverged-from-lock", {
        error: "kept-diverged-from-lock",
        blockingCopies: blockingCopies.map((copy) => ({
          ...copy,
          verdict: "local-edits",
        })),
      }),
    );
    return {
      label: notice.label,
      message: plainText(notice.message),
      detail: plainText(notice.detail ?? ""),
    };
  };
  const CLAUDE = "~/.claude/skills";
  const AGENTS = "~/.agents/skills";

  it("names the one skill whose edits the removal would overwrite", () => {
    expect(keptEdits([{ name: "workflow-commit", folders: [] }])).toEqual({
      label: "Other skills have local edits",
      message:
        "Nothing was removed, because workflow-commit has local edits. Removing a skill also redeploys existing skills. This would overwrite the edits.",
      detail:
        "Select Import local edits to import the updated skill into the Harness. Then create a new release and select Update target and remove the skill.",
    });
  });

  it("names the Global folders every skill's edits sit in", () => {
    expect(
      keptEdits([
        { name: "workflow-commit", folders: [CLAUDE, AGENTS] },
        { name: "workflow-ship", folders: [CLAUDE, AGENTS] },
      ]),
    ).toEqual({
      label: "Other skills have local edits",
      message:
        "Nothing was removed, because workflow-commit and workflow-ship have local edits in ~/.claude/skills and ~/.agents/skills. Removing a skill also redeploys existing skills. This would overwrite the edits.",
      detail:
        "Select Import local edits to import the updated skills into the Harness. Then create a new release and select Update target and remove the skill.",
    });
  });

  it("leaves the folders out when the skills' edits sit in different folders", () => {
    expect(
      keptEdits([
        { name: "workflow-commit", folders: [CLAUDE] },
        { name: "workflow-ship", folders: [AGENTS] },
      ]).message,
    ).toBe(
      "Nothing was removed, because workflow-commit and workflow-ship have local edits. Removing a skill also redeploys existing skills. This would overwrite the edits.",
    );
  });

  it("speaks of other skills when the refusal names none", () => {
    expect(
      plainText(removeNotice(refusal("kept-diverged-from-lock")).message),
    ).toBe(
      "Nothing was removed, because other skills on this target have local edits. Removing a skill also redeploys existing skills. This would overwrite the edits.",
    );
  });
});

describe("a Global removal refused over local edits in a folder it no longer writes", () => {
  const editedIn = (body: Record<string, string[]>) =>
    plainText(
      removeNotice(
        new HttpError(409, "unused", "deployed-diverged-from-lock", body),
      ).detail ?? "",
    );

  it("names the variable that moved Claude Code's folder", () => {
    expect(
      editedIn({
        folders: ["~/.claude-work/skills"],
        former: ["~/.claude-work/skills"],
      }),
    ).toBe(
      "Global doesn't write to ~/.claude-work/skills because CLAUDE_CONFIG_DIR changed. Delete the copy yourself, or move it out of the folder to keep your edits. Then select Remove skill again.",
    );
  });

  it("speaks of copies for several former folders", () => {
    expect(
      editedIn({
        folders: ["~/.claude-old/skills", "~/.claude-work/skills"],
        former: ["~/.claude-old/skills", "~/.claude-work/skills"],
      }),
    ).toBe(
      "Global doesn't write to ~/.claude-old/skills and ~/.claude-work/skills because CLAUDE_CONFIG_DIR changed. Delete the copies yourself, or move them out of these folders to keep your edits. Then select Remove skill again.",
    );
  });

  it("gives both causes in one step beside a folder whose tool isn't detected", () => {
    expect(
      editedIn({
        folders: ["~/.agents/skills", "~/.claude-work/skills"],
        notWritten: ["~/.agents/skills"],
        former: ["~/.claude-work/skills"],
      }),
    ).toBe(
      "Global doesn't write to ~/.agents/skills because its tool isn't detected, or to ~/.claude-work/skills because CLAUDE_CONFIG_DIR changed. Delete the copies yourself, or move them out of these folders to keep your edits. Then select Remove skill again.",
    );
  });
});

describe("an update on any target, Global included", () => {
  // One action has one name (#1802).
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
  ])("sends the reader to check the folders (%s)", (_, error) => {
    const { notice, unknown } = globalUpdateNotice(error);

    expect(unknown).toBe(true);
    expect(readNotice(notice)).toEqual({
      label: "Update outcome unknown",
      message: "Maestro couldn't confirm that the update finished.",
      detail:
        "Some folders may have changed. Check them on the Deploy-state screen, then select Update target again.",
    });
  });

  it("keeps a named refusal's own notice", () => {
    const { notice, unknown } = globalUpdateNotice(
      refusal("status-out-of-date"),
    );

    expect(unknown).toBe(false);
    expect(notice).toEqual(updateNotice(refusal("status-out-of-date")));
  });
});

describe("a linked skill folder", () => {
  const LINKED = "/Users/dev/.claude/skills/tdd";
  const withPath = new HttpError(409, "unused", "destination-symlinked", {
    error: "destination-symlinked",
    linked: { kind: "skill-folder", path: LINKED },
  });

  it.each([
    ["deploy", deployNotice],
    ["update preview", (e: unknown) => updatePreviewNotice(e)],
    ["update run", (e: unknown) => updateNotice(e)],
    ["remove", removeNotice],
    ["retry", (e: unknown) => retryNotice(e, pending("deploy"))],
  ])("sets apart the rm for the path the server read (%s)", (_, notice) => {
    expect(notice(withPath).label).toBe("Linked skill folder");
    expect(machineValues(notice(withPath).message)).toEqual([`rm ${LINKED}`]);
    expect(notice(withPath).detail).toBe(
      "Deleting the link doesn't delete the folder it points to.",
    );
  });

  it("sets apart the rm for the path a bulk run carries", () => {
    expect(
      machineValues(
        deployNoticeFor(
          "destination-symlinked",
          { kind: "skill-folder", path: LINKED },
          undefined,
        ).message,
      ),
    ).toEqual([`rm ${LINKED}`]);
  });

  it("tells a removal to run the rm, then remove again", () => {
    expect(plainText(removeNotice(withPath).message)).toBe(
      `Nothing was removed. Run rm ${LINKED} and then select Remove skill again.`,
    );
  });
});

describe("a linked tool folder", () => {
  const FOLDER = "/Users/dev/.claude/skills";
  const linked = new HttpError(409, "unused", "destination-symlinked", {
    error: "destination-symlinked",
    linked: { kind: "tool-folder", path: FOLDER },
  });
  const DETAIL =
    "First copy the skills from the folder the link points to into the new folder, so your tools keep every skill.";
  const replace = (outcome: string, again: string) =>
    `${outcome} Replace the link ${FOLDER} with a real folder, ${again}`;

  it.each([
    [
      "deploy",
      deployNotice(linked),
      replace("Nothing was written.", "then deploy again."),
    ],
    [
      "bulk deploy",
      deployNoticeFor(
        "destination-symlinked",
        { kind: "tool-folder", path: FOLDER },
        undefined,
      ),
      replace("Nothing was written.", "then deploy again."),
    ],
    [
      "update preview",
      updatePreviewNotice(linked),
      replace("Nothing was changed.", "then select Update target again."),
    ],
    [
      "update run",
      updateNotice(linked),
      replace("Nothing was changed.", "then select Update target again."),
    ],
    [
      "remove",
      removeNotice(linked),
      replace("Nothing was removed.", "then select Remove skill again."),
    ],
    [
      "retry removal",
      retryNotice(linked, pending("remove")),
      replace("Nothing was changed.", "then select Retry removal again."),
    ],
  ])(
    "says to replace the link with a real folder (%s)",
    (_, notice, message) => {
      expect(readNotice(notice)).toEqual({
        label: "Linked tool folder",
        message,
        detail: DETAIL,
      });
      expect(machineValues(notice.message)).toEqual([FOLDER]);
    },
  );
});

describe("a link apm refused that Maestro's check did not find", () => {
  const unnamed = refusal("destination-symlinked");
  const fallback = (outcome: string, again: string) =>
    `${outcome} One of the target's tool or skill folders is a link. Replace the link with a real folder that contains the same files, ${again}`;

  it.each([
    [
      "deploy",
      deployNotice(unnamed),
      fallback("Nothing was written.", "then deploy again."),
    ],
    [
      "update",
      updateNotice(unnamed),
      fallback("Nothing was written.", "then select Update target again."),
    ],
    [
      "remove",
      removeNotice(unnamed),
      fallback("Nothing was removed.", "then select Remove skill again."),
    ],
    [
      "retry update",
      retryNotice(unnamed, pending("update")),
      fallback("Nothing was changed.", "then select Retry update again."),
    ],
  ])("never says to delete the folder (%s)", (_, notice, message) => {
    expect(readNotice(notice)).toEqual({ label: "Linked folder", message });
  });
});

describe("a hand-made skill folder", () => {
  const ONE = "/Users/dev/app/.agents/skills/tdd";
  const TWO = "/Users/dev/app/.claude/skills/caveman";
  const refused = (...handMade: string[]) =>
    new HttpError(409, "unused", "hand-made-skill-folder", {
      error: "hand-made-skill-folder",
      handMade,
    });
  const one = (outcome: string, _subject: string, again: string) =>
    `${outcome} Rename or move the folder ${ONE}, ${again}`;
  const many = (outcome: string, _subject: string, again: string) =>
    `${outcome} Rename or move the folders ${ONE} and ${TWO}, ${again}`;
  const fallback = (outcome: string, _subject: string, again: string) =>
    `${outcome} Rename or move the folder that has the skill's name in your tools' skills folders, ${again}`;
  const DEPLOY_DETAIL =
    "Maestro didn't create this folder, and it has the same name as a skill this deploy installs. Deploying a skill also reinstalls every skill already on this target, so a folder named after any of them blocks the deploy.";
  const UPDATE_DETAIL =
    "Maestro didn't create this folder, and it has the same name as a deployed skill.";
  const REMOVE_DETAIL =
    "Maestro didn't create this folder, and it has the same name as a skill that stays on this target. Removing a skill reinstalls the others, so a folder named after any of them blocks the removal.";
  const DEPLOYING = ["Nothing was deployed.", "then deploy again."] as const;
  const UPDATING = [
    "Nothing was changed.",
    "then select Update target again.",
  ] as const;
  const REMOVING = [
    "Nothing was removed.",
    "then select Remove skill again.",
  ] as const;

  it.each([
    [
      "deploy",
      deployNotice(refused(ONE)),
      one(DEPLOYING[0], "a skill this deploy installs", DEPLOYING[1]),
      DEPLOY_DETAIL,
    ],
    [
      "bulk deploy",
      deployNoticeFor("hand-made-skill-folder", undefined, [ONE]),
      one(DEPLOYING[0], "a skill this deploy installs", DEPLOYING[1]),
      DEPLOY_DETAIL,
    ],
    [
      "update preview",
      updatePreviewNotice(refused(ONE)),
      one(UPDATING[0], "a deployed skill", UPDATING[1]),
      UPDATE_DETAIL,
    ],
    [
      "update run",
      updateNotice(refused(ONE)),
      one(UPDATING[0], "a deployed skill", UPDATING[1]),
      UPDATE_DETAIL,
    ],
    [
      "remove",
      removeNotice(refused(ONE)),
      one(REMOVING[0], "a skill that stays on this target", REMOVING[1]),
      REMOVE_DETAIL,
    ],
    [
      "retry deploy",
      retryNotice(refused(ONE), pending("deploy")),
      one(
        "Nothing was changed.",
        "a skill this deploy installs",
        "then select Retry deploy again.",
      ),
      DEPLOY_DETAIL,
    ],
    [
      "retry update",
      retryNotice(refused(ONE), pending("update")),
      one(
        "Nothing was changed.",
        "a deployed skill",
        "then select Retry update again.",
      ),
      UPDATE_DETAIL,
    ],
    [
      "retry removal",
      retryNotice(refused(ONE), pending("remove")),
      one(
        "Nothing was changed.",
        "a skill that stays on this target",
        "then select Retry removal again.",
      ),
      REMOVE_DETAIL,
    ],
  ])(
    "names the folder and says to rename or move it (%s)",
    (_, notice, message, detail) => {
      expect(readNotice(notice)).toEqual({
        label: "Hand-made skill folder",
        message,
        detail,
      });
      expect(machineValues(notice.message)).toEqual([ONE]);
    },
  );

  it.each([
    [
      "deploy",
      deployNotice(refused(ONE, TWO)),
      many(DEPLOYING[0], "skills this deploy installs", DEPLOYING[1]),
    ],
    [
      "update",
      updateNotice(refused(ONE, TWO)),
      many(UPDATING[0], "deployed skills", UPDATING[1]),
    ],
    [
      "remove",
      removeNotice(refused(ONE, TWO)),
      many(REMOVING[0], "skills that stay on this target", REMOVING[1]),
    ],
    [
      "retry removal",
      retryNotice(refused(ONE, TWO), pending("remove")),
      many(
        "Nothing was changed.",
        "skills that stay on this target",
        "then select Retry removal again.",
      ),
    ],
  ])("names every folder in one notice (%s)", (_, notice, message) => {
    expect(plainText(notice.message)).toBe(message);
    expect(notice.detail).toMatch(
      /^Maestro didn't create these folders, and they have the same names as /,
    );
    expect(machineValues(notice.message)).toEqual([ONE, TWO]);
  });

  it.each([
    [
      "deploy",
      deployNotice(refusal("hand-made-skill-folder")),
      fallback(DEPLOYING[0], "a skill this deploy installs", DEPLOYING[1]),
    ],
    [
      "update",
      updateNotice(refusal("hand-made-skill-folder")),
      fallback(UPDATING[0], "a deployed skill", UPDATING[1]),
    ],
    [
      "remove",
      removeNotice(refusal("hand-made-skill-folder")),
      fallback(REMOVING[0], "a skill that stays on this target", REMOVING[1]),
    ],
    [
      "retry deploy",
      retryNotice(refusal("hand-made-skill-folder"), pending("deploy")),
      fallback(
        "Nothing was changed.",
        "a skill this deploy installs",
        "then select Retry deploy again.",
      ),
    ],
  ])("still says what to do without a path (%s)", (_, notice, message) => {
    expect(notice.label).toBe("Hand-made skill folder");
    expect(plainText(notice.message)).toBe(message);
    expect(notice.detail).toMatch(
      /^Maestro didn't create this folder, and it has the same name as /,
    );
  });

  it("never offers a recovery button in a bulk run", () => {
    expect(deployRecoveryFor("hand-made-skill-folder")).toBeNull();
  });
});

describe("notices that send the reader to the target", () => {
  it.each([
    ["remove, unfinished", removeNotice(refusal("operation-unfinished"))],
    ["update, unfinished", updateNotice(refusal("operation-unfinished"))],
    ["update, failed", updateNotice(refusal("update-failed"))],
    ["update, unknown", updateNotice(new Error("offline"))],
  ])("names the Deploy-state screen (%s)", (_, notice) => {
    expect(notice.message).toContain("on the Deploy-state screen");
    expect(notice.message).not.toContain("target card");
  });
});

describe("a retry", () => {
  const RETRY_CONTROLS = {
    deploy: "Retry deploy",
    remove: "Retry removal",
    update: "Retry update",
  } as const;

  it.each(KINDS)("names the %s's own retry control", (kind) => {
    for (const code of [
      "repo-not-registered",
      "retry-incomplete",
      "retry-failed",
    ]) {
      expect(
        plainText(retryNotice(refusal(code), pending(kind)).message),
        code,
      ).toMatch(new RegExp(`[Ss]elect ${RETRY_CONTROLS[kind]}`));
    }
  });

  it("names the operation in the label of a retry that did not finish", () => {
    for (const code of ["retry-incomplete", "retry-failed"]) {
      const labels = KINDS.map(
        (kind) => retryNotice(refusal(code), pending(kind)).label,
      );
      expect(new Set(labels).size, code).toBe(KINDS.length);
    }
  });

  it("names the release a still-incomplete deploy would install", () => {
    expect(
      machineValues(
        retryNotice(refusal("retry-incomplete"), pending("deploy")).message,
      ),
    ).toEqual(["v0.3.4"]);
  });
});

describe("a deploy that failed", () => {
  it("sends a deploy that left an operation to Retry deploy", () => {
    expect(readNotice(deployNotice(refusal("deploy-failed")))).toEqual({
      label: "Deploy didn't finish",
      message:
        "The deploy didn't finish. On the Deploy-state screen, select Retry deploy.",
      detail: "Some of the skill's files may be in the target.",
    });
  });

  it("sends a deploy that wrote nothing back to Deploy skill", () => {
    expect(readNotice(deployNotice(refusal("deploy-not-started")))).toEqual({
      label: "Deploy didn't start",
      message:
        "Nothing was deployed. Select Deploy skill on the Skills screen to try again.",
    });
  });
});

describe("a timed-out apm call", () => {
  it("states a timed-out release lookup as nothing deployed", () => {
    expect(readNotice(deployNotice(refusal("tag-check-timed-out")))).toEqual({
      label: "Release check timed out",
      message:
        "Nothing was deployed. Check your network connection, then deploy again.",
      detail: "The latest release didn't load within 1 minute.",
    });
  });

  it("sends a timed-out deploy to Retry deploy", () => {
    expect(readNotice(deployNotice(refusal("deploy-timed-out")))).toEqual({
      label: "Deploy timed out",
      message:
        "The deploy stopped after 5 minutes. On the Deploy-state screen, select Retry deploy.",
      detail: "Some deployed skills may be missing from the target.",
    });
  });

  it("sends a timed-out removal with an operation to Retry removal", () => {
    expect(readNotice(removeNotice(refusal("remove-timed-out")))).toEqual({
      label: "Removal timed out",
      message:
        "The removal stopped after 5 minutes. On the Deploy-state screen, select Retry removal.",
      detail: "Some of the skill's files may still be in the target.",
    });
  });

  it("sends a timed-out removal without an operation back to Remove skill", () => {
    expect(
      readNotice(removeNotice(refusal("remove-timed-out-unrecorded"))),
    ).toEqual({
      label: "Removal timed out",
      message:
        "The removal stopped after 5 minutes. Select Remove skill to start it again.",
      detail: "Some of the skill's files may still be in the target.",
    });
  });

  it("sends a timed-out update to Retry update", () => {
    expect(readNotice(updateNotice(refusal("update-timed-out")))).toEqual({
      label: "Update timed out",
      message:
        "The update stopped after 5 minutes. Select Retry update to run it again.",
      detail: "Some skills may still be on the earlier release.",
    });
  });

  it.each([
    ["deploy", "Deploy", "Retry deploy"],
    ["remove", "Removal", "Retry removal"],
    ["update", "Update", "Retry update"],
  ] as const)(
    "names the %s's own retry when the retry timed out",
    (kind, name, retry) => {
      expect(
        readNotice(retryNotice(refusal("retry-timed-out"), pending(kind))),
      ).toEqual({
        label: `${name} timed out`,
        message: `The ${name.toLowerCase()} stopped after 5 minutes. Select ${retry} to run it again.`,
      });
    },
  );
});

describe("Repository not registered", () => {
  const STEP = "Select Register repository on the Repositories screen";

  it("names Register repository and its screen in every notice", () => {
    for (const notice of [
      deployNotice(refusal("repo-not-registered")),
      removeNotice(refusal("repo-not-registered")),
      updatePreviewNotice(refusal("repo-not-registered")),
      retryNotice(refusal("repo-not-registered"), pending("deploy")),
      localEditsCheckNotice(refusal("repo-not-registered")),
    ]) {
      expect(readNotice(notice)?.message).toContain(STEP);
    }
  });
});

describe("an update preview refused because the Inventory couldn't be read", () => {
  it("names Re-read Inventory on the Harness location screen, then Update target", () => {
    expect(
      readNotice(updatePreviewNotice(refusal("inventory-unreadable")))?.message,
    ).toBe(
      "Select Re-read Inventory on the Harness location screen, then select Update target again.",
    );
  });
});

describe("a per-skill dependency beside the Harness dependency", () => {
  const legacy = refusal("manifest-legacy-entry");
  const detail =
    "A per-skill dependency points at one skill through .apm/skills/ in its path. Keep the dependency on the Harness itself, because apm won't install both in one apm.yml.";
  const fix = "Delete each per-skill dependency on the Harness from apm.yml,";

  it.each([
    [
      "deploy",
      deployNotice(legacy),
      `Nothing was deployed. ${fix} then deploy again.`,
    ],
    [
      "remove",
      removeNotice(legacy),
      `Nothing was removed. ${fix} then remove the skill again.`,
    ],
    [
      "update",
      updateNotice(legacy),
      `Nothing was changed. ${fix} then select Update target again.`,
    ],
    [
      "retry deploy",
      retryNotice(legacy, pending("deploy")),
      `Nothing was changed. ${fix} then select Retry deploy again.`,
    ],
    [
      "retry removal",
      retryNotice(legacy, pending("remove")),
      `Nothing was changed. ${fix} then select Retry removal again.`,
    ],
    [
      "retry update",
      retryNotice(legacy, pending("update")),
      `Nothing was changed. ${fix} then select Retry update again.`,
    ],
  ])("names the fix by hand on %s", (_place, notice, message) => {
    expect(readNotice(notice)).toMatchObject({
      label: "Per-skill dependencies in apm.yml",
      message,
      detail,
    });
  });
});

describe("a deploy, Update target or retry refused over local edits", () => {
  const edited = refusal("deployed-diverged-from-lock");

  it("states the step with no detail", () => {
    expect(deployNotice(edited)).toEqual({
      label: "Local edits",
      message:
        "Deploy this skill again to replace the local edits with the latest release.",
    });
    expect(updateNotice(edited)).toEqual({
      label: "Local edits",
      message:
        "Nothing was changed. Select Update target again to review the local edits before updating.",
    });
    expect(retryNotice(edited, { kind: "remove", release: "v1.0.0" })).toEqual({
      label: "Local edits",
      message:
        "Nothing was changed. Undo the local edits in the deployed files, then select Retry removal again.",
    });
  });
});
