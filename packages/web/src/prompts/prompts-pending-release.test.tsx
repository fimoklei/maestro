import type {
  HarnessState,
  InventoryPrimitive,
  WaitingChange,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HarnessRowProbe, paneFacts } from "../inventory/pane-test-helpers";
import {
  jsonResponse,
  noCategories,
  renderWithQuery,
  sentence,
} from "../test-utils";
import { PromptsPanel } from "./prompts-panel";

const prompt = (
  name: string,
  pendingRelease: InventoryPrimitive["pendingRelease"],
) =>
  ({
    type: "prompt",
    name,
    description: "",
    path: `.maestro/prompts/${name}.md`,
    pendingRelease,
    text: "Review it.\n",
    example: "",
    nameValid: true,
  }) satisfies InventoryPrimitive;

const HARNESS = {
  origin: "github.com/acme/harness",
  latestRelease: { known: true, version: "v1.4.0" },
} satisfies Partial<HarnessState>;

const waitingOf = (
  primitives: readonly InventoryPrimitive[],
): WaitingChange[] =>
  primitives.flatMap(({ type, name, pendingRelease }) =>
    pendingRelease === null
      ? []
      : [
          {
            type,
            name,
            stage: "pending-release",
            change: pendingRelease.change,
            renamedTo: pendingRelease.renamedTo,
          },
        ],
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderPanel(primitives: readonly InventoryPrimitive[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const none = noCategories(input);
      if (none) return none;
      if (url === "/api/harness")
        return jsonResponse({ ...HARNESS, waiting: waitingOf(primitives) });
      if (url === "/api/harness/primitive/delete/check")
        return jsonResponse({ skill: {}, prompt: {} });
      return jsonResponse({ primitives, unreadTypes: [] });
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

async function openPane(name: string) {
  await userEvent.click(
    await within(await screen.findByRole("grid")).findByRole("gridcell", {
      name,
    }),
  );
  return within(await screen.findByRole("complementary"));
}

describe("a prompt whose merged change waits for a release", () => {
  it("shows Stage and Change, then links the Harness screen to its Pending release row", async () => {
    renderPanel([
      prompt("pr-review", {
        change: "edit",
        renamedTo: null,
        defaultBranch: "main",
      }),
    ]);
    const pane = await openPane("pr-review");

    await waitFor(() =>
      expect(paneFacts(pane)).toEqual([
        ["Type", "Prompt"],
        ["Stage", "Pending release"],
        ["Change", "Edit"],
        ["Latest release", "v1.4.0"],
        ["Path", ".maestro/prompts/pr-review.md"],
        ["Category", "No category"],
      ]),
    );
    expect(
      pane.getByText(
        sentence(
          "Select Create a release on the Harness screen to publish the change.",
        ),
      ),
    ).toBeInTheDocument();

    await userEvent.click(pane.getByRole("link", { name: "Harness screen" }));

    expect(
      await screen.findByText("harness opens pending-release prompt pr-review"),
    ).toBeInTheDocument();
  });

  it("reads Deletion and asks to publish the deletion", async () => {
    renderPanel([
      prompt("standup", {
        change: "deletion",
        renamedTo: null,
        defaultBranch: "main",
      }),
    ]);
    const pane = await openPane("standup");

    expect(paneFacts(pane)).toContainEqual(["Change", "Deletion"]);
    expect(
      pane.getByText(
        sentence(
          "Select Create a release on the Harness screen to publish the deletion.",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("names the new name in the next release for a rename, and opens the row under the new name", async () => {
    renderPanel([
      prompt("pr-review", {
        change: "rename",
        renamedTo: "pr-check",
        defaultBranch: "trunk",
      }),
    ]);
    const pane = await openPane("pr-review");

    expect(paneFacts(pane)).toContainEqual(["Change", "Rename"]);
    expect(
      pane.getByText(
        sentence(
          "This prompt was renamed to pr-check in the next release. Select Create a release on the Harness screen to publish it.",
        ),
      ),
    ).toBeInTheDocument();

    await userEvent.click(pane.getByRole("link", { name: "Harness screen" }));

    expect(
      await screen.findByText("harness opens pending-release prompt pr-check"),
    ).toBeInTheDocument();
  });

  it("shows no Stage, Change or Harness link while nothing waits", async () => {
    renderPanel([prompt("pr-review", null)]);
    const pane = await openPane("pr-review");

    expect(pane.queryByText("Stage")).toBeNull();
    expect(pane.queryByText("Change")).toBeNull();
    expect(pane.queryByRole("link", { name: "Harness screen" })).toBeNull();
  });
});
