import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectDescription, htmlElement, sentence } from "../test-utils";
import {
  type FakeRegistry,
  REGISTER,
  renderRepositories,
  statusRegion,
  stubRegistry,
} from "./repositories-test-helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

const threeRepos = (): FakeRegistry => ({
  repos: [
    { path: "/home/me/acme-web", status: "ready" },
    { path: "/home/me/scratch", status: "not-a-git-repo" },
    { path: "/home/me/old-site", status: "folder-missing" },
  ],
});

const rowOf = async (label: string) => {
  const grid = await screen.findByRole("grid", { name: "Repositories table" });
  const cell = await within(grid).findByText(label);
  const row = cell.closest("tr");
  if (row === null) throw new Error(`no row for ${label}`);
  return row;
};

describe("Repositories", () => {
  it("names the screen and puts Register repository in band 1", async () => {
    stubRegistry({ repos: [] });
    renderRepositories();

    expect(
      screen.getByRole("heading", { level: 1, name: "Repositories" }),
    ).toBeInTheDocument();
    expect(
      await screen.findAllByRole("button", { name: REGISTER }),
    ).not.toHaveLength(0);
  });

  it("states an empty registry as its own empty state, with the action repeated", async () => {
    stubRegistry({ repos: [] });
    renderRepositories();

    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "No repositories yet",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Register a Git repository to deploy skills to it."),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: REGISTER })).toHaveLength(2);
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
  });

  it("lists each registration with its label, its path and its own reading", async () => {
    stubRegistry(threeRepos());
    renderRepositories();

    const grid = await screen.findByRole("grid", {
      name: "Repositories table",
    });
    expect(
      within(grid)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Repository", "Status", "Folder path", "GitHub", "Actions"]);

    expect(await rowOf("…/me/acme-web")).toHaveTextContent(
      "…/me/acme-webReady/home/me/acme-web",
    );
    expect(await rowOf("…/me/scratch")).toHaveTextContent(
      "…/me/scratchNot a Git repository/home/me/scratch",
    );
    expect(await rowOf("…/me/old-site")).toHaveTextContent(
      "…/me/old-siteFolder missing/home/me/old-site",
    );
  });

  it("keeps two repos with one folder name apart by their labels", async () => {
    stubRegistry({
      repos: [
        { path: "/home/me/a/web", status: "ready" },
        { path: "/home/me/b/web", status: "ready" },
      ],
    });
    renderRepositories();

    expect(await rowOf("…/a/web")).toBeInTheDocument();
    expect(await rowOf("…/b/web")).toBeInTheDocument();
  });

  it("puts Unregister alone behind a divider, after View Deploy-state", async () => {
    stubRegistry(threeRepos());
    renderRepositories();

    await userEvent.click(
      within(await rowOf("…/me/old-site")).getByRole("button", {
        name: "Actions for …/me/old-site",
      }),
    );

    const items = await screen.findAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "View Deploy-state",
      "Unregister",
    ]);
    expect(screen.getAllByRole("separator")).toHaveLength(1);
  });

  it("opens that repository's row in Deploy-state from the row menu", async () => {
    stubRegistry(threeRepos());
    renderRepositories();

    await userEvent.click(
      within(await rowOf("…/me/acme-web")).getByRole("button", {
        name: "Actions for …/me/acme-web",
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "View Deploy-state" }),
    );

    expect(
      await screen.findByRole("heading", { name: "Deploy-state screen" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("opens repo:/home/me/acme-web"),
    ).toBeInTheDocument();
  });

  async function chooseUnregister(name: string) {
    await userEvent.click(
      within(await rowOf(name)).getByRole("button", {
        name: `Actions for ${name}`,
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Unregister" }),
    );
    return screen.findByRole("dialog", { name: `Unregister ${name}` });
  }

  // Unregister is confirmed, with the folder's fate stated first.
  it("asks before unregistering, focus on Cancel, the folder's fate stated", async () => {
    const { calls } = stubRegistry(threeRepos());
    renderRepositories();

    const dialog = await chooseUnregister("…/me/old-site");

    expectDescription(
      dialog,
      "Maestro stops tracking this folder and no longer shows it on Deploy-state.",
    );
    expect(dialog).not.toHaveTextContent(/Maestro doesn't change this folder/);
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Cancel" }),
      ).toHaveFocus(),
    );

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls("/api/registry/repos", "DELETE")).toEqual([]);
    expect(screen.getByText("/home/me/old-site")).toBeInTheDocument();
  });

  it("unregisters a repo by its listed path, drops its row and says so in a toast", async () => {
    const { calls } = stubRegistry(threeRepos());
    renderRepositories();
    const dialog = await chooseUnregister("…/me/old-site");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Unregister repository" }),
    );

    expect(
      await screen.findByText(sentence("Unregistered …/me/old-site.")),
    ).toBeInTheDocument();
    // The toast is the end; the region neither says it twice nor falls back to
    // repeating the earlier read.
    expect(
      screen
        .getAllByRole("status")
        .find((region) => region.classList.contains("sr-only")),
    ).toBeEmptyDOMElement();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls("/api/registry/repos", "DELETE")).toEqual([
      { path: "/home/me/old-site" },
    ]);
    await waitFor(() =>
      expect(screen.queryByText("/home/me/old-site")).not.toBeInTheDocument(),
    );
  });

  describe("after the last repository is unregistered", () => {
    const unregisterLast = async (
      confirm: (button: HTMLElement) => Promise<void>,
    ) => {
      stubRegistry({
        repos: [{ path: "/home/me/old-site", status: "folder-missing" }],
      });
      renderRepositories();
      const dialog = await chooseUnregister("…/me/old-site");
      await confirm(
        within(dialog).getByRole("button", { name: "Unregister repository" }),
      );
      const reread = screen.getByRole("button", {
        name: "Re-read Repositories",
      });
      await waitFor(() => expect(reread).toHaveFocus());
    };

    it("lands on Re-read without opening its tooltip, confirmed by mouse", async () => {
      await unregisterLast((button) => userEvent.click(button));

      expect(screen.queryByRole("tooltip", { hidden: true })).toBeNull();
    });

    it("lands on Re-read without opening its tooltip, confirmed by keyboard", async () => {
      await unregisterLast(async (button) => {
        button.focus();
        await userEvent.keyboard("{Enter}");
      });

      expect(screen.queryByRole("tooltip", { hidden: true })).toBeNull();
    });
  });

  it("shows Unregistering… in the pressed control and cannot be closed while it runs", async () => {
    let release = () => {};
    stubRegistry({
      ...threeRepos(),
      holdUnregister: new Promise<void>((resolve) => {
        release = resolve;
      }),
    });
    renderRepositories();
    const dialog = await chooseUnregister("…/me/old-site");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Unregister repository" }),
    );

    expect(
      await within(dialog).findByRole("button", { name: "Unregistering…" }),
    ).toBeInTheDocument();
    expect(statusRegion()).toHaveTextContent("Unregistering…");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    release();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("states a failed unregister in the dialog that ran it, and the row stays", async () => {
    stubRegistry({
      ...threeRepos(),
      unregisterFails: { status: 404, error: "not-registered" },
    });
    renderRepositories();
    const dialog = await chooseUnregister("…/me/scratch");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Unregister repository" }),
    );

    expect(
      await within(dialog).findByText("Repository already unregistered"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Select Re-read Repositories to read the list again.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("/home/me/scratch")).toBeInTheDocument();
    expect(
      screen.queryByText(sentence("Unregistered …/me/scratch.")),
    ).not.toBeInTheDocument();
  });

  it("opens again with no failure from the earlier unregister", async () => {
    stubRegistry({
      ...threeRepos(),
      unregisterFails: { status: 404, error: "not-registered" },
    });
    renderRepositories();
    const first = await chooseUnregister("…/me/scratch");
    await userEvent.click(
      within(first).getByRole("button", { name: "Unregister repository" }),
    );
    await within(first).findByText("Repository already unregistered");
    await userEvent.click(
      within(first)
        .getAllByRole("button", { name: "Close" })
        .at(-1) as HTMLElement,
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    const again = await chooseUnregister("…/me/scratch");

    expect(
      within(again).queryByText("Repository already unregistered"),
    ).not.toBeInTheDocument();
  });

  // The read rules (#1037): no retry, so the notice lands on the first
  // failure, and the rows the reader already had stay put.
  it("states a failed re-read after one failed request, rows still on screen", async () => {
    const state = threeRepos();
    const { calls } = stubRegistry(state);
    renderRepositories();
    expect(await rowOf("…/me/acme-web")).toBeInTheDocument();

    state.readFails = 503;
    await userEvent.click(
      screen.getAllByRole("button", {
        name: "Re-read Repositories",
      })[0] as HTMLElement,
    );

    expect(
      await screen.findByText("Couldn't read registered repositories"),
    ).toBeInTheDocument();
    // Past the pressed re-read's skeleton, the rows the reader had return.
    expect(await screen.findByText("/home/me/acme-web")).toBeInTheDocument();
    expect(calls("/api/registry/repos", "GET")).toHaveLength(2);
  });

  it("recovers a failed read with the notice's own Re-read Repositories", async () => {
    const state: FakeRegistry = { ...threeRepos(), readFails: 503 };
    stubRegistry(state);
    renderRepositories();
    await screen.findByText("Couldn't read registered repositories");

    state.readFails = undefined;
    // Two now: band 2's control and the notice's own action.
    const [, noticeAction] = screen.getAllByRole("button", {
      name: "Re-read Repositories",
    });
    await userEvent.click(noticeAction as HTMLElement);

    expect(await rowOf("…/me/acme-web")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByText("Couldn't read registered repositories"),
      ).not.toBeInTheDocument(),
    );
  });

  it("has no path field outside the Register repository dialog", async () => {
    stubRegistry(threeRepos());
    renderRepositories();

    await rowOf("…/me/acme-web");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  // #1448 G3: focus stays visible once the unregistered row has left.
  it("hands focus to the row now in the unregistered row's place", async () => {
    stubRegistry(threeRepos());
    renderRepositories();
    const grid = await screen.findByRole("grid", {
      name: "Repositories table",
    });
    await rowOf("…/me/old-site");
    const names = within(grid)
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("gridcell")[0]?.textContent);
    const [, gone, next] = names;
    if (gone == null || next == null) throw new Error("three rows expected");

    const dialog = await chooseUnregister(gone);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Unregister repository" }),
    );

    await waitFor(() =>
      expect(within(grid).queryByText(gone)).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(grid).toHaveFocus());
    expect(
      document.getElementById(grid.getAttribute("aria-activedescendant") ?? ""),
    ).toHaveTextContent(next);
  });
});

