import type {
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
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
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
import { SKILL_MARKS } from "./skill-mark";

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
  {
    name: "deployNotice",
    read: (error) => deployNotice(error, null, ["tdd"]),
    codes: DEPLOY,
  },
  {
    name: "removeNotice",
    read: (error) => removeNotice(error, null),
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
    read: (error: unknown) => retryNotice(error, pending(kind), null),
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
    const notice = each.read(malformedRequest);
    expect(notice.label).toBe(deployNotice(malformedRequest, null, []).label);
    expect(notice.message).toBe(malformedRequest.message);
    expect(notice.detail).toBeUndefined();
  });
});

const SURFACE_LABELS: Record<string, string> = {
  deployNotice: "Deploy",
  removeNotice: "Remove skill",
  updatePreviewNotice: "Update preview",
  updateNotice: "Update target",
  "retryNotice for a deploy": "Retry deploy",
  "retryNotice for a remove": "Retry removal",
  "retryNotice for a update": "Retry update",
};

const surfaceLabel = (name: string) => SURFACE_LABELS[name] ?? name;

const EDITS_IN_CLONE = SKILL_MARKS["edits-in-harness"];

const LINKED = [
  { kind: "tool-folder", path: "~/.claude/skills" },
  { kind: "skill-folder", path: "~/.claude/skills/tdd" },
] as const;

const linkedRefusal = (linked: (typeof LINKED)[number]) =>
  new HttpError(409, "unused", "destination-symlinked", { linked });

const HAND_MADE = ["~/.claude/skills/tdd", "~/.agents/skills/caveman"];

const handMadeRefusal = new HttpError(409, "unused", "hand-made-skill-folder", {
  handMade: HAND_MADE.slice(0, 1),
});

const handMadeTwoRefusal = new HttpError(
  409,
  "unused",
  "hand-made-skill-folder",
  { handMade: HAND_MADE },
);

const malformedRequest = new HttpError(
  400,
  "Maestro couldn't start this change. Reload the page, then try again.",
  "invalid-body",
  { detail: "The request carries a type, a name and a target." },
);

const formerFolderRemoval = (body: Record<string, string[]>) =>
  removeNotice(
    new HttpError(409, "unused", "deployed-diverged-from-lock", body),
    null,
  );

const attention = (
  blockingCopies: {
    name: string;
    verdict: "local-edits" | "unverified";
    folders: string[];
  }[],
  error: DeploySkillError,
) =>
  deployAttentionNotice(
    {
      name: "commit-message",
      error,
      forceable: true,
      copyReceipt: "c".repeat(64),
      blockingCopies,
    },
    null,
  );

