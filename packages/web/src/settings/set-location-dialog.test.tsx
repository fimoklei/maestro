import type { ConnectInventoryError } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, sentence, watchNoticeIn } from "../test-utils";
import { renderPage, stubServer } from "./harness-location-test-helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openDialog() {
  await userEvent.click(
    await screen.findByRole("button", { name: "Change Harness location" }),
  );
  return screen.getByRole("dialog", { name: "Set Harness location" });
}

async function typePath(path: string) {
  const field = screen.getByLabelText("Folder path");
  await userEvent.clear(field);
  await userEvent.type(field, path);
  return field;
}

const setButton = () =>
  screen.getByRole("button", { name: /^(Set Harness location|Setting…)$/ });

describe("Set Harness location", () => {
  it("opens on the current location, the field's rule stated before it", async () => {
    stubServer();
    renderPage();
    await screen.findByText("/home/me/harness");

    const dialog = await openDialog();

    expect(
      within(dialog).getByRole("heading", { name: "Set Harness location" }),
    ).toBeInTheDocument();
    const field = within(dialog).getByLabelText("Folder path");
    expect(field).toHaveValue("/home/me/harness");
    expect(field).toHaveAccessibleDescription(
      expect.stringContaining("Must be a local Harness clone."),
    );
    expect(
      await within(dialog).findByRole("button", { name: "Browse" }),
    ).toBeInTheDocument();
    const footer = within(dialog)
      .getAllByRole("button")
      .map((button) => button.textContent)
      .slice(-2);
    expect(footer).toEqual(["Cancel", "Set Harness location"]);
  });

  it("opens with focus in the path field, so the operator can type at once", async () => {
    stubServer();
    renderPage();

    const dialog = await openDialog();

    expect(within(dialog).getByLabelText("Folder path")).toHaveFocus();
  });

  it("sets the folder on Enter in the field", async () => {
    const { posts } = stubServer();
    renderPage();
    await openDialog();

    await typePath("/home/me/other-harness{Enter}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(posts("/api/inventory/connect")).toEqual([
      { path: "/home/me/other-harness", localOnly: true },
    ]);
  });

  it("sets the typed folder, closes, and shows and announces the new location", async () => {
    const { posts } = stubServer();
    renderPage();
    await openDialog();

    await typePath("/home/me/other-harness");
    await userEvent.click(setButton());

    expect(
      await screen.findByText("/home/me/other-harness"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(posts("/api/inventory/connect")).toEqual([
      { path: "/home/me/other-harness", localOnly: true },
    ]);
    expect(screen.getByText("Set …/me/other-harness.")).toBeInTheDocument();
  });

  it("reads the release again for the new location", async () => {
    const { fetchMock } = stubServer();
    renderPage();
    await screen.findByText("v1.4.0");
    const harnessReads = () =>
      fetchMock.mock.calls.filter(([url]) => String(url) === "/api/harness")
        .length;
    const before = harnessReads();
    await openDialog();

    await typePath("/home/me/other-harness");
    await userEvent.click(setButton());

    await waitFor(() => expect(harnessReads()).toBeGreaterThan(before));
  });

  it("fills the field from Browse", async () => {
    stubServer({ pick: "/home/me/picked-harness" });
    renderPage();
    const dialog = await openDialog();

    await userEvent.click(
      await within(dialog).findByRole("button", { name: "Browse" }),
    );

    await waitFor(() =>
      expect(within(dialog).getByLabelText("Folder path")).toHaveValue(
        "/home/me/picked-harness",
      ),
    );
  });

  it("states a refusal under the field, keeps the dialog open and hands focus back", async () => {
    stubServer({
      connect: () => jsonResponse({ error: "not-an-inventory" }, 400),
    });
    renderPage();
    const dialog = await openDialog();

    const field = await typePath("/home/me/Projects/maestro");
    await userEvent.click(setButton());

    const notice = await within(dialog).findByRole("alert");
    expect(notice).toHaveTextContent("Not a Harness");
    expect(notice).toHaveTextContent("The folder has no apm.yml.");
    expect(notice).toHaveTextContent("Choose a folder that holds a Harness.");
    expect(notice).not.toHaveTextContent(/URL/);
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveFocus();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("clears the refusal once the field changes", async () => {
    stubServer({
      connect: () => jsonResponse({ error: "not-an-inventory" }, 400),
    });
    renderPage();
    const dialog = await openDialog();

    await typePath("/home/me/Projects/maestro");
    await userEvent.click(setButton());
    await within(dialog).findByText("Not a Harness");

    await userEvent.type(within(dialog).getByLabelText("Folder path"), "x");

    expect(within(dialog).queryByText("Not a Harness")).not.toBeInTheDocument();
  });

  it("shows the refusal at once when the refused path is typed back, without a new press", async () => {
    stubServer({
      connect: () =>
        jsonResponse(
          { error: "not-an-inventory" } satisfies {
            error: ConnectInventoryError;
          },
          400,
        ),
    });
    renderPage();
    const dialog = await openDialog();
    const { movedIn } = watchNoticeIn();
    const field = await typePath("/home/me/Projects/maestro");
    await userEvent.click(setButton());
    await within(dialog).findByRole("alert");
    expect(movedIn()).toBe(1);

    await userEvent.type(field, "x{Backspace}");

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "Not a Harness",
    );
    expect(movedIn()).toBe(0);
  });

  it("never clones: it asks for a local clone only and states the refusal of a URL", async () => {
    const { posts } = stubServer({
      connect: () => jsonResponse({ error: "not-a-folder-path" }, 400),
    });
    renderPage();
    const dialog = await openDialog();

    await typePath("https://github.com/acme/harness");
    await userEvent.click(setButton());

    expect(
      await within(dialog).findByText("Not a folder path"),
    ).toBeInTheDocument();
    expect(posts("/api/inventory/connect")).toEqual([
      { path: "https://github.com/acme/harness", localOnly: true },
    ]);
  });

  it("shows Setting… in the pressed control and cannot be closed while it runs", async () => {
    let answer: (response: Response) => void = () => {};
    stubServer({
      connect: () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    renderPage();
    await openDialog();

    await typePath("/home/me/other-harness");
    await userEvent.click(setButton());

    expect(
      await screen.findByRole("button", { name: "Setting…" }),
    ).toBeInTheDocument();
    // The status region states the write while it runs.
    expect(
      screen.getByText("Setting…", { selector: "[role=status]" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    answer(
      jsonResponse({
        outcome: "connected",
        inventoryPath: "/home/me/other-harness",
        primitiveCount: 1,
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("offers the scaffold for an empty repository and closes once it is done", async () => {
    const { posts } = stubServer({
      connect: () =>
        jsonResponse(
          { error: "scaffoldable", path: "/home/me/empty-repo" },
          409,
        ),
      scaffold: (path) =>
        jsonResponse({
          outcome: "scaffolded",
          inventoryPath: path,
          primitiveCount: 0,
        }),
    });
    renderPage();
    const dialog = await openDialog();

    await typePath("/home/me/empty-repo");
    await userEvent.click(setButton());
    expect(
      await within(dialog).findByText("Harness scaffold available"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        sentence("Maestro would scaffold it into /home/me/empty-repo."),
      ),
    ).toBeInTheDocument();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Scaffold the Harness" }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(posts("/api/harness/scaffold")).toEqual([
      { path: "/home/me/empty-repo" },
    ]);
  });

  it("opens again on the current location, not on the path typed before", async () => {
    stubServer();
    renderPage();
    await screen.findByText("/home/me/harness");

    await openDialog();
    await typePath("/home/me/other-harness");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    await openDialog();
    expect(screen.getByLabelText("Folder path")).toHaveValue(
      "/home/me/harness",
    );
  });

  it("opens again with no refusal from the earlier set", async () => {
    stubServer({
      connect: () => jsonResponse({ error: "not-an-inventory" }, 400),
    });
    renderPage();
    await screen.findByText("/home/me/harness");

    const first = await openDialog();
    await userEvent.click(setButton());
    await within(first).findByText("Not a Harness");
    await userEvent.click(
      within(first)
        .getAllByRole("button", { name: "Close" })
        .at(-1) as HTMLElement,
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    const again = await openDialog();
    expect(within(again).queryByText("Not a Harness")).toBeNull();
  });

  it("opens again with no failure from the earlier scaffold", async () => {
    stubServer({
      connect: () =>
        jsonResponse(
          { error: "scaffoldable", path: "/home/me/empty-repo" },
          409,
        ),
      scaffold: () => jsonResponse({ error: "write-failed" }, 500),
    });
    renderPage();
    await screen.findByText("/home/me/harness");

    const first = await openDialog();
    await typePath("/home/me/empty-repo");
    await userEvent.click(setButton());
    await userEvent.click(
      await within(first).findByRole("button", {
        name: "Scaffold the Harness",
      }),
    );
    await waitFor(() =>
      expect(
        within(first).queryByText("Harness scaffold available"),
      ).not.toBeInTheDocument(),
    );
    await userEvent.click(
      within(first)
        .getAllByRole("button", { name: "Close" })
        .at(-1) as HTMLElement,
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    const again = await openDialog();
    expect(within(again).queryByRole("alert")).toBeNull();
  });

  it("closes on Cancel and sets nothing", async () => {
    const { posts } = stubServer();
    renderPage();
    await openDialog();

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(posts("/api/inventory/connect")).toEqual([]);
    expect(screen.getByText("/home/me/harness")).toBeInTheDocument();
  });
});