const band2 = async () =>
  htmlElement(
    (await screen.findByText("Repositories", { selector: "dt" })).closest(
      '[data-band="2"]',
    ),
  );

const behindHead = {
  release: "v1.0.0",
  latestRelease: "v1.1.0",
  changed: 1,
  selected: 1,
  comparedAt: null,
};

describe("Repositories — band 2", () => {
  it("counts the folders to fix and the repositories behind, as plain text", async () => {
    stubRegistry({
      ...threeRepos(),
      releaseHeads: { "/home/me/acme-web": behindHead },
    });
    renderRepositories();

    const band = await band2();
    await waitFor(() => expect(band).toHaveTextContent("Behind 1"));
    expect(band).toHaveTextContent("Folder missing 1");
    expect(band).toHaveTextContent("Not a Git repository 1");
    expect(band).toHaveTextContent("Repositories3");
    expect(
      within(band).queryByRole("button", { name: /Behind|Folder missing/ }),
    ).not.toBeInTheDocument();
  });

  it("turns the dot red for a missing folder, even with others Behind", async () => {
    stubRegistry({
      ...threeRepos(),
      releaseHeads: { "/home/me/acme-web": behindHead },
    });
    renderRepositories();

    const band = await band2();
    await waitFor(() => expect(band).toHaveTextContent("Behind 1"));
    expect(band.querySelector(".rounded-full")).toHaveClass("bg-red-11");
  });

  it("keeps Folder missing when that folder's deploy-state read is refused", async () => {
    const state = threeRepos();
    const missing = state.repos.find(
      (repo) => repo.status === "folder-missing",
    );
    if (missing === undefined) throw new Error("a missing folder expected");
    stubRegistry({ ...state, deployStateRefused: [missing.path] });
    renderRepositories();

    const band = await band2();
    await waitFor(() => expect(band).toHaveTextContent("Folder missing 1"));
    expect(band).not.toHaveTextContent("Read failed");
  });

  it("reads Read failed when the first read fails", async () => {
    stubRegistry({ ...threeRepos(), readFails: 503 });
    renderRepositories();

    await waitFor(() =>
      expect(document.querySelector('[data-band="2"]')).toHaveTextContent(
        "Read failed",
      ),
    );
  });

  it("reads Ready when every repository is ready and current", async () => {
    stubRegistry({ repos: [{ path: "/home/me/acme-web", status: "ready" }] });
    renderRepositories();

    const band = await band2();
    await waitFor(() => expect(band).toHaveTextContent("Ready"));
  });
});