const CATALOGUE: readonly CopyExample[] = [
  ...SURFACES.flatMap(({ name, read, codes }) =>
    [...codes, UNKNOWN_CODE].map(
      (code): CopyExample => [
        `${surfaceLabel(name)} · ${code === UNKNOWN_CODE ? "no known code" : code}`,
        read(refusal(code)),
      ],
    ),
  ),
  ...SURFACES.flatMap(({ name, read }): CopyExample[] => [
    ...LINKED.map(
      (linked): CopyExample => [
        `${surfaceLabel(name)} · linked ${linked.kind}`,
        read(linkedRefusal(linked)),
      ],
    ),
    [
      `${surfaceLabel(name)} · hand-made skill folder named`,
      read(handMadeRefusal),
    ],
    [
      `${surfaceLabel(name)} · hand-made skill folders named`,
      read(handMadeTwoRefusal),
    ],
  ]),
  ["Any surface · malformed request", deployNotice(malformedRequest, null, [])],
  [
    "Remove skill · local edits in a former Claude Code folder",
    formerFolderRemoval({
      folders: ["~/.claude-work/skills"],
      former: ["~/.claude-work/skills"],
    }),
  ],
  [
    "Remove skill · local edits in two former Claude Code folders",
    formerFolderRemoval({
      folders: ["~/.claude-old/skills", "~/.claude-work/skills"],
      former: ["~/.claude-old/skills", "~/.claude-work/skills"],
    }),
  ],
  [
    "Remove skill · local edits in a former folder and an undetected tool's folder",
    formerFolderRemoval({
      folders: ["~/.agents/skills", "~/.claude-work/skills"],
      notWritten: ["~/.agents/skills"],
      former: ["~/.claude-work/skills"],
    }),
  ],
  [
    "Deploy · deployed-diverged-from-lock · Edits in your clone",
    deployNotice(refusal("deployed-diverged-from-lock"), EDITS_IN_CLONE, []),
  ],
  ...(
    [
      "deployed-diverged-from-lock",
      "deployed-diverged-pinned-per-skill",
    ] as const
  ).map(
    (code): CopyExample => [
      `Remove skill · ${code} · Edits in your clone`,
      removeNotice(refusal(code), EDITS_IN_CLONE),
    ],
  ),
  ...KINDS.map(
    (kind): CopyExample => [
      `${surfaceLabel(`retryNotice for a ${kind}`)} · deployed-diverged-from-lock · Edits in your clone`,
      retryNotice(
        refusal("deployed-diverged-from-lock"),
        pending(kind),
        EDITS_IN_CLONE,
      ),
    ],
  ),
  [
    "Global update · no known code",
    globalUpdateNotice(refusal(UNKNOWN_CODE)).notice,
  ],
  [
    "Bulk deploy held · one edited skill",
    attention(
      [{ name: "code-review", verdict: "local-edits", folders: [] }],
      "deployed-diverged-from-lock",
    ),
  ],
  [
    "Bulk deploy held · several edited skills",
    attention(
      [
        { name: "code-review", verdict: "local-edits", folders: [] },
        { name: "docs", verdict: "local-edits", folders: [] },
      ],
      "deployed-diverged-from-lock",
    ),
  ],
  [
    "Bulk deploy held · edited skills, the row's own among them",
    attention(
      [
        { name: "code-review", verdict: "local-edits", folders: [] },
        { name: "commit-message", verdict: "local-edits", folders: [] },
      ],
      "deployed-diverged-from-lock",
    ),
  ],
  [
    "Bulk deploy held · one unverified skill",
    attention(
      [{ name: "code-review", verdict: "unverified", folders: [] }],
      "deployed-unverifiable",
    ),
  ],
  [
    "Bulk deploy held · several unverified skills",
    attention(
      [
        { name: "code-review", verdict: "unverified", folders: [] },
        { name: "docs", verdict: "unverified", folders: [] },
      ],
      "deployed-unverifiable",
    ),
  ],
  [
    "Bulk deploy held · edited and unverified skills",
    attention(
      [
        { name: "code-review", verdict: "local-edits", folders: [] },
        { name: "docs", verdict: "unverified", folders: [] },
      ],
      "deployed-diverged-from-lock",
    ),
  ],
];

