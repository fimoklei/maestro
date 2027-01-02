import type {
  BulkDeployReport,
  DeployedPrimitive,
  ReadDriftEntry,
  SkippedEntry,
  SupportedTool,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { globalAnswer } from "../deploy-state/deploy-state-test-helpers";
import {
  deployAttentionNotice,
  deployNoticeFor,
} from "../deploy-state/notice-copy";
import { SKILL_MARKS } from "../deploy-state/skill-mark";
import type {
  BulkDeployAnswer,
  DriftCheck,
  RepoDeployState,
} from "../server-answer-test-helpers";
import {
  chooseDeployTarget,
  expectDescription,
  expectTooltipCause,
  findReportSummary,
  jsonResponse,
  renderWithQuery,
  stubResponse,
} from "../test-utils";
import { plainText } from "../ui/phrase";
import { ToastHost } from "../ui/toast";
import { ScreenWritesContext } from "../ui/use-write-action";
import { BulkDeployAction } from "./bulk-deploy-action";

type ToolCopies = { tool: SupportedTool; primitives: DeployedPrimitive[] };

const NOTHING_RAN: BulkDeployReport = {
  target: { kind: "global" },
  deployed: [],
  attention: [],
  failed: [],
};

// The Global read from the tools it detects, each with its folder's copies.
const globalOf = (tools: ToolCopies[]) =>
  globalAnswer(
    Object.fromEntries(tools.map(({ tool, primitives }) => [tool, primitives])),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

// Stubs the reads (drift up to date; each tool holds the skills `deployed`
// names, nothing by default); the bulk route returns the test's `bulkReport`.
function stubReads(
  bulkReport: BulkDeployReport,
  deployed: string[] = [],
  read: { copy?: DeployedPrimitive["copy"]; behind?: string[] } = {},
) {
  const { copy, behind = [] } = read;
  const primitives = deployed.map(
    (name): DeployedPrimitive => ({
      type: "skill",
      name,
      version: "v1.0.0",
      ...(copy === undefined ? {} : { copy }),
    }),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("/api/deploy-state/global")) {
        return jsonResponse(
          globalAnswer({ claude: primitives, codex: primitives }),
        );
      }
      if (url.startsWith("/api/drift/global")) {
        return jsonResponse({
          behind: behind.map((name) => ({
            name,
            current: "v1.0.0",
            latest: "v1.2.0",
            reading: "older-tag",
          })),
        });
      }
      if (url === "/api/deploy/bulk") {
        return stubResponse({ body: bulkReport } satisfies BulkDeployAnswer);
      }
      if (url === "/api/deploy/again") {
        return stubResponse({
          body: {
            target: { kind: "global" },
            deployed: [{ name: "review", version: "v1.0.0" }],
            attention: [],
            failed: [],
          },
        } satisfies BulkDeployAnswer);
      }
      throw new Error(`Unexpected request: ${url}`);
    }),
  );
}

// The dialog's control shares the bar's name, so it is found inside the dialog.
async function openDialog() {
  await userEvent.click(screen.getByRole("button", { name: "Deploy skills" }));
  return screen.getByRole("dialog");
}

// A blocked deploy keeps its name, so wait for the block to lift.
const runnable = (dialog: HTMLElement) =>
  waitFor(() => {
    const button = within(dialog).getByRole("button", {
      name: /^Deploy skills?$/,
    });
    expect(button).not.toHaveAttribute("aria-disabled");
    return button;
  });

async function deploy(target: string | RegExp = /^Global/) {
  const dialog = await openDialog();
  await chooseDeployTarget(dialog, target);
  await userEvent.click(await runnable(dialog));
  return dialog;
}

// The cockpit's Select lists its options in a popover outside the dialog.
async function openTargets(dialog: HTMLElement) {
  await userEvent.click(
    within(dialog).getByRole("combobox", { name: "Target" }),
  );
  return screen.findAllByRole("option");
}

// The ✕ in the header and the footer's leave control share the name.
const footerClose = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole("button", { name: "Close" })
    .at(-1) as HTMLElement;

