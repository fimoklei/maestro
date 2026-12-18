import type { InventoryPrimitive } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  categoryFact,
  categoryMenu,
  setCategoryFromFoot,
  statusRegion,
  stubCategoryServer,
} from "../categories/category-server-test-helpers";
import { jsonResponse, openFootMenu, renderWithQuery } from "../test-utils";
import { ToastHost } from "../ui/toast";
import { SkillsPanel } from "./skills-panel";

// Set category on Skills: the pane's Category fact, the row's ⋮, the pane's
// foot and the selection bar, over a stubbed server that keeps its own list.

afterEach(() => {
  vi.unstubAllGlobals();
});

const skill = (name: string) =>
  ({
    type: "skill",
    name,
    description: `${name} description`,
    path: `.apm/skills/${name}`,
    pendingRelease: null,
  }) satisfies InventoryPrimitive;

const SKILLS = [skill("tdd"), skill("grill"), skill("research")];

const stubServer = (
  options: Omit<Parameters<typeof stubCategoryServer>[0], "primitives"> = {},
) => stubCategoryServer({ primitives: SKILLS, ...options });

function renderPanel() {
  return renderWithQuery(
    <MemoryRouter useTransitions={false} initialEntries={["/inventory/skills"]}>
      <SkillsPanel />
      <ToastHost />
    </MemoryRouter>,
  );
}

async function openPane(name: string) {
  await userEvent.click(await screen.findByRole("gridcell", { name }));
  return within(await screen.findByRole("complementary"));
}