describe("Deploy-state notice copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

describe("the fallbacks", () => {
  // One fallback per surface: each failure costs something different (#688).
  it("state a different outcome on every surface", () => {
    const labels = [
      deployNotice(new Error("offline"), null, []),
      removeNotice(new Error("offline"), null),
      updatePreviewNotice(new Error("offline")),
      updateNotice(new Error("offline")),
    ].map(({ label }) => label);

    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("a deploy's sentence about the whole run", () => {
  const WITHOUT: readonly DeploySkillError[] = [
    "target-behind-release",
    "deployed-diverged-from-lock",
    "deployed-unverifiable",
    "not-at-target-release",
    "deploy-incomplete",
    "deploy-timed-out",
    "deploy-failed",
  ];

  it("stands apart from the step, only where nothing was written", () => {
    for (const code of DEPLOY) {
      const { wholeRun, message } = deployNotice(refusal(code), null, []);
      expect(wholeRun, code).toBe(
        WITHOUT.includes(code)
          ? undefined
          : code === "destination-symlinked"
            ? "Nothing was written."
            : "Nothing was deployed.",
      );
      expect(plainText(message), code).not.toMatch(/Nothing was/);
    }
  });

  it("is left out where nothing confirmed the outcome", () => {
    expect(
      deployNotice(new Error("offline"), null, []).wholeRun,
    ).toBeUndefined();
  });

  it("stands apart in a retry too, except where the retry ran", () => {
    for (const code of RETRY) {
      const { wholeRun, message } = retryNotice(
        refusal(code),
        pending("deploy"),
        null,
      );
      expect(wholeRun, code).toBe(
        ["retry-incomplete", "retry-timed-out", "retry-failed"].includes(code)
          ? undefined
          : "Nothing was changed.",
      );
      expect(plainText(message), code).not.toMatch(/Nothing was/);
    }
  });
});

describe("a bulk run's deploy notice", () => {
  it("reads the same as the single deploy's, code by code", () => {
    for (const error of DEPLOY) {
      expect(deployNoticeFor({ error, names: ["tdd"] }, null), error).toEqual(
        deployNotice(refusal(error), null, ["tdd"]),
      );
    }
  });

  it("reads the same as the single deploy's for a named folder", () => {
    const FOLDER = "/Users/dev/.claude/skills";
    const ONE = "/Users/dev/app/.agents/skills/tdd";
    expect(
      deployNoticeFor(
        {
          error: "destination-symlinked",
          names: ["tdd"],
          linked: { kind: "tool-folder", path: FOLDER },
        },
        null,
      ),
    ).toEqual(
      deployNotice(
        new HttpError(409, "unused", "destination-symlinked", {
          linked: { kind: "tool-folder", path: FOLDER },
        }),
        null,
        ["tdd"],
      ),
    );
    expect(
      deployNoticeFor(
        { error: "hand-made-skill-folder", names: ["tdd"], handMade: [ONE] },
        null,
      ),
    ).toEqual(
      deployNotice(
        new HttpError(409, "unused", "hand-made-skill-folder", {
          handMade: [ONE],
        }),
        null,
        ["tdd"],
      ),
    );
  });
});

describe("a bulk run's row held by other skills' copies", () => {
  it("reads as a single deploy's notice when only the row's own copy holds it", () => {
    expect(
      attention(
        [{ name: "commit-message", verdict: "local-edits", folders: [] }],
        "deployed-diverged-from-lock",
      ),
    ).toEqual(deployNotice(refusal("deployed-diverged-from-lock"), null, []));
  });
});

describe("a code deploy and removal share", () => {
  it("states the removal's own way through, not the deploy's", () => {
    expect(
      removeNotice(refusal("repo-not-registered"), null).message,
    ).toContain("remove again");
    expect(
      deployNotice(refusal("repo-not-registered"), null, []).message,
    ).toContain("deploy again");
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

describe("a linked folder", () => {
  it.each(SURFACES.map(({ name, read }) => [name, read] as const))(
    "sets apart the path the server read (%s)",
    (_, read) => {
      const [tool, skill] = LINKED;
      expect(machineValues(read(linkedRefusal(tool)).message)).toEqual([
        tool.path,
      ]);
      expect(machineValues(read(linkedRefusal(skill)).message)).toEqual([
        `rm ${skill.path}`,
      ]);
    },
  );

  it("sets apart the rm for the path a bulk run carries", () => {
    const LINKED_SKILL = "/Users/dev/.claude/skills/tdd";
    expect(
      machineValues(
        deployNoticeFor(
          {
            error: "destination-symlinked",
            names: ["tdd"],
            linked: { kind: "skill-folder", path: LINKED_SKILL },
          },
          null,
        ).message,
      ),
    ).toEqual([`rm ${LINKED_SKILL}`]);
  });
});

describe("a hand-made skill folder", () => {
  it.each(SURFACES.map(({ name, read }) => [name, read] as const))(
    "sets apart every folder the server named (%s)",
    (_, read) => {
      expect(machineValues(read(handMadeRefusal).message)).toEqual(
        HAND_MADE.slice(0, 1),
      );
      expect(machineValues(read(handMadeTwoRefusal).message)).toEqual(
        HAND_MADE,
      );
    },
  );

  it("never offers a recovery button in a bulk run", () => {
    expect(deployRecoveryFor("hand-made-skill-folder")).toBeNull();
  });
});

describe("notices that send the reader to the target", () => {
  it.each([
    ["remove, unfinished", removeNotice(refusal("operation-unfinished"), null)],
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
      "retry-timed-out",
    ]) {
      expect(
        plainText(retryNotice(refusal(code), pending(kind), null).message),
        code,
      ).toMatch(new RegExp(`[Ss]elect ${RETRY_CONTROLS[kind]}`));
    }
  });

  it("names the operation in the label of a retry that did not finish", () => {
    for (const code of [
      "retry-incomplete",
      "retry-failed",
      "retry-timed-out",
    ]) {
      const labels = KINDS.map(
        (kind) => retryNotice(refusal(code), pending(kind), null).label,
      );
      expect(new Set(labels).size, code).toBe(KINDS.length);
    }
  });

  it("names the release a still-incomplete deploy would install", () => {
    expect(
      machineValues(
        retryNotice(refusal("retry-incomplete"), pending("deploy"), null)
          .message,
      ),
    ).toEqual(["v0.3.4"]);
  });
});

describe("a removal that timed out", () => {
  it("sends a removal with an operation and one without to different controls", () => {
    expect(removeNotice(refusal("remove-timed-out"), null).message).not.toEqual(
      removeNotice(refusal("remove-timed-out-unrecorded"), null).message,
    );
  });
});

describe("Repository not registered", () => {
  const STEP = "Select Register repository on the Repositories screen";

  it("names Register repository and its screen in every notice", () => {
    for (const notice of [
      deployNotice(refusal("repo-not-registered"), null, []),
      removeNotice(refusal("repo-not-registered"), null),
      updatePreviewNotice(refusal("repo-not-registered")),
      retryNotice(refusal("repo-not-registered"), pending("deploy"), null),
      localEditsCheckNotice(refusal("repo-not-registered")),
    ]) {
      expect(readNotice(notice)?.message).toContain(STEP);
    }
  });
});

describe("a deploy, Update target or retry refused over local edits", () => {
  const edited = refusal("deployed-diverged-from-lock");

  it("names Edits in your clone only where the clone holds the edits", () => {
    expect(deployNotice(edited, EDITS_IN_CLONE, [])).not.toEqual(
      deployNotice(edited, null, []),
    );
    expect(deployNotice(edited, SKILL_MARKS["local-edits"], [])).toEqual(
      deployNotice(edited, null, []),
    );
    for (const kind of KINDS) {
      expect(
        retryNotice(edited, pending(kind), EDITS_IN_CLONE),
        kind,
      ).not.toEqual(retryNotice(edited, pending(kind), null));
    }
  });

  it("keeps the Local edits label on Update target, whose preview offers Discard local edits", () => {
    expect(updateNotice(edited).label).toBe(
      deployNotice(edited, null, []).label,
    );
  });
});

describe("a single-target removal refused over local edits", () => {
  it.each([
    ["deployed-diverged-from-lock", SKILL_MARKS["local-edits"], null],
    ["deployed-diverged-from-lock", EDITS_IN_CLONE, EDITS_IN_CLONE],
    ["deployed-diverged-pinned-per-skill", SKILL_MARKS["local-edits"], null],
    ["kept-diverged-from-lock", SKILL_MARKS["up-to-date"], null],
  ] as const)(
    "reads %s with its mark as the catalogue variant it names",
    (code, mark, listed) => {
      expect(removeNotice(refusal(code), mark)).toEqual(
        removeNotice(refusal(code), listed),
      );
    },
  );
});
