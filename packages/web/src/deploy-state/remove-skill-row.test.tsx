import { waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CONFIRM,
  clearToasts,
  jsonResponse,
  openRemoveDialog,
  RECEIPT,
  REPO,
  REPO_NAME,
  removeCalls,
  renderRow,
  screen,
  stubFetch,
  tdd,
  userEvent,
  within,
} from "./remove-skill-row-test-helpers";

// Split from one file along describe boundaries: one slow CI worker cascaded
// every later test past its timeout (#723).

afterEach(() => {
  vi.unstubAllGlobals();
  clearToasts();
});

describe("removing a deployed skill from a row", () => {
  it("carries Remove skill in the row's actions menu, reachable by keyboard", async () => {
    renderRow();

    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    expect(
      await screen.findByRole("menuitem", { name: "Remove skill" }),
    ).toBeInTheDocument();
  });

  it("names the skill and the repo in the confirmation", async () => {
    renderRow();

    const dialog = await openRemoveDialog();

    expect(dialog).toHaveTextContent("tdd");
    expect(dialog).toHaveTextContent(REPO_NAME);
  });

  it("names the repo with its row's name, not a shortening of its own (#1476)", async () => {
    stubFetch(null);
    renderRow({
      target: {
        kind: "repo",
        repoPath: "/Users/me/clientA/repos/harness",
      },
      name: "…/clientA/repos/harness",
    });

    const dialog = await openRemoveDialog();

    expect(
      within(dialog).getByText("…/clientA/repos/harness"),
    ).toBeInTheDocument();
  });

  it("carries the row's version into the question the confirmation asks", async () => {
    renderRow();

    await openRemoveDialog();

    expect(
      within(screen.getByRole("dialog")).getByRole("heading", { level: 2 }),
    ).toHaveTextContent("Remove tdd v0.5.0");
  });

  it("removes nothing when the confirmation is cancelled", async () => {
    const fetchMock = stubFetch(null);
    renderRow();

    await openRemoveDialog();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(removeCalls(fetchMock)).toEqual([]);
  });

  it("asks the server to remove the skill from this repo", async () => {
    const fetchMock = stubFetch(null);
    renderRow();

    await openRemoveDialog();
    await userEvent.click(screen.getByRole("button", { name: CONFIRM }));

    await waitFor(() => {
      expect(removeCalls(fetchMock)).toHaveLength(1);
    });
    const [path, init] = removeCalls(fetchMock)[0] as [string, RequestInit];
    expect(path).toBe("/api/deploy/remove");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      type: "skill",
      name: "tdd",
      target: { kind: "repo", repoPath: REPO },
      confirmedRemovalReceipt: RECEIPT,
    });
  });

  it("warns about an unverifiable copy before the user confirms, and still lets them", async () => {
    const fetchMock = stubFetch("cannot-verify-local-edits");
    renderRow();

    const dialog = await openRemoveDialog();

    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      /may lose work/i,
    );
    const confirm = screen.getByRole("button", { name: CONFIRM });
    expect(confirm).toBeEnabled();

    await userEvent.click(confirm);

    await waitFor(() => {
      expect(removeCalls(fetchMock)).toHaveLength(1);
    });
  });

  it("restates the cost and takes a second yes when the copy changed under the check", async () => {
    const RESTATED = "c".repeat(64);
    let attempts = 0;
    const fetchMock = stubFetch(null, () => {
      attempts += 1;
      return attempts === 1
        ? jsonResponse(
            {
              error: "cost-not-acknowledged",
              check: { scope: "repo", warning: "cannot-verify-local-edits" },
              receipt: RESTATED,
            },
            409,
          )
        : jsonResponse(
            { removed: { type: "skill", name: "tdd", version: "v0.5.0" } },
            200,
          );
    });
    renderRow();

    const dialog = await openRemoveDialog();
    await userEvent.click(screen.getByRole("button", { name: CONFIRM }));

    expect(
      await within(dialog).findByText(/A copy changed after the check/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Nothing recorded. May lose work."),
    ).toBeInTheDocument();

    // Still the first offer, not a retry: nothing was removed.
    await userEvent.click(screen.getByRole("button", { name: CONFIRM }));

    await waitFor(() => {
      expect(removeCalls(fetchMock)).toHaveLength(2);
    });
    const [, init] = removeCalls(fetchMock)[1] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({
      confirmedRemovalReceipt: RESTATED,
    });
  });

  it("says so when the copy cannot be checked at all", async () => {
    stubFetch("cannot-verify-local-edits");
    renderRow();

    const dialog = await openRemoveDialog();

    expect(
      await within(dialog).findByText("Nothing recorded. May lose work."),
    ).toBeInTheDocument();
  });

  describe("when the check comes back refused", () => {
    const refuseWith = (code: string, status: number) => {
      const fetchMock = vi.fn(async (path: string) =>
        path === "/api/deploy/remove/preflight"
          ? jsonResponse({ error: code }, status)
          : jsonResponse({ removed: { type: "skill", name: "tdd" } }, 200),
      );
      vi.stubGlobal("fetch", fetchMock);
      return fetchMock;
    };

    it("states the server's own reason instead of a failed check", async () => {
      refuseWith("repo-not-registered", 403);
      renderRow();

      const dialog = await openRemoveDialog();

      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        /Select Register repository on the Repositories screen, then remove again./,
      );
      expect(dialog).not.toHaveTextContent(/may lose work/i);
    });

    it("offers no confirm for a removal that cannot succeed", async () => {
      const fetchMock = refuseWith("no-supported-tool", 409);
      renderRow({ target: { kind: "global", folders: ["~/.claude/skills"] } });

      const dialog = await openRemoveDialog();
      await within(dialog).findByRole("alert");

      expect(screen.queryByRole("button", { name: CONFIRM })).toBeNull();
      expect(removeCalls(fetchMock)).toEqual([]);
    });

    it("names local edits by the reading and its one step", async () => {
      const fetchMock = refuseWith("deployed-diverged-from-lock", 409);
      renderRow();

      const dialog = await openRemoveDialog();

      const alert = await within(dialog).findByRole("alert");
      expect(within(alert).getByText("Local edits")).toBeInTheDocument();
      expect(alert).toHaveTextContent(
        "First select Deploy skill to restore the released files.",
      );
      expect(screen.queryByRole("button", { name: CONFIRM })).toBeNull();
      expect(removeCalls(fetchMock)).toEqual([]);
    });

    it("names the row's own reading when its copy has Edits in the Harness", async () => {
      refuseWith("deployed-diverged-from-lock", 409);
      renderRow({ primitives: [{ ...tdd, copy: "edits-in-harness" }] });

      const dialog = await openRemoveDialog();

      const alert = await within(dialog).findByRole("alert");
      expect(
        within(alert).getByText("Edits in the Harness"),
      ).toBeInTheDocument();
      expect(alert).toHaveTextContent(
        "First select Deploy skill to restore the released files.",
      );
    });

    it("still lets the user through when the check merely could not run", async () => {
      refuseWith("preflight-failed", 502);
      renderRow();

      const dialog = await openRemoveDialog();

      expect(
        await within(dialog).findByText("Check didn't run. May lose work."),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: CONFIRM })).toBeEnabled();
    });
  });
});
