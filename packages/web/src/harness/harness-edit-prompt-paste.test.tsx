import type { CategoryList, HarnessState } from "@maestro/core";
import type { PromptFile } from "@maestro/core/prompt-file";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  jsonResponse,
  noRunningProposeRun,
  renderWithQuery,
} from "../test-utils";
import { openRowMenu, RELEASED, row, withStages } from "./harness-flow-fixture";
import { HarnessView } from "./harness-view";

const WORKING: PromptFile = {
  description: "Review a pull request.",
  text: "Review [PR LINK] for $ARGUMENTS.\n",
  example: "",
};

const CATEGORIES: CategoryList = {
  categories: [{ name: "Docs", skills: 0, prompts: 0 }],
  assignments: [],
};

const HARNESS: HarnessState = withStages(
  {
    ...RELEASED,
    freshness: {
      outcome: "fetched",
      lastFetchedAt: "2026-08-03T11:56:00.000Z",
    },
  },
  {
    proposal: [
      row("pending-proposal", "pr-review", "not-yet-proposed", {
        type: "prompt",
        path: ".maestro/prompts/pr-review.md",
        branch: "maestro/prompt.pr-review",
        onDisk: true,
      }),
    ],
  },
);

function stubServer() {
  const edits: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const running = noRunningProposeRun(input);
      if (running !== null) return running;
      if (url === "/api/harness/prompt/read") return jsonResponse(WORKING);
      if (url === "/api/harness/prompt/edit") {
        edits.push(JSON.parse(String(init?.body)));
        return jsonResponse({ name: "pr-review" });
      }
      if (url === "/api/categories") return jsonResponse(CATEGORIES);
      if (url.startsWith("/api/harness")) return jsonResponse(HARNESS);
      return jsonResponse({}, 404);
    }),
  );
  return { edits };
}

async function openEdit(user: ReturnType<typeof userEvent.setup>) {
  renderWithQuery(<HarnessView openPrimitive={null} written={null} />);
  const menu = await openRowMenu("pr-review", "Pending proposal", "prompt");
  await user.click(within(menu).getByRole("menuitem", { name: "Edit prompt" }));
  return screen.findByRole("dialog", { name: "Edit pr-review" });
}

const box = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole("textbox", { name: new RegExp(`^${name}`) });

const showPart = (
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  part: "Prompt text" | "Example",
) =>
  user.click(
    within(
      within(dialog).getByRole("group", { name: "Prompt text or example" }),
    ).getByRole("button", { name: part }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Harness — Edit prompt, pasting a prompt file", () => {
  it("fills Description and Example from the pasted front matter, suggests its category and keeps the name", async () => {
    const { edits } = stubServer();
    const user = userEvent.setup();
    const dialog = await openEdit(user);
    const text = box(dialog, "Prompt text");
    await user.clear(text);

    await user.paste(
      "---\nname: other-prompt\ndescription: Review it\nexample: |\n  Review #12.\nmetadata:\n  category: Rituals\n---\nGo.\n",
    );

    expect(text).toHaveValue("Go.\n");
    expect(box(dialog, "Description")).toHaveValue("Review it");
    await showPart(user, dialog, "Example");
    expect(box(dialog, "Example")).toHaveValue("Review #12.\n");

    const category = await within(dialog).findByRole("button", {
      name: "Category No category",
    });
    await user.click(category);
    expect(
      screen.getByRole("combobox", { name: "Search categories" }),
    ).toHaveValue("Rituals");
    await user.keyboard("{Escape}");

    await user.click(
      within(dialog).getByRole("button", { name: /^Edit prompt/ }),
    );
    await waitFor(() =>
      expect(edits).toEqual([
        {
          name: "pr-review",
          description: "Review it",
          text: "Go.\n",
          example: "Review #12.\n",
          read: WORKING,
        },
      ]),
    );
  });

  it("pastes plain text without front matter as it is", async () => {
    stubServer();
    const user = userEvent.setup();
    const dialog = await openEdit(user);
    const text = box(dialog, "Prompt text");
    await user.clear(text);

    await user.paste("Read the diff.\n");

    expect(text).toHaveValue("Read the diff.\n");
    expect(box(dialog, "Description")).toHaveValue(WORKING.description);
  });
});
