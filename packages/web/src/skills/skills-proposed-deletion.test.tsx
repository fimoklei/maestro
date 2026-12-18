import type {
  HarnessPrimitiveType,
  HarnessStageRow,
  HarnessState,
  InventorySkill,
  PrimitiveDeletionCheck,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RELEASED, row, withStages } from "../harness/harness-flow-fixture";
import { HarnessRowProbe, paneFacts } from "../inventory/pane-test-helpers";
import { waitingChangeCopy } from "../inventory/waiting-change-copy";
import {
  floatHolding,
  focusByKeyboard,
  jsonResponse,
  noCategories,
  noRunningProposeRun,
  openFootMenu,
  openRowMenu,
  renderWithQuery,
  sentence,
} from "../test-utils";
import { plainText } from "../ui/phrase";
import { SkillsPanel } from "./skills-panel";

const deletionRow = (
  stage: HarnessStageRow["stage"],
  status: HarnessStageRow["status"],
) => row(stage, "tdd", status, { change: "deletion" });

const PROPOSAL: HarnessState = {
  ...withStages(RELEASED, {
    proposal: [deletionRow("pending-proposal", "not-yet-proposed")],
  }),
  waiting: [
    {
      type: "skill",
      name: "tdd",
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
      type: "skill",
      name: "tdd",
      stage: "pending-review",
      change: "deletion",
      renamedTo: null,
    },
  ],
};

const releaseWaiting = (change: "deletion" | "edit"): HarnessState => ({
  ...withStages(RELEASED, {
    release: [row("pending-release", "tdd", "not-yet-released", { change })],
  }),
  waiting: [
    {
      type: "skill",
      name: "tdd",
      stage: "pending-release",
      change,
      renamedTo: null,
    },
  ],
});

const TDD = {
  type: "skill",
  name: "tdd",
  description: "TDD loop",
  path: ".apm/skills/tdd",
  pendingRelease: null,
} satisfies InventorySkill;

const NOTHING_IN_CLONE = { skill: {}, prompt: {} } satisfies Record<
  HarnessPrimitiveType,
  Record<string, PrimitiveDeletionCheck>
>;

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderPanel(harness: HarnessState) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const none = noCategories(input);
      if (none) return none;
      const running = noRunningProposeRun(input);
      if (running !== null) return running;
      if (url.startsWith("/api/registry")) return jsonResponse({ repos: [] });
      if (url.startsWith("/api/inventory/primitives")) {
        return jsonResponse({
          primitives: [TDD],
          unreadTypes: [],
        });
      }
      if (url === "/api/harness/primitive/delete/check")
        return jsonResponse(NOTHING_IN_CLONE);
      if (url === "/api/harness") return jsonResponse(harness);
      return jsonResponse({}, 404);
    }),
  );
  return renderWithQuery(
    <MemoryRouter useTransitions={false} initialEntries={["/inventory"]}>
      <Routes>
        <Route path="/inventory" element={<SkillsPanel />} />
        <Route path="/harness" element={<HarnessRowProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function openPane() {
  await userEvent.click(await screen.findByRole("gridcell", { name: "tdd" }));
  return within(await screen.findByRole("complementary"));
}

describe("a skill whose deletion is proposed but not merged", () => {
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
      renderPanel(harness);
      const pane = await openPane();

      await waitFor(() =>
        expect(paneFacts(pane)).toContainEqual(["Latest release", "v0.5.0"]),
      );
      expect(paneFacts(pane)).toContainEqual(["Stage", stageName]);
      expect(paneFacts(pane)).toContainEqual(["Change", "Deletion"]);
      expect(pane.getByText(sentence(line))).toBeInTheDocument();

      await userEvent.click(pane.getByRole("link", { name: "Harness screen" }));

      expect(
        await screen.findByText(`harness opens ${stage} skill tdd`),
      ).toBeInTheDocument();
    },
  );

  it("reads as before while the Harness holds no deletion of it", async () => {
    renderPanel(
      withStages(RELEASED, {
        proposal: [row("pending-proposal", "tdd", "not-yet-proposed")],
      }),
    );
    const pane = await openPane();

    await waitFor(() =>
      expect(paneFacts(pane)).toContainEqual(["Latest release", "v0.5.0"]),
    );
    expect(pane.queryByText("Stage")).toBeNull();
    expect(pane.queryByText("Change")).toBeNull();
    expect(pane.queryByRole("link", { name: "Harness screen" })).toBeNull();
  });
});

async function rowMenuItems() {
  const items = (await openRowMenu("tdd"))
    .getAllByRole("menuitem")
    .map((item) => item.textContent);
  await userEvent.keyboard("{Escape}");
  return items;
}

const DELETION_STAGES = [
  ["Pending proposal", PROPOSAL],
  ["Pending review", REVIEW],
  ["Pending release", releaseWaiting("deletion")],
] as const;

describe("the actions offered on a skill whose deletion waits", () => {
  it.each(DELETION_STAGES)(
    "under %s, leads the pane foot with no primary and keeps Deploy skill behind its ⋯",
    async (_stage, harness) => {
      renderPanel(harness);
      const pane = await openPane();
      await waitFor(() =>
        expect(paneFacts(pane)).toContainEqual(["Change", "Deletion"]),
      );

      expect(pane.queryByRole("button", { name: "Deploy skill" })).toBeNull();
      const foot = await openFootMenu(screen.getByRole("complementary"), "tdd");
      expect(
        foot.getByRole("menuitem", { name: "Deploy skill" }),
      ).toBeInTheDocument();
    },
  );

  it.each(DELETION_STAGES)(
    "under %s, lists Deploy skill after Set category in the row menu",
    async (_stage, harness) => {
      renderPanel(harness);
      const pane = await openPane();
      await waitFor(() =>
        expect(paneFacts(pane)).toContainEqual(["Change", "Deletion"]),
      );

      expect((await rowMenuItems()).slice(0, 2)).toEqual([
        "Set category",
        "Deploy skill",
      ]);
    },
  );

  it.each([
    ["a waiting Edit", releaseWaiting("edit")],
    ["no waiting change", RELEASED],
  ] as const)(
    "with %s, keeps Deploy skill the primary and first row menu item",
    async (_case, harness) => {
      renderPanel(harness);
      const pane = await openPane();
      await waitFor(() =>
        expect(paneFacts(pane)).toContainEqual(["Latest release", "v0.5.0"]),
      );

      expect(pane.getByRole("button", { name: "Deploy skill" })).toHaveClass(
        "bg-gray-12",
      );
      expect((await rowMenuItems())[0]).toBe("Deploy skill");
    },
  );
});

describe("the Status hover card of a skill whose deletion waits", () => {
  it("names the deletion and its next step, as the detail pane does", async () => {
    renderPanel(PROPOSAL);
    await screen.findByRole("gridcell", { name: "tdd" });
    const line = waitingChangeCopy(TDD, PROPOSAL.waiting[0] ?? null)?.line;
    if (line === undefined) throw new Error("no waiting copy");

    focusByKeyboard(screen.getByRole("grid"));

    const card = floatHolding(
      await screen.findByText(sentence(plainText(line))),
    );
    expect(within(card).getByText("Pending proposal")).toBeInTheDocument();
    expect(within(card).getByText("Deletion")).toBeInTheDocument();
  });
});