describe("Set category on Skills", () => {
  it("shows each skill's category in the pane, or No category", async () => {
    stubServer({
      assignments: [{ type: "skill", name: "tdd", category: "Planning" }],
    });
    renderPanel();

    const tdd = await openPane("tdd");
    await waitFor(() =>
      expect(categoryFact(tdd)).toHaveTextContent("Planning"),
    );
    const grill = await openPane("grill");
    expect(categoryFact(grill)).toHaveTextContent("No category");
  });

  // #1744: the foot shows Deploy skill, its primary; the rest sit behind ⋯.
  it("puts Set category first behind the pane foot's ⋯", async () => {
    stubServer();
    renderPanel();

    const pane = await openPane("tdd");
    await pane.findByText("Category", { selector: "dt" });
    expect(pane.queryByRole("button", { name: "Set category" })).toBeNull();
    const menu = await openFootMenu(screen.getByRole("complementary"), "tdd");
    expect(menu.getAllByRole("menuitem")[0]).toHaveTextContent("Set category");
  });

  it("sets a category from the pane's foot and says so in the status region", async () => {
    const posts = stubServer({
      assignments: [{ type: "skill", name: "tdd", category: "Writing" }],
    });
    renderPanel();
    const pane = await openPane("tdd");

    await setCategoryFromFoot("tdd");
    const picker = categoryMenu("Set category for tdd");
    expect(
      picker.getByRole("option", { name: "Writing", selected: true }),
    ).toBeInTheDocument();
    await userEvent.click(picker.getByRole("option", { name: "Planning" }));

    expect(posts).toEqual([
      {
        url: "/api/categories/assign",
        body: { items: [{ type: "skill", name: "tdd" }], category: "Planning" },
      },
    ]);
    await waitFor(() =>
      expect(categoryFact(pane)).toHaveTextContent("Planning"),
    );
    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent("Category set for tdd."),
    );
    expect(
      screen.queryByRole("group", { name: "Set category for tdd" }),
    ).toBeNull();
    expect(pane.getByRole("button", { name: "Actions for tdd" })).toHaveFocus();
  });

  it("reaches Set category from the row's ⋮ by keyboard", async () => {
    stubServer();
    renderPanel();
    const row = (await screen.findByRole("gridcell", { name: "tdd" })).closest(
      "tr",
    );

    await userEvent.click(
      within(row as HTMLElement).getByRole("button", {
        name: "Actions for tdd",
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Set category" }),
    );

    const search = await screen.findByRole("combobox", {
      name: "Search categories",
    });
    await waitFor(() => expect(search).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    expect(
      screen.queryByRole("group", { name: "Set category for tdd" }),
    ).toBeNull();
    expect(screen.getByRole("complementary")).toBeInTheDocument();
  });

  it("adds a typed category at once and gives it to the skill", async () => {
    const posts = stubServer();
    renderPanel();
    const pane = await openPane("tdd");

    await setCategoryFromFoot("tdd");
    await userEvent.type(
      screen.getByRole("combobox", { name: "Search categories" }),
      "Docs",
    );
    await userEvent.click(
      screen.getByRole("option", { name: "Add category Docs" }),
    );

    await waitFor(() => expect(categoryFact(pane)).toHaveTextContent("Docs"));
    expect(posts.map((post) => post.body)).toEqual([
      { name: "Docs" },
      { items: [{ type: "skill", name: "tdd" }], category: "Docs" },
    ]);
  });

  it("removes a category with No category", async () => {
    const posts = stubServer({
      assignments: [{ type: "skill", name: "tdd", category: "Writing" }],
    });
    renderPanel();
    const pane = await openPane("tdd");

    await setCategoryFromFoot("tdd");
    await userEvent.click(screen.getByRole("option", { name: "No category" }));

    await waitFor(() =>
      expect(categoryFact(pane)).toHaveTextContent("No category"),
    );
    expect(posts.at(-1)?.body).toEqual({
      items: [{ type: "skill", name: "tdd" }],
      category: null,
    });
  });

  it("keeps the menu open with the refusal when the Harness no longer holds the skill", async () => {
    stubServer({
      assign: () => jsonResponse({ error: "item-not-found" }, 404),
    });
    renderPanel();
    const pane = await openPane("tdd");

    await setCategoryFromFoot("tdd");
    await userEvent.click(screen.getByRole("option", { name: "Planning" }));

    const picker = categoryMenu("Set category for tdd");
    expect(await picker.findByText("Category not set")).toBeInTheDocument();
    expect(categoryFact(pane)).toHaveTextContent("No category");
  });

  describe("the selection bar", () => {
    async function select(...names: string[]) {
      for (const name of names) {
        await userEvent.click(
          await screen.findByRole("checkbox", {
            name: `Select ${name}`,
          }),
        );
      }
    }

    it("sets one category on every selected skill, says so in the status region and settles each row", async () => {
      const posts = stubServer();
      renderPanel();
      await select("tdd", "grill");

      await userEvent.click(
        screen.getByRole("button", { name: "Set category" }),
      );
      await userEvent.click(
        categoryMenu("Set category for 2 skills").getByRole("option", {
          name: "Writing",
        }),
      );

      expect(posts.at(-1)?.body).toEqual({
        items: [
          { type: "skill", name: "tdd" },
          { type: "skill", name: "grill" },
        ],
        category: "Writing",
      });
      await waitFor(() =>
        expect(statusRegion()).toHaveTextContent("Category set for 2 skills."),
      );
      expect(document.querySelector("[data-sonner-toast]")).toBeNull();
      for (const name of ["tdd", "grill"]) {
        expect(
          screen.getByRole("gridcell", { name }).closest("tr"),
        ).toHaveAttribute("data-motion", "row-settle");
      }
    });

    it("clears the selection once the category is set, as Deploy does", async () => {
      stubServer();
      renderPanel();
      await select("tdd", "grill");

      await userEvent.click(
        screen.getByRole("button", { name: "Set category" }),
      );
      await userEvent.click(
        categoryMenu("Set category for 2 skills").getByRole("option", {
          name: "Writing",
        }),
      );

      await waitFor(() => expect(screen.queryByText("2 selected")).toBeNull());
      expect(
        screen.getByRole("checkbox", { name: "Select tdd" }),
      ).not.toBeChecked();
      expect(screen.getByRole("grid")).toHaveFocus();
    });

    it("marks the shared category, and nothing where the selected skills differ", async () => {
      stubServer({
        assignments: [
          { type: "skill", name: "tdd", category: "Writing" },
          { type: "skill", name: "grill", category: "Writing" },
          { type: "skill", name: "research", category: "Planning" },
        ],
      });
      renderPanel();
      await select("tdd", "grill");

      await userEvent.click(
        screen.getByRole("button", { name: "Set category" }),
      );
      expect(
        categoryMenu("Set category for 2 skills").getByRole("option", {
          name: "Writing",
          selected: true,
        }),
      ).toBeInTheDocument();
      await userEvent.keyboard("{Escape}");

      await select("research");
      await userEvent.click(
        screen.getByRole("button", { name: "Set category" }),
      );
      expect(
        categoryMenu("Set category for 3 skills").queryAllByRole("option", {
          selected: true,
        }),
      ).toEqual([]);
    });
  });
});
