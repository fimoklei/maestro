import type { BulkDeployReport, ReportSkill, WriteReport } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { globalAnswer } from "../deploy-state/deploy-state-test-helpers";
import {
  type FolderReport,
  writtenToLine,
} from "../deploy-state/written-to-copy";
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
import { plainText } from "../ui/phrase";
import { BulkDeployAction } from "./bulk-deploy-action";

// A Global deploy's Report opens with the folders it wrote (#1805).

afterEach(() => {
  vi.unstubAllGlobals();
});

const written = (name: string): ReportSkill => ({ name, state: "written" });

const outcome = (
  claude: ReportSkill[],
  codex: ReportSkill[] | null,
): WriteReport => ({
  release: "v1.0.0",
  places: [
    {
      tool: "claude",
      path: "~/.claude/skills",
      detected: true,
      skills: claude,
    },
    {
      tool: "codex",
      path: "~/.agents/skills",
      detected: codex !== null,
      skills: codex ?? [],
    },
  ],
});

const BOTH_WRITTEN = outcome(
  [written("code-review"), written("commit-message")],
  [written("code-review"), written("commit-message")],
);

const CODEX_SHORT = outcome(
  [written("code-review"), written("commit-message")],
  [written("code-review"), { name: "commit-message", state: "missing" }],
);

// One install wrote commit-message to the Claude Code folder only.
const ONE_SHORT: BulkDeployReport = {
  target: { kind: "global" },
  deployed: [{ name: "code-review", version: "v1.0.0" }],
  attention: [],
  failed: [{ error: "deploy-incomplete", names: ["commit-message"] }],
  unfinished: true,
  report: CODEX_SHORT,
};

const HELD_BESIDE_DEPLOYED: BulkDeployReport = {
  target: { kind: "global" },
  deployed: [{ name: "code-review", version: "v1.0.0" }],
  attention: [
    {
      name: "commit-message",
      error: "deployed-diverged-from-lock",
      forceable: true,
      copyReceipt: "b".repeat(64),
    },
  ],
  failed: [],
  report: outcome(
    [written("code-review"), written("commit-message")],
    [
      written("code-review"),
      { name: "commit-message", state: "not-updated", stillAt: "v0.9.0" },
    ],
  ),
};

const retryAnswer = (report: WriteReport, landed: string[]) =>
  stubResponse({
    body: {
      completed: {
        kind: "deploy",
        release: "v1.0.0",
        desired: ["code-review", "commit-message"],
      },
      report,
      landed,
    },
  } satisfies RetryAnswer);

function stub(
  report: BulkDeployReport,
  retry: () => Response = () =>
    retryAnswer(BOTH_WRITTEN, ["code-review", "commit-message"]),
  again: () => Response = () =>
    stubResponse({
      body: {
        target: { kind: "global" },
        deployed: [{ name: "commit-message", version: "v1.0.0" }],
        attention: [],
        failed: [],
        report: BOTH_WRITTEN,
      },
    } satisfies BulkDeployAnswer),
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/deploy-state/global")) {
        return jsonResponse(globalAnswer({ claude: [], codex: [] }));
      }
      if (url.startsWith("/api/drift/global")) {
        return jsonResponse({ behind: [] });
      }
      if (url === "/api/deploy/bulk") return jsonResponse(report);
      if (url === "/api/deploy/retry") return retry();
      if (url === "/api/deploy/again") return again();
      throw new Error(`Unexpected request: ${url}`);
    }),
  );
}