describe("BulkDeployAction", () => {
  it("deploys the staged skills to the chosen target and reports the result", async () => {
    stubReads({
      target: { kind: "global" },
      deployed: [
        { name: "tdd", version: "v1.0.0" },
        { name: "review", version: "v1.0.0" },
      ],
      attention: [],
      failed: [],
    });
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd", "review"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    await deploy();

    expect(
      await screen.findByText("Deployed 2 of 2 skills to Global."),
    ).toBeVisible();
    const fetchMock = fetch as ReturnType<typeof vi.fn>;
    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === "/api/deploy/bulk",
    ) as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      names: ["tdd", "review"],
      target: { kind: "global" },
    });
  });

  it("reports a clean run as deploys and skips, never as an update", async () => {
    stubReads(
      {
        target: { kind: "global" },
        deployed: [
          { name: "tdd", version: "v1.2.0" },
          { name: "research", version: "v0.3.0" },
        ],
        attention: [],
        failed: [],
      },
      ["review"],
    );
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd", "research", "review"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await deploy();

    expect(
      await within(dialog).findByText("Deployed 2 of 2 skills to Global."),
    ).toBeVisible();
    expect(
      within(dialog)
        .getAllByRole("heading", { level: 3 })
        .map((group) => group.textContent),
    ).toEqual(["Already up to date · 1", "Deployed · 2"]);
    const rows = within(dialog)
      .getAllByRole("listitem")
      .map((row) => row.textContent);
    expect(rows).toEqual(["review", "tddv1.2.0", "researchv0.3.0"]);
    expect(dialog).not.toHaveTextContent(/updated|latest/i);
  });

  it("says every skill is already up to date when the run sends none", async () => {
    stubReads(NOTHING_RAN, ["tdd", "review"]);
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd", "review"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    await deploy();

    expect(
      await screen.findByText("Every skill is already up to date on Global."),
    ).toBeVisible();
    const fetchMock = fetch as ReturnType<typeof vi.fn>;
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain(
      "/api/deploy/bulk",
    );
  });

  it("states each refused row as a single deploy would, with a way out only where one exists", async () => {
    stubReads({
      target: { kind: "global" },
      deployed: [],
      attention: [
        { name: "grill", error: "target-pinned-per-skill", forceable: false },
      ],
      failed: [
        { error: "no-supported-tool", names: ["research"] },
        {
          error: "destination-symlinked",
          names: ["tdd"],
          linked: {
            kind: "skill-folder",
            path: "/Users/dev/.claude/skills/tdd",
          },
        },
      ],
    });
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["grill", "research", "tdd"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await deploy();
    await findReportSummary(dialog);
    const row = (name: string) =>
      within(dialog)
        .getAllByRole("listitem")
        .find((item) => item.textContent?.startsWith(name)) as HTMLElement;

    expect(row("grill")).toHaveTextContent(
      "Pinned per skill" +
        "Select Remove skill for each skill on the Deploy-state screen. Then select Deploy skill to put them on one release.",
    );
    expect(within(row("grill")).queryByRole("button")).toBeNull();
    expect(row("research")).toHaveTextContent(
      "No supported tool" + "Install Claude Code or Codex, then deploy again.",
    );
    // #748: the exact rm, not "delete the linked folder".
    expect(row("tdd")).toHaveTextContent(
      "Linked skill folder" +
        "Run rm /Users/dev/.claude/skills/tdd and then deploy again." +
        "Deleting the link doesn't delete the folder it points to.",
    );
  });

  it("never says that nothing was deployed when one skill of six meets a hand-made skill folder", async () => {
    const landed = ["grill", "research", "review", "caveman", "docs"];
    const refused = {
      error: "hand-made-skill-folder" as const,
      names: ["tdd"],
      handMade: ["/Users/dev/.claude/skills/tdd"],
    };
    stubReads({
      target: { kind: "global" },
      deployed: landed.map((name) => ({ name, version: "v1.0.0" })),
      attention: [],
      failed: [refused],
    } satisfies BulkDeployReport);
    renderWithQuery(
      <BulkDeployAction
        stagedNames={[...landed, "tdd"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await deploy();
    expect(await findReportSummary(dialog)).toHaveTextContent(
      "Deployed 5 of 6 skills to Global",
    );

    const { label, message, detail } = deployNoticeFor(refused, null);
    const [row] = within(dialog).getAllByRole("listitem");
    expect(row).toHaveTextContent(
      `tdd✕${label}${plainText(message)}${plainText(detail ?? "")}`,
    );
    expect(dialog).not.toHaveTextContent(/Nothing was/);
  });

  it("names in a held row the skill whose copy its Overwrite and deploy replaces", async () => {
    const held = (name: string, holder: string) => ({
      name,
      error: "deployed-diverged-from-lock" as const,
      forceable: true,
      copyReceipt: "c".repeat(64),
      blockingCopies: [
        { name: holder, verdict: "local-edits" as const, folders: [] },
      ],
    });
    // grill deployed, so the run was not held whole: each held row keeps its
    // own Overwrite and deploy (a whole hold: bulk-deploy-held.test.tsx).
    stubReads({
      target: { kind: "global" },
      deployed: [{ name: "grill", version: "v1.0.0" }],
      attention: [held("tdd", "docs"), held("review", "review")],
      failed: [],
    } satisfies BulkDeployReport);
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd", "review", "grill"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await deploy();
    await findReportSummary(dialog);
    const [tdd, review] = within(dialog).getAllByRole("listitem");

    expect(tdd).toHaveTextContent(
      "docs has local edits. Select Overwrite and deploy to replace its edits with the latest release.",
    );
    expect(review).toHaveTextContent(
      "Select Overwrite and deploy to replace the local edits with the latest release.",
    );
  });

  it("names a held row by the skill's Edits in your clone", async () => {
    const edited: BulkDeployReport["attention"][number] = {
      name: "review",
      error: "deployed-diverged-from-lock",
      forceable: true,
      copyReceipt: "b".repeat(64),
    };
    stubReads(
      {
        target: { kind: "global" },
        deployed: [],
        attention: [edited],
        failed: [],
      } satisfies BulkDeployReport,
      ["review"],
      { copy: "edits-in-harness", behind: ["review"] },
    );
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["review"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await deploy();
    await findReportSummary(dialog);
    const review = within(dialog)
      .getAllByRole("listitem")
      .map((item) => item.textContent);

    const { label, message } = deployAttentionNotice(
      edited,
      SKILL_MARKS["edits-in-harness"],
    );
    expect(label).toBe("Edits in your clone");
    expect(review).toEqual([
      `reviewOverwrite and deploy⚠${label}${plainText(message)}`,
    ]);
  });

  it("reinstalls a diverged attention skill on its own row's receipt", async () => {
    stubReads({
      target: { kind: "global" },
      deployed: [{ name: "tdd", version: "v1.0.0" }],
      attention: [
        {
          name: "review",
          error: "deployed-diverged-from-lock",
          forceable: true,
          copyReceipt:
            "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        },
      ],
      failed: [],
    });
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd", "review"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    await deploy();
    await userEvent.click(
      await screen.findByRole("button", {
        name: /^overwrite and deploy review$/i,
      }),
    );

    const fetchMock = fetch as ReturnType<typeof vi.fn>;
    const forceCall = fetchMock.mock.calls.find(
      ([url]) => url === "/api/deploy/again",
    ) as unknown as [string, RequestInit];
    expect(JSON.parse(forceCall[1].body as string)).toEqual({
      target: { kind: "global" },
      held: [{ name: "review", confirmedCopyReceipt: "b".repeat(64) }],
    });
  });

  it("reads a reinstalled row as deployed in the Report, with no toast and no done sentence beside it", async () => {
    stubReads({
      target: { kind: "global" },
      deployed: [{ name: "tdd", version: "v1.0.0" }],
      attention: [
        {
          name: "review",
          error: "deployed-diverged-from-lock",
          forceable: true,
          copyReceipt: "b".repeat(64),
        },
      ],
      failed: [],
    });
    const region: string[] = [];
    renderWithQuery(
      <ScreenWritesContext.Provider
        value={{
          report: (write) => region.push(write),
          settle: () => {},
          open: () => {},
        }}
      >
        <BulkDeployAction
          stagedNames={["tdd", "review"]}
          repos={[]}
          registryReady
          onSelectionSpent={() => {}}
        />
        <ToastHost />
      </ScreenWritesContext.Provider>,
    );

    const dialog = await deploy();
    await userEvent.click(
      await within(dialog).findByRole("button", {
        name: "Overwrite and deploy review",
      }),
    );

    const deployed = await within(dialog).findByRole("region", {
      name: "Deployed · 2",
    });
    expect(within(deployed).getByText("review")).toBeVisible();
    expect(
      within(dialog).queryByRole("region", { name: /^Attention/ }),
    ).toBeNull();
    expect(
      within(dialog).queryByRole("button", {
        name: "Overwrite and deploy review",
      }),
    ).toBeNull();
    expect(
      within(dialog).getByText("Deployed 2 of 2 skills to Global."),
    ).toBeVisible();
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(screen.queryByText(/Deployed review/)).toBeNull();
    expect(region.at(-1)).toBe("");
  });

  const DIVERGED = (
    name: string,
    receipt: string,
  ): BulkDeployReport["attention"][number] => ({
    name,
    error: "deployed-diverged-from-lock",
    forceable: true,
    copyReceipt: receipt.repeat(64),
    blockingCopies: [{ name, verdict: "local-edits", folders: [] }],
  });
  const REPO_TARGET = { kind: "repo" as const, repoPath: "/projects/alpha" };
  const inRepo = (outcome: Partial<BulkDeployReport>): BulkDeployReport => ({
    target: REPO_TARGET,
    deployed: [],
    attention: [],
    failed: [],
    ...outcome,
  });

  async function pressing(answers: BulkDeployReport[]) {
    const sent: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("/api/deploy-state/global")) {
          return jsonResponse(globalAnswer({ claude: [], codex: [] }));
        }
        if (url.startsWith("/api/deploy-state?repo=")) {
          return jsonResponse({
            primitives: [],
            skipped: [],
          } satisfies RepoDeployState);
        }
        if (url.startsWith("/api/drift")) {
          return jsonResponse({ behind: [] } satisfies DriftCheck);
        }
        if (url === "/api/deploy/bulk") {
          return jsonResponse(
            inRepo({
              deployed: [{ name: "grill", version: "v1.0.0" }],
              attention: [DIVERGED("review", "a"), DIVERGED("tdd", "b")],
              failed: [{ error: "deployed-unreadable", names: ["docs"] }],
            }),
          );
        }
        if (url === "/api/deploy/again") {
          sent.push(JSON.parse(String(init?.body)));
          const body = answers.shift();
          if (body === undefined) throw new Error("No answer left");
          return stubResponse({ body } satisfies BulkDeployAnswer);
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["review", "tdd", "docs", "grill"]}
        repos={[{ path: REPO_TARGET.repoPath }]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );
    const dialog = await deploy(/alpha$/);
    await findReportSummary(dialog);
    const press = async () => {
      const button = within(dialog).getByRole("button", {
        name: "Overwrite and deploy review",
      });
      await userEvent.click(button);
      await waitFor(() =>
        expect(
          within(dialog).queryByRole("button", { name: "Deploying…" }),
        ).toBeNull(),
      );
    };
    const rows = () =>
      within(dialog)
        .getAllByRole("listitem")
        .map((item) => item.textContent ?? "");
    return { dialog, press, rows, sent };
  }

  it("shows a copy that changed after the Report opened on its row, and sends the new receipt on the next press", async () => {
    const unverified: BulkDeployReport["attention"][number] = {
      ...DIVERGED("review", "c"),
      error: "deployed-unverifiable",
      blockingCopies: [{ name: "review", verdict: "unverified", folders: [] }],
    };
    const { press, rows, sent } = await pressing([
      inRepo({ attention: [unverified] }),
      inRepo({ deployed: [{ name: "review", version: "v1.0.0" }] }),
    ]);
    const before = rows();

    await press();

    const refused = rows();
    const { label, message } = deployAttentionNotice(unverified, null);
    expect(refused[1]).toContain(`${label}${plainText(message)}`);
    expect(refused.toSpliced(1, 1)).toEqual(before.toSpliced(1, 1));

    await press();

    expect(sent).toEqual([
      {
        target: REPO_TARGET,
        held: [{ name: "review", confirmedCopyReceipt: "a".repeat(64) }],
      },
      {
        target: REPO_TARGET,
        held: [{ name: "review", confirmedCopyReceipt: "c".repeat(64) }],
      },
    ]);
  });

  it("keeps a row refused for another cause, with that cause, its button and its last receipt", async () => {
    const line = {
      error: "hand-made-skill-folder" as const,
      names: ["review"],
      handMade: ["/projects/alpha/.claude/skills/review"],
    };
    const { dialog, press, rows, sent } = await pressing([
      inRepo({ failed: [line] }),
      inRepo({ deployed: [{ name: "review", version: "v1.0.0" }] }),
    ]);

    await press();

    const { label, message } = deployNoticeFor(line, null);
    expect(rows()[1]).toContain(`${label}${plainText(message)}`);
    expect(
      within(dialog).getByRole("region", { name: "Attention · 2" }),
    ).toBeVisible();
    expect(within(dialog).queryByRole("alert")).toBeNull();

    await press();

    expect(sent[1]).toEqual(sent[0]);
    expect(
      within(dialog).getByRole("region", { name: "Deployed · 2" }),
    ).toHaveTextContent("review");
  });

  it("moves a row whose deploy stopped halfway to Failed", async () => {
    const line = { error: "deploy-incomplete" as const, names: ["review"] };
    const { dialog, press } = await pressing([
      inRepo({ failed: [line], unfinished: true }),
    ]);

    await press();

    expect(
      within(dialog).getByRole("region", { name: "Failed · 2" }),
    ).toHaveTextContent(plainText(deployNoticeFor(line, null).message));
    expect(
      within(dialog).getByRole("region", { name: "Attention · 1" }),
    ).toBeVisible();
  });

  it("holds Overwrite and deploy busy, every other one locked and the dialog open while it runs", async () => {
    const diverged = (name: string): BulkDeployReport["attention"][number] => ({
      name,
      error: "deployed-diverged-from-lock",
      forceable: true,
      copyReceipt: "b".repeat(64),
    });
    stubReads({
      target: { kind: "global" },
      deployed: [],
      attention: [diverged("review"), diverged("tdd")],
      failed: [],
    });
    const reads = fetch;
    let answer: (() => void) | undefined;
    const deployCalls = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) !== "/api/deploy/again") return reads(input, init);
        deployCalls();
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
        return reads(input, init);
      }),
    );
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["review"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await deploy();
    const again = await within(dialog).findByRole("button", {
      name: /^overwrite and deploy review$/i,
    });
    await userEvent.click(again);

    expect(again).toHaveAccessibleName("Deploying…");
    expect(again).toHaveAttribute("aria-busy", "true");
    expect(again).toHaveAttribute("aria-disabled", "true");
    const other = within(dialog).getByRole("button", {
      name: "Overwrite and deploy tdd",
    });
    expect(other).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(again);
    await userEvent.click(other);
    expect(deployCalls).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expectTooltipCause(
      within(dialog).getByRole("button", { name: /^(Cancel|Close)$/ }),
      "Deploying…",
    );

    answer?.();
    // The deployed row leaves Attention; the lock lifts from the rest.
    await vi.waitFor(() => expect(again).not.toBeInTheDocument());
    expect(
      within(dialog).getByRole("button", { name: "Overwrite and deploy tdd" }),
    ).not.toHaveAttribute("aria-disabled");
  });

  it("names why it cannot deploy while the registry has not answered", async () => {
    stubReads(NOTHING_RAN);
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd"]}
        repos={[]}
        registryReady={false}
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await openDialog();

    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Deploy skill" }),
      "Loading targets…",
    );
  });

  it("keeps the deploy unavailable until the chosen target's state has loaded", async () => {
    // This target's deploy-state read never resolves: the registry is ready, its
    // clean/behind data is not.
    let resolveDeployState: (() => void) | undefined;
    const stateLoaded = new Promise<void>((resolve) => {
      resolveDeployState = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/deploy-state?repo=")) {
          await stateLoaded;
          return jsonResponse({ primitives: [], skipped: [] });
        }
        if (url.startsWith("/api/drift?repo=")) {
          return jsonResponse({ behind: [] });
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd"]}
        repos={[{ path: "/repo" }]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await openDialog();
    await chooseDeployTarget(dialog, /repo$/);
    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Deploy skill" }),
      "Loading targets…",
    );

    resolveDeployState?.();
    expect(await runnable(dialog)).not.toHaveAttribute("aria-disabled");
  });

  it("still sends a skill missing from one detected tool during a global run", async () => {
    // tdd is up to date on Claude Code but never installed on Codex; a global run
    // must still reach Codex (#292).
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith("/api/deploy-state/global")) {
          return jsonResponse(
            globalAnswer({
              claude: [{ type: "skill", name: "tdd", version: "v1.0.0" }],
              codex: [],
            }),
          );
        }
        if (url.startsWith("/api/drift/global")) {
          return jsonResponse({ behind: [] });
        }
        if (url === "/api/deploy/bulk") {
          expect(JSON.parse(init?.body as string)).toEqual({
            names: ["tdd"],
            target: { kind: "global" },
          });
          return jsonResponse({
            target: { kind: "global" },
            deployed: [{ name: "tdd", version: "v1.0.0" }],
            attention: [],
            failed: [],
          });
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    await deploy();

    expect(
      await screen.findByText("Deployed 1 of 1 skill to Global."),
    ).toBeVisible();
  });

  it("names a repo target by its shortened label, never its absolute path", async () => {
    // An absolute path pushes the outcome off its row (#211).
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/deploy-state?repo=")) {
          return jsonResponse({ primitives: [], skipped: [] });
        }
        if (url.startsWith("/api/drift?repo=")) {
          return jsonResponse({ behind: [] });
        }
        if (url === "/api/deploy/bulk") {
          return jsonResponse({
            target: { kind: "repo", repoPath: "/Users/m/Projects/maestro" },
            deployed: [{ name: "tdd", version: "v1.0.0" }],
            attention: [],
            failed: [],
          });
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd"]}
        repos={[{ path: "/Users/m/Projects/maestro" }]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    await deploy(/Projects\/maestro$/);

    const heading = await findReportSummary(screen.getByRole("dialog"));
    expect(heading).toHaveTextContent("…/Projects/maestro");
    expect(heading).not.toHaveTextContent("/Users/m/Projects/maestro");
  });

  it("lists repo options by their shortened label, never their absolute path", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/deploy-state?repo=")) {
          return jsonResponse({ primitives: [], skipped: [] });
        }
        if (url.startsWith("/api/drift?repo=")) {
          return jsonResponse({ behind: [] });
        }
        if (url.startsWith("/api/deploy-state/global")) {
          return jsonResponse(globalAnswer({}));
        }
        if (url.startsWith("/api/drift/global")) {
          return jsonResponse({ behind: [] });
        }
        if (url === "/api/deploy/bulk") {
          return jsonResponse({
            target: {
              kind: "repo",
              repoPath: "/Users/m/Projects/harness",
            },
            deployed: [{ name: "tdd", version: "v1.0.0" }],
            attention: [],
            failed: [],
          });
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd"]}
        repos={[
          { path: "/Users/m/Projects/maestro" },
          { path: "/Users/m/Projects/harness" },
        ]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await openDialog();
    await chooseDeployTarget(dialog, "…/Projects/harness");
    await userEvent.click(await runnable(dialog));

    // The request still names the absolute path — it is what the deploy needs.
    const fetchMock = fetch as ReturnType<typeof vi.fn>;
    await vi.waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) => url === "/api/deploy/bulk"),
      ).toBe(true),
    );
    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === "/api/deploy/bulk",
    ) as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).target).toEqual({
      kind: "repo",
      repoPath: "/Users/m/Projects/harness",
    });
  });

  it("shows a distinct failure, never a green success, when the bulk request itself fails", async () => {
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
        if (url === "/api/deploy/bulk") {
          return new Response(
            JSON.stringify({
              error: "deploy-failed",
              message: "Server error.",
            }),
            { status: 500, headers: { "content-type": "application/json" } },
          );
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );

    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    await deploy();

    // A Notice, never zeroed counts that would read as a clean success (#292).
    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("Deploy to Global didn't run");
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog)
        .getByRole("combobox", { name: "Target" })
        .compareDocumentPosition(notice),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(
      notice.compareDocumentPosition(
        within(dialog).getByRole("button", { name: "Deploy skill" }),
      ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(notice).not.toHaveTextContent(/deployed/i);
    expect(notice).not.toHaveTextContent(/0 skipped/i);
  });

  it("stays open and unclosable while the deploy runs, then reads and closes", async () => {
    let answer: (() => void) | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/deploy-state/global")) {
          return jsonResponse(globalAnswer({ claude: [] }));
        }
        if (url.startsWith("/api/drift/global")) {
          return jsonResponse({ behind: [] });
        }
        if (url === "/api/deploy/bulk") {
          await new Promise<void>((resolve) => {
            answer = resolve;
          });
          return jsonResponse({
            target: { kind: "global" },
            deployed: [{ name: "tdd", version: "v1.0.0" }],
            attention: [],
            failed: [],
          });
        }
        throw new Error(`Unexpected request: ${url}`);
      }),
    );
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await deploy();

    expect(
      within(dialog).getByRole("button", { name: "Deploying…" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    answer?.();
    expect(
      await within(dialog).findByText("Deployed 1 of 1 skill to Global."),
    ).toBeVisible();
    const buttons = within(dialog).getAllByRole("button");
    expect(buttons.at(-1)).toBe(footerClose(dialog));
    expect(
      within(dialog).queryByRole("button", { name: /^Deploy skill|Cancel/ }),
    ).toBeNull();
    await userEvent.click(footerClose(dialog));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  describe("spending the selection", () => {
    const report: BulkDeployReport = {
      target: { kind: "global" },
      deployed: [{ name: "tdd", version: "v1.0.0" }],
      attention: [],
      failed: [],
    };

    function renderSpending() {
      const onSelectionSpent = vi.fn();
      renderWithQuery(
        <BulkDeployAction
          stagedNames={["tdd"]}
          repos={[]}
          registryReady
          onSelectionSpent={onSelectionSpent}
        />,
      );
      return onSelectionSpent;
    }

    it("spends the selection once the Report closes, never while it is open", async () => {
      stubReads(report);
      const onSelectionSpent = renderSpending();

      const dialog = await deploy();
      await within(dialog).findByText("Deployed 1 of 1 skill to Global.");
      expect(onSelectionSpent).not.toHaveBeenCalled();

      await userEvent.click(footerClose(dialog));
      expect(onSelectionSpent).toHaveBeenCalled();
    });

    it("spends the selection after a partial run, whose Report holds the recovery", async () => {
      stubReads({
        ...report,
        deployed: [],
        failed: [{ error: "deploy-failed", names: ["tdd"] }],
      });
      const onSelectionSpent = renderSpending();

      const dialog = await deploy();
      await findReportSummary(dialog);
      await userEvent.click(footerClose(dialog));

      expect(onSelectionSpent).toHaveBeenCalled();
    });

    it("keeps the selection when the dialog closes before a deploy", async () => {
      stubReads(report);
      const onSelectionSpent = renderSpending();

      const dialog = await openDialog();
      await userEvent.click(
        within(dialog).getByRole("button", { name: "Cancel" }),
      );

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(onSelectionSpent).not.toHaveBeenCalled();
    });

    it("keeps the selection when the bulk request did not run", async () => {
      stubReads(report);
      const reads = fetch;
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
          String(input) === "/api/deploy/bulk"
            ? jsonResponse({ error: "deploy-failed" }, 500)
            : reads(input, init),
        ),
      );
      const onSelectionSpent = renderSpending();

      const dialog = await deploy();
      await within(dialog).findByRole("alert");
      await userEvent.keyboard("{Escape}");

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(onSelectionSpent).not.toHaveBeenCalled();
    });
  });

  it("reports a partial run worst group first, a failed install as one row for every name", async () => {
    // One install carries the batch, so an install failure fails every name in it.
    stubReads(
      {
        target: { kind: "global" },
        deployed: [{ name: "grilling", version: "v1.0.0" }],
        attention: [
          {
            name: "review",
            error: "deployed-diverged-from-lock",
            forceable: true,
            copyReceipt:
              "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          },
        ],
        failed: [{ error: "deploy-failed", names: ["tdd", "caveman"] }],
      },
      ["docs"],
    );
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd", "caveman", "review", "grilling", "docs"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );

    const dialog = await deploy();

    expect(await findReportSummary(dialog)).toHaveTextContent(
      "Deployed 1 of 4 skills to Global",
    );
    const groups = within(dialog).getAllByRole("heading", { level: 3 });
    expect(groups.map((group) => group.textContent)).toEqual([
      "Failed · 2",
      "Attention · 1",
      "Already up to date · 1",
      "Deployed · 1",
    ]);
    expect(within(dialog).getByText("tdd, caveman")).toBeVisible();
  });
});

