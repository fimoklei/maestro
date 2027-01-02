import type {
  BulkDeployReport,
  DeploySkillError,
  ReportSkill,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../api/http";
import {
  globalAnswer,
  stubServer,
} from "../deploy-state/deploy-state-test-helpers";
import {
  deployNotice,
  deployNoticeFor,
  retryNotice,
} from "../deploy-state/notice-copy";
import type {
  BulkDeployAnswer,
  RetryAnswer,
} from "../server-answer-test-helpers";
import {
  chooseDeployTarget,
  findReportSummary,
  jsonResponse,
  renderWithQuery,
  stubResponse,
} from "../test-utils";
import type { NoticeWords } from "../ui/notice";
import { plainText } from "../ui/phrase";
import { BulkDeployAction } from "./bulk-deploy-action";
import { heldDeployNotice } from "./held-deploy-copy";

afterEach(() => {
  vi.unstubAllGlobals();
});

const REPO = "/projects/alpha";

type LaterWrites = {
  "/api/deploy/retry"?: RetryAnswer;
  "/api/deploy/again"?: BulkDeployAnswer | (() => BulkDeployAnswer);
};

const answering = (report: BulkDeployReport, later: LaterWrites) => () => ({
  global: { body: globalAnswer({ claude: [], codex: [] }) },
  other: (url: string) => {
    if (url === "/api/deploy/bulk") return jsonResponse(report);
    const answer = later[url as keyof LaterWrites];
    if (answer !== undefined) {
      return stubResponse(typeof answer === "function" ? answer() : answer);
    }
    throw new Error(`Unexpected request: ${url}`);
  },
});

async function deployed(
  report: BulkDeployReport,
  later: LaterWrites = {},
): Promise<HTMLElement> {
  stubServer(answering(report, later));
  renderWithQuery(
    <BulkDeployAction
      stagedNames={["tdd", "review"]}
      repos={[{ path: REPO }]}
      registryReady
      onSelectionSpent={() => {}}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Deploy skills" }));
  const dialog = screen.getByRole("dialog");
  await chooseDeployTarget(
    dialog,
    report.target.kind === "global" ? /^Global/ : /projects\/alpha$/,
  );
  const run = await waitFor(() => {
    const button = within(dialog).getByRole("button", {
      name: "Deploy skills",
    });
    expect(button).not.toHaveAttribute("aria-disabled");
    return button;
  });
  await userEvent.click(run);
  await findReportSummary(dialog);
  return dialog;
}

const rowsOf = (dialog: HTMLElement, group: string) =>
  within(within(dialog).getByRole("region", { name: group }))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

const inlineWords = ({ label, message, detail }: NoticeWords) =>
  `${label}${plainText(message ?? "")}${plainText(detail ?? "")}`;

const barWords = ({ label, wholeRun, message, detail }: NoticeWords) =>
  `${label}${wholeRun === undefined ? "" : `${wholeRun} `}${plainText(message ?? "")}${plainText(detail ?? "")}`;

const refused = (name: string, reason: DeploySkillError): ReportSkill => ({
  name,
  state: "refused",
  reason,
});

const inFolders = (
  claude: ReportSkill[],
  codex: ReportSkill[],
): BulkDeployReport["report"] => ({
  release: "v1.0.0",
  places: [
    {
      tool: "claude",
      path: "~/.claude/skills",
      detected: true,
      skills: claude,
    },
    { tool: "codex", path: "~/.agents/skills", detected: true, skills: codex },
  ],
});

const nothingLanded = (
  failed: BulkDeployReport["failed"],
): BulkDeployReport => ({
  target: { kind: "global" },
  deployed: [],
  attention: [],
  failed,
});

const heldRow = (name: string) => ({
  name,
  error: "deployed-diverged-from-lock" as const,
  forceable: true,
  copyReceipt: "a".repeat(64),
  blockingCopies: [
    {
      name,
      verdict: "local-edits" as const,
      folders: ["~/.claude/skills"],
    },
  ],
});

describe("the Deploy skills Report: a bar or rows", () => {
  it.each([
    ["of a skill that was not selected", "/Users/dev/.claude/skills/docs"],
    ["of a selected skill", "/Users/dev/.claude/skills/tdd"],
  ])(
    "states one hand-made folder with the name %s once, in a bar over the names",
    async (_, folder) => {
      const failure = {
        error: "hand-made-skill-folder" as const,
        names: ["tdd", "review"],
        handMade: [folder],
      };
      const dialog = await deployed(nothingLanded([failure]));

      expect(within(dialog).getByRole("alert").textContent).toBe(
        `✕${barWords(deployNoticeFor(failure, null))}`,
      );
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "blocks the whole deploy",
      );
      expect(rowsOf(dialog, "Failed · 2")).toEqual(["tdd", "review"]);
    },
  );

  it("keeps rows where two reasons left nothing deployed", async () => {
    const auth = { error: "auth-required" as const, names: ["tdd"] };
    const unreadable = {
      error: "deployed-unreadable" as const,
      names: ["review"],
    };
    const dialog = await deployed(nothingLanded([auth, unreadable]));

    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(rowsOf(dialog, "Failed · 2")).toEqual([
      `tdd✕${inlineWords(deployNoticeFor(auth, null))}`,
      `review✕${inlineWords(deployNoticeFor(unreadable, null))}`,
    ]);
    expect(dialog).not.toHaveTextContent(/Nothing was deployed/);
  });

  it("keeps a row for a refused skill beside one that reached one of two folders", async () => {
    const failure = {
      error: "hand-made-skill-folder" as const,
      names: ["tdd"],
      handMade: ["/Users/dev/.claude/skills/tdd"],
    };
    const no = refused("tdd", "hand-made-skill-folder");
    const dialog = await deployed({
      ...nothingLanded([
        failure,
        { error: "deploy-incomplete", names: ["review"] },
      ]),
      unfinished: true,
      report: inFolders(
        [no, { name: "review", state: "written" }],
        [no, { name: "review", state: "missing" }],
      ),
    });

    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(rowsOf(dialog, "Failed · 1")).toEqual([
      `tdd✕${inlineWords(deployNoticeFor(failure, null))}`,
    ]);
    expect(dialog).not.toHaveTextContent(/Nothing was deployed/);
    expect(
      within(dialog).getByRole("button", { name: "Retry deploy" }),
    ).toBeVisible();
  });

  it("states local edits in the bar and a hand-made folder on its own row", async () => {
    const failure = {
      error: "hand-made-skill-folder" as const,
      names: ["review"],
      handMade: ["/Users/dev/.claude/skills/review"],
    };
    const both = [
      refused("tdd", "deployed-diverged-from-lock"),
      refused("review", "hand-made-skill-folder"),
    ];
    const dialog = await deployed({
      ...nothingLanded([failure]),
      attention: [heldRow("tdd")],
      report: inFolders(both, both),
    });

    const held = heldDeployNotice({
      edited: ["tdd"],
      held: ["tdd"],
      nothingDeployed: true,
    });
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      plainText(held.message),
    );
    expect(rowsOf(dialog, "Attention · 1")).toEqual(["tdd"]);
    expect(rowsOf(dialog, "Failed · 1")).toEqual([
      `review✕${inlineWords(deployNoticeFor(failure, null))}`,
    ]);
    expect(
      within(dialog).getByRole("button", { name: "Overwrite and deploy" }),
    ).toBeVisible();
  });

  it("keeps a row with its own Overwrite and deploy for each skill with local edits in a repository", async () => {
    const dialog = await deployed({
      ...nothingLanded([]),
      target: { kind: "repo", repoPath: REPO },
      attention: [heldRow("tdd"), heldRow("review")],
    });

    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(rowsOf(dialog, "Attention · 2")).toEqual([
      expect.stringMatching(/^tddOverwrite and deploy⚠Local edits/),
      expect.stringMatching(/^reviewOverwrite and deploy⚠Local edits/),
    ]);
  });
});