async function deployToGlobal() {
  renderWithQuery(
    <BulkDeployAction
      stagedNames={["code-review", "commit-message"]}
      repos={[]}
      registryReady
      onSelectionSpent={() => {}}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Deploy skills" }));
  const dialog = screen.getByRole("dialog");
  await chooseDeployTarget(dialog, /^Global/);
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

const writtenTo = (dialog: HTMLElement) =>
  within(dialog).getByRole("group", { name: "Written to" });

const lines = (dialog: HTMLElement) =>
  within(writtenTo(dialog))
    .getAllByRole("listitem")
    .map((line) => line.textContent);

const shortLine = (skills: ReportSkill[], retry: boolean) => {
  const folder: FolderReport = {
    tool: "codex",
    path: "~/.agents/skills",
    detected: true,
    skills,
  };
  const { fact, problem } = writtenToLine(folder, {
    statedElsewhere: new Set(),
    retry,
  });
  if (problem === null) throw new Error("The folder names no skill");
  return [
    folder.path,
    plainText(fact),
    "✕",
    problem.label,
    plainText(problem.message),
    plainText(problem.detail ?? ""),
  ].join("");
};

describe("Global deploy Report: Written to", () => {
  it("counts the skills each folder got, with no retry", async () => {
    stub({
      target: { kind: "global" },
      deployed: [
        { name: "code-review", version: "v1.0.0" },
        { name: "commit-message", version: "v1.0.0" },
      ],
      attention: [],
      failed: [],
      report: BOTH_WRITTEN,
    });

    const dialog = await deployToGlobal();

    expect(lines(dialog)).toEqual([
      "~/.claude/skills2 skills deployed",
      "~/.agents/skills2 skills deployed",
    ]);
    expect(
      within(writtenTo(dialog)).queryByRole("button"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Retry deploy" }),
    ).not.toBeInTheDocument();
  });

  it("never counts a skill the deploy refused as deployed, though its copy sits in the folder", async () => {
    const refused: ReportSkill = {
      name: "code-review",
      state: "refused",
      reason: "local-diverged-from-tag",
    };
    stub({
      target: { kind: "global" },
      deployed: [{ name: "commit-message", version: "v1.0.0" }],
      attention: [],
      failed: [{ error: "local-diverged-from-tag", names: ["code-review"] }],
      report: outcome(
        [refused, written("commit-message")],
        [refused, written("commit-message")],
      ),
    });

    const dialog = await deployToGlobal();

    expect(lines(dialog)).toEqual([
      "~/.claude/skills1 of 2 skills deployed",
      "~/.agents/skills1 of 2 skills deployed",
    ]);
    expect(within(dialog).getAllByText(/code-review/)).toHaveLength(1);
  });

  it("counts what is confirmed after a deploy that timed out, and names its skills only under Failed", async () => {
    const unknown: ReportSkill[] = ["code-review", "commit-message"].map(
      (name) => ({ name, state: "not-confirmed" }),
    );
    stub({
      target: { kind: "global" },
      deployed: [],
      attention: [],
      failed: [
        {
          error: "deploy-timed-out",
          names: ["code-review", "commit-message"],
        },
      ],
      report: outcome(unknown, unknown),
    });

    const dialog = await deployToGlobal();

    expect(lines(dialog)).toEqual([
      "~/.claude/skills0 of 2 skills confirmed",
      "~/.agents/skills0 of 2 skills confirmed",
    ]);
    expect(within(dialog).getAllByText(/code-review/)).toHaveLength(1);
  });

  it("names the undetected tool of a folder the deploy skipped", async () => {
    stub({
      target: { kind: "global" },
      deployed: [
        { name: "code-review", version: "v1.0.0" },
        { name: "commit-message", version: "v1.0.0" },
      ],
      attention: [],
      failed: [],
      report: outcome(
        [written("code-review"), written("commit-message")],
        null,
      ),
    });

    const dialog = await deployToGlobal();

    expect(lines(dialog)).toEqual([
      "~/.claude/skills2 skills deployed",
      "~/.agents/skillsCodex not detected · not written",
    ]);
  });

  it("names a missing skill under its folder alone, with Retry deploy in the footer", async () => {
    stub(ONE_SHORT);

    const dialog = await deployToGlobal();

    expect(await findReportSummary(dialog)).toHaveTextContent(
      "Deployed 1 of 2 skills to Global",
    );
    const short = shortLine(CODEX_SHORT.places[1]?.skills ?? [], true);
    expect(short).toContain("commit-message");
    expect(lines(dialog)).toEqual(["~/.claude/skills2 skills deployed", short]);
    expect(
      within(writtenTo(dialog)).queryByRole("button"),
    ).not.toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(
      "Some deployed skills are missing from the target.",
    );
    expect(
      within(dialog)
        .getAllByRole("heading", { level: 3 })
        .map((group) => group.textContent),
    ).toEqual(["Deployed · 1"]);
    expect(
      within(dialog).getByRole("button", { name: "Retry deploy" }),
    ).toBeVisible();
  });

  it("retries the unfinished deploy and reads the folders it then wrote", async () => {
    stub(ONE_SHORT);
    const dialog = await deployToGlobal();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Retry deploy" }),
    );

    await waitFor(() =>
      expect(lines(dialog)).toEqual([
        "~/.claude/skills2 skills deployed",
        "~/.agents/skills2 skills deployed",
      ]),
    );
    expect(await findReportSummary(dialog)).toHaveTextContent(
      "Deployed 2 of 2 skills to Global",
    );
    expect(
      within(dialog).queryByRole("button", { name: "Retry deploy" }),
    ).not.toBeInTheDocument();
    const fetchMock = fetch as ReturnType<typeof vi.fn>;
    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === "/api/deploy/retry",
    ) as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      target: { kind: "global" },
    });
  });

  it("keeps a skill the retry still left missing out of Deployed", async () => {
    stub(ONE_SHORT, () => retryAnswer(CODEX_SHORT, ["code-review"]));
    const dialog = await deployToGlobal();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Retry deploy" }),
    );

    await waitFor(() =>
      expect(
        within(dialog).queryByRole("button", { name: "Retry deploy" }),
      ).not.toBeInTheDocument(),
    );
    expect(await findReportSummary(dialog)).toHaveTextContent(
      "Deployed 1 of 2 skills to Global",
    );
    expect(lines(dialog)[1]).toBe(
      shortLine(CODEX_SHORT.places[1]?.skills ?? [], false),
    );
  });

  it("names a held skill in Attention alone, not under the folder it is short in", async () => {
    stub(HELD_BESIDE_DEPLOYED);

    const dialog = await deployToGlobal();

    expect(lines(dialog)).toEqual([
      "~/.claude/skills2 skills deployed",
      "~/.agents/skills1 of 2 skills deployed",
    ]);
  });

  it("reads the folders again after a row's own Overwrite and deploy", async () => {
    stub(HELD_BESIDE_DEPLOYED);
    const dialog = await deployToGlobal();

    await userEvent.click(
      within(dialog).getByRole("button", {
        name: "Overwrite and deploy commit-message",
      }),
    );

    await waitFor(() =>
      expect(lines(dialog)).toEqual([
        "~/.claude/skills2 skills deployed",
        "~/.agents/skills2 skills deployed",
      ]),
    );
  });

  describe("after Retry deploy and a row's Overwrite and deploy", () => {
    const UNFINISHED_BESIDE_HELD: BulkDeployReport = {
      ...HELD_BESIDE_DEPLOYED,
      deployed: [],
      failed: [{ error: "deploy-incomplete", names: ["code-review"] }],
      unfinished: true,
      report: CODEX_SHORT,
    };
    const press = async (dialog: HTMLElement, name: string) => {
      const button = within(dialog).getByRole("button", { name });
      await userEvent.click(button);
      await waitFor(() => expect(button).not.toBeInTheDocument());
    };
    const RETRY = "Retry deploy";
    const AGAIN = "Overwrite and deploy commit-message";

    it("shows the folders as Overwrite and deploy read them, when it came last", async () => {
      stub(UNFINISHED_BESIDE_HELD, () =>
        retryAnswer(CODEX_SHORT, ["code-review"]),
      );
      const dialog = await deployToGlobal();

      await press(dialog, RETRY);
      expect(lines(dialog)[1]).toBe("~/.agents/skills1 of 2 skills deployed");
      await press(dialog, AGAIN);

      expect(lines(dialog)[1]).toBe("~/.agents/skills2 skills deployed");
    });

    it("counts a skill the last reading shows written as deployed", async () => {
      stub(UNFINISHED_BESIDE_HELD, () => retryAnswer(CODEX_SHORT, []));
      const dialog = await deployToGlobal();

      await press(dialog, RETRY);
      await press(dialog, AGAIN);

      expect(await findReportSummary(dialog)).toHaveTextContent(
        "Deployed 2 of 2 skills to Global",
      );
      expect(
        within(dialog).getByRole("region", { name: "Deployed · 2" }),
      ).toHaveTextContent("code-review");
    });

    it("shows the folders as the retry read them, when it came last", async () => {
      stub(UNFINISHED_BESIDE_HELD, () =>
        retryAnswer(CODEX_SHORT, ["code-review"]),
      );
      const dialog = await deployToGlobal();

      await press(dialog, AGAIN);
      expect(lines(dialog)[1]).toBe("~/.agents/skills2 skills deployed");
      await press(dialog, RETRY);

      expect(lines(dialog)[1]).toBe(
        shortLine(CODEX_SHORT.places[1]?.skills ?? [], false),
      );
    });

    it("offers Retry deploy again when a press after the retry stops halfway", async () => {
      stub(
        UNFINISHED_BESIDE_HELD,
        () => retryAnswer(BOTH_WRITTEN, ["code-review"]),
        () =>
          stubResponse({
            body: {
              target: { kind: "global" },
              deployed: [],
              attention: [],
              failed: [
                { error: "deploy-incomplete", names: ["commit-message"] },
              ],
              unfinished: true,
              report: CODEX_SHORT,
            },
          } satisfies BulkDeployAnswer),
      );
      const dialog = await deployToGlobal();

      await press(dialog, RETRY);
      await press(dialog, AGAIN);

      expect(within(dialog).getByRole("button", { name: RETRY })).toBeVisible();
      expect(lines(dialog)[1]).toBe(
        shortLine(CODEX_SHORT.places[1]?.skills ?? [], true),
      );
    });

    it.each([
      ["fails", () => jsonResponse({ error: "internal" }, 500)],
      [
        "is refused",
        () =>
          stubResponse({
            body: {
              target: { kind: "global" },
              deployed: [],
              attention: HELD_BESIDE_DEPLOYED.attention,
              failed: [],
              report: outcome(
                [{ name: "code-review", state: "already-at-release" }],
                [{ name: "code-review", state: "missing" }],
              ),
            },
          } satisfies BulkDeployAnswer),
      ],
      [
        "returns no report",
        () =>
          stubResponse({
            body: {
              target: { kind: "global" },
              deployed: [{ name: "commit-message", version: "v1.0.0" }],
              attention: [],
              failed: [],
            },
          } satisfies BulkDeployAnswer),
      ],
    ])(
      "keeps the retry's reading when Overwrite and deploy %s",
      async (_, again) => {
        stub(
          UNFINISHED_BESIDE_HELD,
          () => retryAnswer(BOTH_WRITTEN, ["code-review"]),
          again,
        );
        const dialog = await deployToGlobal();

        await press(dialog, RETRY);
        await userEvent.click(
          within(dialog).getByRole("button", { name: AGAIN }),
        );
        await waitFor(() =>
          expect(
            within(dialog).queryByRole("button", { name: /Deploying/ }),
          ).not.toBeInTheDocument(),
        );

        expect(lines(dialog)[1]).toBe("~/.agents/skills2 skills deployed");
      },
    );
  });

  it("states a failed retry above the footer and keeps Retry deploy", async () => {
    stub(ONE_SHORT, () =>
      jsonResponse({ error: "retry-incomplete", message: "irrelevant" }, 502),
    );
    const dialog = await deployToGlobal();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Retry deploy" }),
    );

    const bar = await within(dialog).findByRole("alert");
    expect(bar).toBeVisible();
    expect(
      within(dialog)
        .getByRole("region", { name: "Deployed · 1" })
        .compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(dialog).getByRole("button", { name: "Retry deploy" }),
    ).toBeVisible();
  });
});