// The Skills pane's Deploy skill opens this dialog with one skill staged.
describe("BulkDeployAction — the target it deploys to", () => {
  const twoRepos = [{ path: "/projects/alpha" }, { path: "/projects/beta" }];

  function stubTools(tools: ToolCopies[]) {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/deploy-state/global")) {
        return jsonResponse(globalOf(tools));
      }
      if (url.startsWith("/api/drift")) {
        return jsonResponse({ behind: [] });
      }
      if (url.startsWith("/api/deploy-state")) {
        return jsonResponse({ primitives: [], skipped: [] });
      }
      return jsonResponse({
        target: { kind: "global" },
        deployed: [{ name: "tdd", version: "v1.0.0" }],
        attention: [],
        failed: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  const openOne = async (repos: { path: string }[]) => {
    renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd"]}
        repos={repos}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );
    return openDialog();
  };

  const sentTarget = (fetchMock: ReturnType<typeof vi.fn>) => {
    const call = fetchMock.mock.calls.find(
      ([url]) => url === "/api/deploy/bulk",
    ) as unknown as [string, RequestInit];
    return JSON.parse(call[1].body as string).target;
  };

  it("confirms one skill with the singular verb and object", async () => {
    stubTools([{ tool: "claude", primitives: [] }]);
    const dialog = await openOne([]);
    await chooseDeployTarget(dialog, /^Global/);

    expect(
      within(dialog).getByRole("heading", { name: "Deploy 1 skill" }),
    ).toBeInTheDocument();
    expect(await runnable(dialog)).toHaveTextContent("Deploy skill");
  });

  it("offers Global as the first target option", async () => {
    stubTools([{ tool: "claude", primitives: [] }]);
    const dialog = await openOne(twoRepos);

    const options = await openTargets(dialog);
    expect(options[0]).toHaveTextContent("Global");
  });

  // The Global folders a deploy writes, named by path before anything runs
  // (#134, #1798). Several tools read one folder, so the option names none.
  const writesTo = async (dialog: HTMLElement) =>
    within(
      await within(dialog).findByRole("group", { name: "Writes to" }),
    ).getAllByRole("listitem");

  it("lists both Global folders under Writes to on a two-tool machine", async () => {
    stubTools([
      { tool: "claude", primitives: [] },
      { tool: "codex", primitives: [] },
    ]);
    const dialog = await openOne(twoRepos);
    await openTargets(dialog);

    expect(
      await screen.findByRole("option", { name: "Global" }),
    ).not.toHaveAttribute("aria-disabled");
    await userEvent.click(screen.getByRole("option", { name: "Global" }));

    expect((await writesTo(dialog)).map((row) => row.textContent)).toEqual([
      "~/.claude/skills",
      "~/.agents/skills",
    ]);
  });

  it("marks an undetected tool's folder as not written on a one-tool machine", async () => {
    stubTools([{ tool: "claude", primitives: [] }]);
    const dialog = await openOne(twoRepos);
    await chooseDeployTarget(dialog, "Global");

    expect((await writesTo(dialog)).map((row) => row.textContent)).toEqual([
      "~/.claude/skills",
      "~/.agents/skills" + "Codex not detected · not written",
    ]);
  });

  it("lists no Global folders while a repository is the target", async () => {
    stubTools([{ tool: "claude", primitives: [] }]);
    const dialog = await openOne(twoRepos);
    await chooseDeployTarget(dialog, /projects\/alpha$/);
    await runnable(dialog);

    expect(
      within(dialog).queryByRole("group", { name: "Writes to" }),
    ).not.toBeInTheDocument();
  });

  it("disables the Global option, and the deploy waits for a target, when no tool is detected", async () => {
    stubTools([]);
    const dialog = await openOne([]);

    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Deploy skill" }),
      "Choose a target.",
    );
    await openTargets(dialog);
    expect(
      await screen.findByRole("option", {
        name: /Global \(no tool detected\)/,
      }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("names why the deploy cannot run when the chosen Global loses its last tool", async () => {
    let tools: ToolCopies[] = [{ tool: "claude", primitives: [] }];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/deploy-state/global")) {
          return jsonResponse(globalOf(tools));
        }
        return jsonResponse({ behind: [] });
      }),
    );
    const { queryClient } = renderWithQuery(
      <BulkDeployAction
        stagedNames={["tdd"]}
        repos={[]}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );
    const dialog = await openDialog();
    await chooseDeployTarget(dialog, /^Global/);
    expect(await runnable(dialog)).not.toHaveAttribute("aria-disabled");

    tools = [];
    await queryClient.invalidateQueries();

    await waitFor(() =>
      expectTooltipCause(
        within(dialog).getByRole("button", { name: "Deploy skill" }),
        "Install Claude Code or Codex and start it once to deploy skills globally.",
      ),
    );
  });

  it("deploys globally when Global is chosen even with repos present", async () => {
    const fetchMock = stubTools([{ tool: "claude", primitives: [] }]);
    const dialog = await openOne(twoRepos);
    await chooseDeployTarget(dialog, /^Global/);
    await userEvent.click(await runnable(dialog));

    await vi.waitFor(() =>
      expect(sentTarget(fetchMock)).toEqual({ kind: "global" }),
    );
  });

  // #48: a deploy refetches the target's deploy-state and its drift, or a
  // badge outlives the change that made it wrong.
  it("re-reads the chosen target's deploy-state and drift after a deploy", async () => {
    const fetchMock = stubTools([{ tool: "claude", primitives: [] }]);
    const dialog = await openOne([{ path: "/projects/alpha" }]);
    await chooseDeployTarget(dialog, /projects\/alpha$/);
    const run = await runnable(dialog);
    const reads = (prefix: string) =>
      fetchMock.mock.calls.filter(([url]) => String(url).startsWith(prefix))
        .length;
    const before = {
      state: reads("/api/deploy-state?repo="),
      drift: reads("/api/drift?repo="),
    };
    await userEvent.click(run);

    await vi.waitFor(() => {
      expect(reads("/api/deploy-state?repo=")).toBeGreaterThan(before.state);
      expect(reads("/api/drift?repo=")).toBeGreaterThan(before.drift);
    });
  });
});