describe("the Deploy skills Report: the notice of the last action", () => {
  const ROW = "Overwrite and deploy tdd";
  const HELD = refused("tdd", "deployed-diverged-from-lock");
  const NOTHING_WRITTEN = [HELD, refused("review", "operation-unfinished")];
  const ALL_REFUSED = inFolders(NOTHING_WRITTEN, NOTHING_WRITTEN);

  const STOPPED: BulkDeployReport = {
    ...nothingLanded([{ error: "deploy-incomplete", names: ["review"] }]),
    attention: [heldRow("tdd")],
    unfinished: true,
    report: inFolders(
      [HELD, { name: "review", state: "written" }],
      [HELD, { name: "review", state: "missing" }],
    ),
  };

  const retried = (
    report: BulkDeployReport["report"],
    landed: string[],
  ): RetryAnswer => ({
    body: {
      completed: { kind: "deploy", release: "v1.0.0", desired: ["review"] },
      report,
      landed,
    },
  });
  const BODY_REFUSED = {
    error: "invalid-body",
    message: "Nothing was deployed.",
    detail: "The request carries a target.",
  } as const;
  const ROW_REFUSED = barWords(
    deployNotice(
      new HttpError(
        400,
        BODY_REFUSED.message,
        BODY_REFUSED.error,
        BODY_REFUSED,
      ),
      null,
      ["tdd"],
    ),
  );
  const ROW_ANSWER: BulkDeployAnswer = { body: BODY_REFUSED, status: 400 };
  const RETRY_REFUSED = barWords(
    retryNotice(
      new HttpError(409, "refused", "retry-failed"),
      { kind: "deploy", release: "v1.0.0" },
      null,
    ),
  );

  const press = async (dialog: HTMLElement, name: string) =>
    userEvent.click(await within(dialog).findByRole("button", { name }));
  const alerts = (dialog: HTMLElement) =>
    within(dialog)
      .queryAllByRole("alert")
      .map((alert) => alert.textContent?.replace(/^✕/, ""));

  it("shows a failed Retry deploy in place of a row's failed Overwrite and deploy, and the row's again after its next press", async () => {
    const dialog = await deployed(STOPPED, {
      "/api/deploy/again": ROW_ANSWER,
      "/api/deploy/retry": { body: { error: "retry-failed" }, status: 409 },
    });
    await press(dialog, ROW);
    await waitFor(() => expect(alerts(dialog)).toEqual([ROW_REFUSED]));

    await press(dialog, "Retry deploy");
    await waitFor(() => expect(alerts(dialog)).toEqual([RETRY_REFUSED]));

    await press(dialog, ROW);
    await waitFor(() => expect(alerts(dialog)).toEqual([ROW_REFUSED]));
  });

  it("drops a row's failed Overwrite and deploy once Retry deploy succeeds", async () => {
    const landed: ReportSkill[] = [HELD, { name: "review", state: "written" }];
    const dialog = await deployed(STOPPED, {
      "/api/deploy/again": ROW_ANSWER,
      "/api/deploy/retry": retried(inFolders(landed, landed), ["review"]),
    });
    await press(dialog, ROW);
    await waitFor(() => expect(alerts(dialog)).toEqual([ROW_REFUSED]));

    await press(dialog, "Retry deploy");

    await waitFor(() =>
      expect(
        within(dialog).queryByRole("button", { name: "Retry deploy" }),
      ).toBeNull(),
    );
    expect(alerts(dialog)).toEqual([]);
  });

  it("shows the footer's failed Overwrite and deploy in place of a row's failed one", async () => {
    const unreachable = new TypeError("Failed to fetch");
    const again = [ROW_ANSWER];
    const dialog = await deployed(STOPPED, {
      "/api/deploy/retry": retried(ALL_REFUSED, []),
      "/api/deploy/again": () => {
        const answer = again.shift();
        if (answer === undefined) throw unreachable;
        return answer;
      },
    });
    await press(dialog, ROW);
    await waitFor(() => expect(alerts(dialog)).toEqual([ROW_REFUSED]));
    await press(dialog, "Retry deploy");

    await press(dialog, "Overwrite and deploy");

    const footerRefused = barWords(deployNotice(unreachable, null, ["tdd"]));
    expect(footerRefused).not.toBe(ROW_REFUSED);
    await waitFor(() => expect(alerts(dialog)).toContain(footerRefused));
    expect(alerts(dialog)).not.toContain(ROW_REFUSED);
  });

  it("drops a row's failed Overwrite and deploy once the footer's is refused, and lists the newest reason", async () => {
    const again = [
      ROW_ANSWER,
      {
        body: nothingLanded([{ error: "auth-required", names: ["tdd"] }]),
      },
    ];
    const dialog = await deployed(STOPPED, {
      "/api/deploy/retry": retried(ALL_REFUSED, []),
      "/api/deploy/again": () => again.shift() as BulkDeployAnswer,
    });
    await press(dialog, ROW);
    await waitFor(() => expect(alerts(dialog)).toEqual([ROW_REFUSED]));
    await press(dialog, "Retry deploy");

    await press(dialog, "Overwrite and deploy");

    await waitFor(() => expect(alerts(dialog)).not.toContain(ROW_REFUSED));
    expect(dialog).toHaveTextContent(
      inlineWords(
        deployNoticeFor({ error: "auth-required", names: ["tdd"] }, null),
      ),
    );
  });

  it("sends the newest receipt from the footer after a row was refused", async () => {
    const sent: unknown[] = [];
    const newest = { ...heldRow("tdd"), copyReceipt: "d".repeat(64) };
    const dialog = await deployed(STOPPED, {
      "/api/deploy/retry": retried(ALL_REFUSED, []),
      "/api/deploy/again": () => ({
        body: { ...nothingLanded([]), attention: [newest] },
      }),
    });
    await press(dialog, ROW);
    await within(dialog).findByRole("button", { name: ROW });
    await press(dialog, "Retry deploy");
    await press(dialog, "Overwrite and deploy");

    for (const [url, init] of vi.mocked(fetch).mock.calls) {
      if (url === "/api/deploy/again")
        sent.push(JSON.parse(String(init?.body)));
    }
    expect(sent).toEqual([
      expect.objectContaining({
        held: [{ name: "tdd", confirmedCopyReceipt: "a".repeat(64) }],
      }),
      expect.objectContaining({
        held: [{ name: "tdd", confirmedCopyReceipt: "d".repeat(64) }],
      }),
    ]);
  });
});
