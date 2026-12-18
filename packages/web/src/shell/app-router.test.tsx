import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, renderWithQuery } from "../test-utils";
import { AppRoutes } from "./app-router";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubEmptyServer() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      jsonResponse(
        { ok: true, repos: [], primitives: [], skipped: [], behind: [] },
        200,
      ),
    ),
  );
}

function renderAt(path: string) {
  return renderWithQuery(
    <MemoryRouter useTransitions={false} initialEntries={[path]}>
      <Link to="/welcome/connect">Go to connect</Link>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe("AppRoutes", () => {
  it.each([
    "/",
    "/inventory/skills",
    "/inventory/prompts",
    "/repositories",
    "/harness",
  ])(
    "holds one table screen on %s, so the view keys in its URL are its own",
    async (path) => {
      stubEmptyServer();
      renderAt(path);

      await screen.findByRole("heading", { level: 1 });
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    },
  );

  it("lands on the Deploy-state view at the root route", async () => {
    stubEmptyServer();
    renderAt("/");

    expect(
      await screen.findByRole("heading", { name: /deploy-state/i }),
    ).toBeInTheDocument();
  });

  it.each([
    ["/", "Deploy-state · Maestro"],
    ["/inventory", "Skills · Maestro"],
    ["/inventory/", "Skills · Maestro"],
    ["/inventory/skills", "Skills · Maestro"],
    ["/inventory/prompts", "Prompts · Maestro"],
    ["/inventory/hooks", "Skills · Maestro"],
    ["/repositories", "Repositories · Maestro"],
    ["/harness", "Harness · Maestro"],
    ["/settings/harness-location", "Harness location · Settings · Maestro"],
    ["/settings/appearance", "Appearance · Settings · Maestro"],
    ["/welcome", "No Harness connected · Maestro"],
    ["/welcome/connect", "Connect a Harness · Maestro"],
  ])("titles the document of %s as %s", async (path, title) => {
    stubEmptyServer();
    document.title = "Maestro";
    renderAt(path);

    await waitFor(() => expect(document.title).toBe(title));
  });

  it.each(["/inventory", "/inventory/hooks"])(
    "opens Skills from %s",
    async (path) => {
      stubEmptyServer();
      renderAt(path);

      expect(
        await screen.findByRole("heading", { level: 1, name: "Skills" }),
      ).toBeInTheDocument();
      // The sidebar marks the entry whose path is shown: /inventory/skills.
      const navigation = screen.getByRole("complementary", {
        name: "Navigation",
      });
      expect(
        within(navigation).getByRole("button", { name: "Skills" }),
      ).toHaveAttribute("aria-current", "page");
    },
  );

  it("opens Prompts, after Skills in the sidebar, from /inventory/prompts", async () => {
    stubEmptyServer();
    renderAt("/inventory/prompts");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Prompts" }),
    ).toBeInTheDocument();
    const inventory = screen.getByRole("navigation", { name: "Inventory" });
    expect(
      within(inventory)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Skills", "Prompts"]);
    expect(
      within(inventory).getByRole("button", { name: "Prompts" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("retitles the document when the reader moves to another screen", async () => {
    stubEmptyServer();
    renderAt("/welcome");
    await waitFor(() =>
      expect(document.title).toBe("No Harness connected · Maestro"),
    );

    await userEvent.click(screen.getByRole("link", { name: "Go to connect" }));

    await waitFor(() =>
      expect(document.title).toBe("Connect a Harness · Maestro"),
    );
  });
});