// #1437: the reader chooses the target, and sees what the deploy will do.
describe("BulkDeployAction — no target until the reader chooses", () => {
  const twoRepos = [{ path: "/projects/alpha" }, { path: "/projects/beta" }];

  const skill = (name: string): DeployedPrimitive => ({
    type: "skill",
    name,
    version: "v1.0.0",
  });
  const behindEntry = (name: string, reading: ReadDriftEntry["reading"]) => ({
    name,
    current: "v1.0.0",
    latest: "v1.2.0",
    reading,
  });

  // Each tool and each repository holds the skills named for it; `behind` names
  // the skills every target reads as lagging (`reading`, older-tag by default);
  // `changedInRelease`, when set, gives every target a Release head naming them.
  function stubWorld(
    world: {
      tools?: Partial<Record<SupportedTool, string[]>>;
      repos?: Record<string, string[]>;
      behind?: string[];
      reading?: ReadDriftEntry["reading"];
      changedInRelease?: string[];
      skipped?: SkippedEntry[];
      globalStateHangs?: boolean;
      repoStateFails?: boolean;
      repoStateHangs?: boolean;
      unverifiedDrift?: boolean;
      driftFails?: boolean;
    } = {},
  ) {
    const {
      tools = { claude: [] },
      repos = {},
      behind = [],
      reading = "older-tag",
      skipped = [],
    } = world;
    const lagging = {
      behind: behind.map((name) => behindEntry(name, reading)),
    };
    const releaseHead = (names: string[]) =>
      world.changedInRelease === undefined
        ? {}
        : {
            releaseHead: {
              release: "v0.3.2",
              latestRelease: "v0.3.4",
              changed: world.changedInRelease.length,
              changedSkills: world.changedInRelease,
              selection: names,
              selected: names.length,
              comparedAt: "2026-09-12T10:00:00.000Z",
            },
          };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/deploy-state/global")) {
        if (world.globalStateHangs) {
          return new Promise<Response>(() => undefined);
        }
        const names = [...new Set(Object.values(tools).flat())];
        return jsonResponse(
          globalAnswer(
            Object.fromEntries(
              Object.entries(tools).map(([tool, held]) => [
                tool,
                held.map(skill),
              ]),
            ),
            { ...releaseHead(names), skipped },
          ),
        );
      }
      if (url.startsWith("/api/drift")) {
        if (world.driftFails) {
          throw new Error("check failed");
        }
        return jsonResponse(
          world.unverifiedDrift ? { ok: false, reason: "unverified" } : lagging,
        );
      }
      if (url.startsWith("/api/deploy-state?repo=")) {
        if (world.repoStateHangs) {
          return new Promise<Response>(() => undefined);
        }
        if (world.repoStateFails) {
          throw new Error("read failed");
        }
        const path = decodeURIComponent(url.split("repo=")[1] ?? "");
        const names = repos[path] ?? [];
        return jsonResponse({
          primitives: names.map(skill),
          skipped,
          ...releaseHead(names),
        });
      }
      return jsonResponse({
        target: { kind: "global" },
        deployed: [{ name: "tdd", version: "v1.0.0" }],
        attention: [],
        failed: [],
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  const open = async (repos: { path: string }[], stagedNames: string[]) => {
    renderWithQuery(
      <BulkDeployAction
        stagedNames={stagedNames}
        repos={repos}
        registryReady
        onSelectionSpent={() => {}}
      />,
    );
    return openDialog();
  };

  it("opens with no target, reads no repository and sends nothing", async () => {
    const fetchMock = stubWorld();
    const dialog = await open(twoRepos, ["tdd"]);

    expect(
      within(dialog).getByRole("combobox", { name: "Target" }),
    ).toHaveTextContent("Choose a target");
    const deployButton = within(dialog).getByRole("button", {
      name: "Deploy skill",
    });
    expectTooltipCause(deployButton, "Choose a target.");

    await userEvent.click(deployButton);

    const urls = fetchMock.mock.calls.map(([url]) => String(url));
    expect(urls.some((url) => url.startsWith("/api/deploy-state?repo="))).toBe(
      false,
    );
    expect(urls.some((url) => url.startsWith("/api/drift?repo="))).toBe(false);
    expect(urls).not.toContain("/api/deploy/bulk");
  });

  it("does not choose Global for the reader when it is the only target", async () => {
    stubWorld();
    const dialog = await open([], ["tdd"]);

    expect(
      within(dialog).getByRole("combobox", { name: "Target" }),
    ).toHaveTextContent("Choose a target");
    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Deploy skill" }),
      "Choose a target.",
    );
  });

  const groupNamed = (dialog: HTMLElement, name: string) =>
    within(dialog).getByRole("group", { name });

  it("keeps the plural label and its cause until a target is chosen", async () => {
    stubWorld();
    const dialog = await open(twoRepos, ["tdd", "review"]);

    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Deploy skills" }),
      "Choose a target.",
    );
  });

  it("lists the staged skills with no reading before a target is chosen", async () => {
    stubWorld();
    const dialog = await open(twoRepos, ["tdd", "review", "grilling"]);

    for (const name of ["tdd", "review", "grilling"]) {
      expect(within(dialog).getByText(name)).toBeVisible();
    }
    expect(
      within(dialog).queryByRole("group", {
        name: /^(To deploy|Already up to date)/,
      }),
    ).not.toBeInTheDocument();
  });

  it("splits the list into what is deployed and what stays, by the chosen target", async () => {
    stubWorld({
      tools: { claude: ["tdd", "review"] },
      behind: ["review"],
    });
    const dialog = await open([], ["tdd", "review", "grilling"]);

    await chooseDeployTarget(dialog, /^Global/);

    const stays = await within(dialog).findByRole("group", {
      name: "Already up to date · 1",
    });
    expect(within(stays).getByText("tdd")).toBeVisible();
    expectDescription(
      dialog,
      "Deploys 2 skills to Global. Deploy skips skills that are already up to date.",
    );
    expect(within(stays).queryByText(/skips/)).not.toBeInTheDocument();
    const changes = groupNamed(dialog, "To deploy · 2");
    expect(
      within(dialog)
        .getByRole("combobox", { name: "Target" })
        .compareDocumentPosition(changes) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(changes).getByText("review")).toBeVisible();
    expect(within(changes).getByText("grilling")).toBeVisible();
    // A behind skill is a deploy, never an update or a move to the latest.
    expect(
      within(dialog)
        .getAllByRole("group")
        .map((group) => group.querySelector("legend")?.textContent),
    ).toEqual(["To deploy · 2", "Already up to date · 1", "Writes to"]);
    expect(dialog).not.toHaveTextContent(/update|latest/i);
  });

  it("sends exactly the skills the dialog listed as to deploy", async () => {
    const fetchMock = stubWorld({
      tools: { claude: ["tdd", "review"] },
      behind: ["review"],
    });
    const dialog = await open([], ["tdd", "review", "grilling"]);
    await chooseDeployTarget(dialog, /^Global/);
    await within(dialog).findByRole("group", { name: "To deploy · 2" });

    await userEvent.click(await runnable(dialog));

    await vi.waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([url]) => url === "/api/deploy/bulk",
      ) as unknown as [string, RequestInit];
      expect(JSON.parse(call[1].body as string).names).toEqual([
        "review",
        "grilling",
      ]);
    });
  });

  it("marks nothing when the drift check could not verify the target", async () => {
    stubWorld({ tools: { claude: ["tdd"] }, unverifiedDrift: true });
    const dialog = await open([], ["tdd"]);

    await chooseDeployTarget(dialog, /^Global/);

    expect(
      await within(dialog).findByRole("group", { name: "To deploy · 1" }),
    ).toBeVisible();
    expect(
      within(dialog).queryByRole("group", { name: /^Already up to date/ }),
    ).not.toBeInTheDocument();
  });

  it("marks nothing while the chosen target's state is still loading", async () => {
    stubWorld({ repoStateHangs: true });
    const dialog = await open(twoRepos, ["tdd"]);

    await chooseDeployTarget(dialog, /projects\/alpha$/);

    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Deploy skill" }),
      "Loading targets…",
    );
    expect(
      within(dialog).queryByRole("group", {
        name: /^(To deploy|Already up to date)/,
      }),
    ).not.toBeInTheDocument();
  });

  it("marks a skill on Global only when it is up to date on every detected tool", async () => {
    stubWorld({ tools: { claude: ["tdd"], codex: [] } });
    const dialog = await open([], ["tdd"]);

    await chooseDeployTarget(dialog, /^Global/);

    expect(
      await within(dialog).findByRole("group", { name: "To deploy · 1" }),
    ).toBeVisible();
    expect(
      within(dialog).queryByRole("group", { name: /^Already up to date/ }),
    ).not.toBeInTheDocument();
  });

  it("replaces the marks with those of the next target the reader chooses", async () => {
    stubWorld({ repos: { "/projects/alpha": ["tdd"] } });
    const dialog = await open(twoRepos, ["tdd"]);

    await chooseDeployTarget(dialog, /projects\/alpha$/);
    expect(
      await within(dialog).findByRole("group", {
        name: "Already up to date · 1",
      }),
    ).toBeVisible();

    await chooseDeployTarget(dialog, /projects\/beta$/);
    expect(
      await within(dialog).findByRole("group", { name: "To deploy · 1" }),
    ).toBeVisible();
    expect(
      within(dialog).queryByRole("group", { name: /^Already up to date/ }),
    ).not.toBeInTheDocument();
  });

  it("marks nothing while the chosen target's state has not been read", async () => {
    stubWorld({ repoStateFails: true, repos: { "/projects/alpha": ["tdd"] } });
    const dialog = await open(twoRepos, ["tdd"]);

    await chooseDeployTarget(dialog, /projects\/alpha$/);

    expect(within(dialog).getByText("tdd")).toBeVisible();
    expect(
      within(dialog).queryByRole("group", {
        name: /^(To deploy|Already up to date)/,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("group", { name: /^Already up to date/ }),
    ).not.toBeInTheDocument();
    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Deploy skill" }),
      "Loading targets…",
    );
  });

  it("marks nothing while the Global state is still loading", async () => {
    stubWorld({ globalStateHangs: true });
    const dialog = await open([], ["tdd"]);

    await chooseDeployTarget(dialog, /^Global/);

    expectTooltipCause(
      within(dialog).getByRole("button", { name: "Deploy skill" }),
      "Loading targets…",
    );
    expect(
      within(dialog).queryByRole("group", {
        name: /^(To deploy|Already up to date)/,
      }),
    ).not.toBeInTheDocument();
  });

  it("marks a skill on Global up to date once it is current on every detected tool", async () => {
    stubWorld({ tools: { claude: ["tdd"], codex: ["tdd"] } });
    const dialog = await open([], ["tdd"]);

    await chooseDeployTarget(dialog, /^Global/);

    expect(
      await within(dialog).findByRole("group", {
        name: "Already up to date · 1",
      }),
    ).toBeVisible();
  });

  it.each(["behind", "no-longer-released"] as const)(
    "deploys a skill whose drift reads %s rather than skipping it",
    async (reading) => {
      stubWorld({
        tools: { claude: ["tdd"], codex: ["tdd"] },
        behind: ["tdd"],
        reading,
      });
      const dialog = await open([], ["tdd"]);

      await chooseDeployTarget(dialog, /^Global/);

      expect(
        await within(dialog).findByRole("group", { name: "To deploy · 1" }),
      ).toBeVisible();
    },
  );

  // The Release head answers first (#956): a skill the newest release changed
  // is never up to date, whatever the per-skill drift says.
  it.each<[RegExp, Parameters<typeof stubWorld>[0]]>([
    [/^Global/, { tools: { claude: ["tdd"] } }],
    [/projects\/alpha$/, { repos: { "/projects/alpha": ["tdd"] } }],
  ])("reads the Release head of %s before its drift", async (target, world) => {
    stubWorld({ ...world, changedInRelease: ["tdd"] });
    const dialog = await open(twoRepos, ["tdd"]);

    await chooseDeployTarget(dialog, target);

    expect(
      await within(dialog).findByRole("group", { name: "To deploy · 1" }),
    ).toBeVisible();
  });

  it("skips a skill the newest release left alone", async () => {
    stubWorld({ tools: { claude: ["tdd"] }, changedInRelease: [] });
    const dialog = await open([], ["tdd"]);

    await chooseDeployTarget(dialog, /^Global/);

    expect(
      await within(dialog).findByRole("group", {
        name: "Already up to date · 1",
      }),
    ).toBeVisible();
  });

  it.each([
    ["could not verify", { unverifiedDrift: true }],
    ["request failed", { driftFails: true }],
  ])(
    "deploys a skill the newest release left alone where the check %s",
    async (_, check) => {
      stubWorld({ tools: { claude: ["tdd"] }, changedInRelease: [], ...check });
      const dialog = await open([], ["tdd"]);

      await chooseDeployTarget(dialog, /^Global/);

      expect(
        await within(dialog).findByRole("group", { name: "To deploy · 1" }),
      ).toBeVisible();
    },
  );

  // Attention colours a target's reading; it never decides what a run deploys (#792).
  it("plans the same when the target holds an entry needing attention", async () => {
    stubWorld({
      tools: { claude: ["tdd"] },
      skipped: [
        {
          reason: "unmanageable-skill",
          virtualPath: "skills/other",
          packageType: "claude_skill",
        },
      ],
    });
    const dialog = await open([], ["tdd", "lint"]);

    await chooseDeployTarget(dialog, /^Global/);

    expect(
      await within(dialog).findByRole("group", {
        name: "Already up to date · 1",
      }),
    ).toHaveTextContent("tdd");
    expect(groupNamed(dialog, "To deploy · 1")).toHaveTextContent("lint");
  });
});
