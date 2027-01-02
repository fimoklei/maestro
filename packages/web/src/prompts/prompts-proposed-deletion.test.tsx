import type {
  HarnessStageRow,
  HarnessState,
  InventoryPrimitive,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RELEASED, row, withStages } from "../harness/harness-flow-fixture";
import { HarnessRowProbe, paneFacts } from "../inventory/pane-test-helpers";
import type {
  DeletionChecks,
  HarnessAnswer,
  InventoryAnswer,
} from "../server-answer-test-helpers";
import {
  noCategories,
  openRowMenu,
  renderWithQuery,
  sentence,
  stubResponse,
} from "../test-utils";
import { PromptsPanel } from "./prompts-panel";

const STANDUP = {
  type: "prompt",
  name: "standup",
  description: "",
  path: ".maestro/prompts/standup.md",
  pendingRelease: null,
  text: "Summarise yesterday.\n",
  example: "",
  nameValid: true,
} satisfies InventoryPrimitive;

const deletionRow = (
  stage: HarnessStageRow["stage"],
  status: HarnessStageRow["status"],
) =>
  row(stage, "standup", status, {
    type: "prompt",
    path: STANDUP.path,
    branch: "maestro/prompt.standup",
    change: "deletion",
  });

const PROPOSAL: HarnessState = {
  ...withStages(RELEASED, {
    proposal: [deletionRow("pending-proposal", "not-yet-proposed")],
  }),
  waiting: [
    {
      type: "prompt",
      name: "standup",
      stage: "pending-proposal",
      change: "deletion",
      renamedTo: null,
    },
  ],
};

const REVIEW: HarnessState = {
  ...withStages(RELEASED, {
    review: [deletionRow("pending-review", "waiting-for-review")],
  }),
  waiting: [
    {
      type: "prompt",
      name: "standup",
      stage: "pending-review",
      change: "deletion",
      renamedTo: null,
    },
  ],
};

const NOTHING_IN_CLONE: DeletionChecks = { skill: {}, prompt: {} };

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderPanel(
  harness: HarnessAnswer,
  prompt: InventoryPrimitive = STANDUP,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const none = noCategories(input);
      if (none) return none;
      if (url === "/api/harness") return stubResponse(harness);
      if (url === "/api/harness/primitive/delete/check")
        return stubResponse({ body: NOTHING_IN_CLONE });
      return stubResponse({
        body: { primitives: [prompt], unreadTypes: [] },
      } satisfies InventoryAnswer);
    }),
  );
  return renderWithQuery(
    <MemoryRouter
      useTransitions={false}
      initialEntries={["/inventory/prompts"]}
    >
      <Routes>
        <Route path="/inventory/prompts" element={<PromptsPanel />} />
        <Route path="/harness" element={<HarnessRowProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function openPane() {
  await userEvent.click(
    await within(await screen.findByRole("grid")).findByRole("gridcell", {
      name: "standup",
    }),
  );
  return within(await screen.findByRole("complementary"));
}

describe("a prompt whose deletion is proposed but not merged", () => {
  it.each([
    [
      "Pending proposal",
      PROPOSAL,
      "pending-proposal",
      "To also delete it from the Harness, select Propose change on the Harness screen.",
    ],
    [
      "Pending review",
      REVIEW,
      "pending-review",
      "The deletion is waiting for review. See its pull request on the Harness screen.",
    ],
  ] as const)(
    "shows Stage %s and Change Deletion, then links its Harness row",
    async (stageName, harness, stage, line) => {
      renderPanel({ body: harness });
      const pane = await openPane();

      await waitFor(() =>
        expect(paneFacts(pane)).toEqual([
          ["Type", "Prompt"],
          ["Stage", stageName],
          ["Change", "Deletion"],
          ["Latest release", "v0.5.0"],
          ["Path", ".maestro/prompts/standup.md"],
          ["Category", "No category"],
        ]),
      );
      expect(pane.getByText(sentence(line))).toBeInTheDocument();

      await userEvent.click(pane.getByRole("link", { name: "Harness screen" }));

      expect(
        await screen.findByText(`harness opens ${stage} prompt standup`),
      ).toBeInTheDocument();
    },
  );

  it("shows no Stage or Change while the Harness can't be read, a merged change included", async () => {
    renderPanel(
      { brokenBody: RELEASED, status: 500 },
      {
        ...STANDUP,
        pendingRelease: {
          change: "deletion",
          renamedTo: null,
          defaultBranch: "main",
        },
      },
    );
    const pane = await openPane();

    await waitFor(() =>
      expect(paneFacts(pane)).toContainEqual([
        "Path",
        ".maestro/prompts/standup.md",
      ]),
    );
    expect(pane.queryByText("Stage")).toBeNull();
    expect(pane.queryByText("Change")).toBeNull();
  });
});

describe("Edit prompt on a prompt whose deletion waits", () => {
  it.each([
    ["Pending proposal", PROPOSAL],
    ["Pending review", REVIEW],
  ] as const)(
    "under %s, leaves the row menu and shows disabled at the foot",
    async (_stage, harness) => {
      renderPanel({ body: harness });
      const pane = await openPane();
      await waitFor(() =>
        expect(paneFacts(pane)).toContainEqual(["Change", "Deletion"]),
      );

      expect(pane.getByRole("button", { name: "Edit prompt" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      const menu = await openRowMenu("standup");
      expect(
        menu.getByRole("menuitem", { name: "Copy prompt" }),
      ).toBeInTheDocument();
      expect(menu.queryByRole("menuitem", { name: "Edit prompt" })).toBeNull();
    },
  );

  it("stays offered while only an edit waits under Pending proposal", async () => {
    renderPanel({
      body: withStages(RELEASED, {
        proposal: [
          row("pending-proposal", "standup", "not-yet-proposed", {
            type: "prompt",
            change: "edit",
          }),
        ],
      }),
    });
    const pane = await openPane();
    await waitFor(() =>
      expect(paneFacts(pane)).toContainEqual(["Latest release", "v0.5.0"]),
    );

    expect(
      pane.getByRole("button", { name: "Edit prompt" }),
    ).not.toHaveAttribute("aria-disabled");
    const menu = await openRowMenu("standup");
    expect(
      menu.getByRole("menuitem", { name: "Edit prompt" }),
    ).toBeInTheDocument();
  });
});
