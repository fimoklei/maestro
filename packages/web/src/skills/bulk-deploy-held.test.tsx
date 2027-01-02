import type {
  BulkDeployReport,
  DeployedPrimitive,
  ReportSkill,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { globalAnswer } from "../deploy-state/deploy-state-test-helpers";
import {
  chooseDeployTarget,
  findReportSummary,
  jsonResponse,
  renderWithQuery,
} from "../test-utils";
import { plainText } from "../ui/phrase";
import { BulkDeployAction } from "./bulk-deploy-action";
import { heldDeployNotice } from "./held-deploy-copy";

// A Global deploy held by local edits on an already-deployed skill (#1806).

afterEach(() => {
  vi.unstubAllGlobals();
});

const RECEIPTS = {
  "code-review": "a".repeat(64),
  "commit-message": "b".repeat(64),
};

const heldRow = (name: "code-review" | "commit-message") => ({
  name,
  error: "deployed-diverged-from-lock" as const,
  forceable: true,
  copyReceipt: RECEIPTS[name],
  blockingCopies: [
    {
      name: "commit-message",
      verdict: "local-edits" as const,
      folders: ["~/.claude/skills"],
    },
  ],
});

const refused = (name: string): ReportSkill => ({
  name,
  state: "refused",
  reason: "deployed-diverged-from-lock",
});
const bothRefused = [refused("code-review"), refused("commit-message")];

const HELD: BulkDeployReport = {
  target: { kind: "global" },
  deployed: [],
  attention: [heldRow("code-review"), heldRow("commit-message")],
  failed: [],
  report: {
    release: "v1.0.0",
    places: [
      {
        tool: "claude",
        path: "~/.claude/skills",
        detected: true,
        skills: bothRefused,
      },
      {
        tool: "codex",
        path: "~/.agents/skills",
        detected: true,
        skills: bothRefused,
      },
    ],
  },
};

const written = (name: string): ReportSkill => ({ name, state: "written" });
const both = [written("code-review"), written("commit-message")];

const DEPLOYED_AGAIN: BulkDeployReport = {
  target: { kind: "global" },
  deployed: [
    { name: "code-review", version: "v1.0.0" },
    { name: "commit-message", version: "v1.0.0" },
  ],
  attention: [],
  failed: [],
  report: {
    release: "v1.0.0",
    places: [
      {
        tool: "claude",
        path: "~/.claude/skills",
        detected: true,
        skills: both,
      },
      { tool: "codex", path: "~/.agents/skills", detected: true, skills: both },
    ],
  },
};

function stub(
  again: BulkDeployReport | "unanswered",
  run: { held: BulkDeployReport; current: string[] } = {
    held: HELD,
    current: [],
  },
) {
  // A skill in `current` is at the release in both folders: the plan skips it.
  const copies = run.current.map(
    (name): DeployedPrimitive => ({
      type: "skill",
      name,
      version: "v1.0.0",
    }),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/deploy-state/global")) {
        return jsonResponse(globalAnswer({ claude: copies, codex: copies }));
      }
      if (url.startsWith("/api/drift/global")) {
        return jsonResponse({ behind: [] });
      }
      if (url === "/api/deploy/bulk") return jsonResponse(run.held);
      if (url === "/api/deploy/again") {
        return again === "unanswered"
          ? new Promise<Response>(() => {})
          : jsonResponse(again);
      }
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

const lines = (dialog: HTMLElement) =>
  within(within(dialog).getByRole("group", { name: "Written to" }))
    .getAllByRole("listitem")
    .map((line) => line.textContent);

describe("Global deploy Report: held by local edits", () => {
  it("keeps a timed-out skill in the count when Overwrite and deploy is refused", async () => {
    const places = (skills: ReportSkill[]) => ({
      release: "v1.0.0",
      places: (HELD.report?.places ?? []).map((place) => ({
        ...place,
        skills,
      })),
    });
    stub(
      {
        target: { kind: "global" },
        deployed: [],
        attention: [],
        failed: [{ error: "operation-unfinished", names: ["commit-message"] }],
        report: places([
          {
            name: "commit-message",
            state: "refused",
            reason: "operation-unfinished",
          },
        ]),
      },
      {
        held: {
          ...HELD,
          attention: [heldRow("commit-message")],
          failed: [{ error: "deploy-timed-out", names: ["code-review"] }],
          report: places([
            refused("commit-message"),
            { name: "code-review", state: "not-confirmed" },
          ]),
        },
        current: [],
      },
    );
    const dialog = await deployToGlobal();

    const again = within(dialog).getByRole("button", {
      name: "Overwrite and deploy",
    });
    await userEvent.click(again);
    await waitFor(() => expect(again).not.toBeInTheDocument());

    expect(lines(dialog)).toEqual([
      "~/.claude/skills0 of 2 skills confirmed",
      "~/.agents/skills0 of 2 skills confirmed",
    ]);
  });

  it("states that nothing was written, why, and the one way out", async () => {
    stub(DEPLOYED_AGAIN);

    const dialog = await deployToGlobal();

    expect(await findReportSummary(dialog)).toHaveTextContent(
      "Deployed 0 of 2 skills to Global",
    );
    expect(lines(dialog)).toEqual([
      "~/.claude/skills0 of 2 skills deployed",
      "~/.agents/skills0 of 2 skills deployed",
    ]);
    const block = within(dialog).getByRole("alert");
    expect(block).toHaveTextContent(
      "Local edits" +
        plainText(
          heldDeployNotice({
            edited: ["commit-message"],
            held: ["code-review", "commit-message"],
            nothingDeployed: true,
          }).message,
        ) +
        "Select Overwrite and deploy to replace those edits with the latest release and deploy these 2 skills." +
        "Global skills deploy together, so local edits to commit-message also prevented code-review from being deployed.",
    );
    const heldSkills = within(dialog).getByRole("region", {
      name: "Attention · 2",
    });
    expect(
      within(heldSkills)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual(["code-review", "commit-message"]);
    expect(
      within(dialog).getAllByRole("button", { name: /^Overwrite and deploy/ }),
    ).toHaveLength(1);
    expect(
      within(dialog).getByRole("button", { name: "Overwrite and deploy" }),
    ).toBeVisible();
  });

  it("deploys every held skill under each held row's receipt in one action", async () => {
    stub(DEPLOYED_AGAIN);
    const dialog = await deployToGlobal();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Overwrite and deploy" }),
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
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Overwrite and deploy" }),
    ).not.toBeInTheDocument();
    const fetchMock = fetch as ReturnType<typeof vi.fn>;
    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === "/api/deploy/again",
    ) as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      target: { kind: "global" },
      held: [
        { name: "code-review", confirmedCopyReceipt: RECEIPTS["code-review"] },
        {
          name: "commit-message",
          confirmedCopyReceipt: RECEIPTS["commit-message"],
        },
      ],
    });
  });

  it("sends one deploy when Overwrite and deploy is pressed twice before the server answers", async () => {
    stub("unanswered");
    const dialog = await deployToGlobal();
    const again = within(dialog).getByRole("button", {
      name: "Overwrite and deploy",
    });

    await userEvent.click(again);
    expect(again).toBeInTheDocument();
    await userEvent.click(again);

    const sent = vi
      .mocked(fetch)
      .mock.calls.filter(([url]) => url === "/api/deploy/again");
    expect(sent).toHaveLength(1);
  });

  it("counts the skipped skill whose edits held the run in each folder once Overwrite and deploy ran", async () => {
    // The install rewrites the whole Selection, so the folders are read over it.
    stub(
      {
        ...DEPLOYED_AGAIN,
        deployed: [{ name: "code-review", version: "v1.0.0" }],
      },
      {
        held: { ...HELD, attention: [heldRow("code-review")] },
        current: ["commit-message"],
      },
    );
    const dialog = await deployToGlobal();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Overwrite and deploy" }),
    );

    await within(dialog).findByText("Deployed 2 of 2 skills to Global.");
    expect(
      within(dialog)
        .getAllByRole("heading", { level: 3 })
        .map((group) => group.textContent),
    ).toEqual(["Deployed · 2"]);
    expect(lines(dialog)).toEqual([
      "~/.claude/skills2 skills deployed",
      "~/.agents/skills2 skills deployed",
    ]);
  });
});
