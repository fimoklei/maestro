import type {
  GlobalTargetState,
  InventoryPrimitive,
  RegistryEntry,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InventoryArrival } from "../inventory/inventory-views";
import type {
  InventoryAnswer,
  RegistryAnswer,
} from "../server-answer-test-helpers";
import { useRereadInventory } from "../shell/use-reread-inventory";
import {
  expectTooltipCause,
  jsonResponse,
  noCategories,
  renderWithQuery,
  stubResponse,
  watchNoticeIn,
} from "../test-utils";
import { SkillsPanel } from "./skills-panel";

// Drops the cached read the way the Harness location screen's own button does,
// so the panel is asked to render a failure over content it already showed.
function RereadTrigger() {
  const reread = useRereadInventory();
  return (
    <button type="button" onClick={reread}>
      Force re-read
    </button>
  );
}

// Opens the detail pane, where Deploy lives, and returns its scope.
async function openPane(name: string) {
  await userEvent.click(await screen.findByRole("gridcell", { name }));
  return within(await screen.findByRole("complementary"));
}

// The pane's Deploy skill opens the deploy dialog with this skill alone, where
// the target is chosen (#1065). Returns the dialog's scope.
async function openDeployDialog(name: string) {
  const pane = await openPane(name);
  await userEvent.click(pane.getByRole("button", { name: "Deploy skill" }));
  return within(await screen.findByRole("dialog", { name: "Deploy 1 skill" }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// Band 2's value beside a fact's label.
const factValue = (label: string) =>
  screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;
const skillsFact = () => factValue("Skills");

function renderPanel() {
  return renderWithQuery(
    <MemoryRouter useTransitions={false} initialEntries={["/inventory"]}>
      <SkillsPanel />
    </MemoryRouter>,
  );
}

// The Harness reads Delete skill waits on, answered as on a computer with no
// Working Harness (#1385).
const withoutHarness = (input: RequestInfo | URL): Response | null =>
  String(input).startsWith("/api/harness")
    ? jsonResponse({ error: "not-configured" }, 409)
    : null;

// Routes by URL: inventory, registry (deploy repo choice), and each target's
// deploy-state (deployed-column roll-up). Returns the real shape with `skipped`.
function stubApi(primitives: InventoryPrimitive[], repos: RegistryEntry[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const none = noCategories(input);
      if (none) return none;
      if (url.startsWith("/api/registry")) {
        return stubResponse({ body: { repos } } satisfies RegistryAnswer);
      }
      if (url.startsWith("/api/deploy-state")) {
        return jsonResponse({ primitives: [], skipped: [] }, 200);
      }
      return (
        noCategories(input) ??
        withoutHarness(input) ??
        stubResponse({
          body: { primitives, unreadTypes: [] },
        } satisfies InventoryAnswer)
      );
    }),
  );
}

const ARRIVAL = {
  categoriesNotCopied: {
    level: "error",
    label: "Categories not copied",
    message: "Copy them in Settings.",
  },
} satisfies InventoryArrival;

function Continue() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate("/inventory", { state: ARRIVAL })}
    >
      Continue
    </button>
  );
}

describe("SkillsPanel", () => {
  it.each([
    ["moves a refusal in on arrival from the press that caused it", false, 1],
    ["shows a refusal at once when the page loads on it again", true, 0],
  ])("%s", async (_, reloaded, moves) => {
    stubApi([], []);
    const { movedIn } = watchNoticeIn();
    renderWithQuery(
      <MemoryRouter
        useTransitions={false}
        initialEntries={
          reloaded ? [{ pathname: "/inventory", state: ARRIVAL }] : ["/"]
        }
      >
        <Routes>
          <Route index element={<Continue />} />
          <Route path="inventory" element={<SkillsPanel />} />
        </Routes>
      </MemoryRouter>,
    );
    if (!reloaded) {
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    }

    expect(await screen.findByRole("alert")).toHaveTextContent(
      ARRIVAL.categoriesNotCopied.label,
    );
    expect(movedIn()).toBe(moves);
  });

  it("titles the page with a single h1", async () => {
    // Heading navigation has no starting point without one.
    stubApi(
      [
        {
          type: "skill",
          name: "tdd",
          description: "TDD loop",
          path: ".apm/skills/tdd",
          pendingRelease: null,
        },
      ],
      [],
    );
    renderPanel();

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /^skills$/i,
      }),
    ).toBeInTheDocument();
  });

  it("lists every central skill with its name and description", async () => {
    stubApi(
      [
        {
          type: "skill",
          name: "tdd",
          description: "TDD loop",
          path: ".apm/skills/tdd",
          pendingRelease: null,
        },
        {
          type: "skill",
          name: "diagnose",
          description: "Diagnosis loop",
          path: ".apm/skills/diagnose",
          pendingRelease: null,
        },
      ],
      [],
    );
    renderPanel();

    expect(await screen.findByText("tdd")).toBeInTheDocument();
    expect(screen.getByText("TDD loop")).toBeInTheDocument();
    expect(screen.getByText("diagnose")).toBeInTheDocument();
    expect(screen.getByText("Diagnosis loop")).toBeInTheDocument();
  });

  it("exposes the skills as a table, one row per skill", async () => {
    // A real table keeps table semantics for assistive tech (#80, #285).
    stubApi(
      [
        {
          type: "skill",
          name: "tdd",
          description: "TDD loop",
          path: ".apm/skills/tdd",
          pendingRelease: null,
        },
        {
          type: "skill",
          name: "diagnose",
          description: "Diagnosis loop",
          path: ".apm/skills/diagnose",
          pendingRelease: null,
        },
      ],
      [],
    );
    renderPanel();

    await screen.findByText("tdd");
    const grid = screen.getByRole("grid", { name: "Skills table" });
    expect(within(grid).getAllByRole("row")).toHaveLength(3); // header + 2 skills
  });

  it("offers a deploy action with a repo choice from the detail pane", async () => {
    stubApi(
      [
        {
          type: "skill",
          name: "tdd",
          description: "TDD loop",
          path: ".apm/skills/tdd",
          pendingRelease: null,
        },
      ],
      [{ path: "/projects/alpha", status: "ready" }],
    );
    renderPanel();

    const dialog = await openDeployDialog("tdd");

    expectTooltipCause(
      await dialog.findByRole("button", { name: "Deploy skill" }),
      "Choose a target.",
    );
    await userEvent.click(dialog.getByRole("combobox", { name: "Target" }));
    await userEvent.click(await screen.findByRole("option", { name: /alpha/ }));
    expect(
      await dialog.findByRole("button", { name: "Deploy skill" }),
    ).not.toHaveAttribute("aria-disabled");
  });

  it("disables the deploy action while the registry is still loading", async () => {
    // Inventory resolves, registry never does: the button must wait for the
    // registry instead of treating "not loaded yet" as "no repos" (#37).
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (input: RequestInfo | URL) =>
          noCategories(input) ??
          withoutHarness(input) ??
          (String(input).startsWith("/api/registry")
            ? new Promise<Response>(() => undefined)
            : jsonResponse(
                {
                  primitives: [
                    {
                      type: "skill",
                      name: "tdd",
                      description: "TDD loop",
                      path: ".apm/skills/tdd",
                      pendingRelease: null,
                    },
                  ],
                  unreadTypes: [],
                },
                200,
              )),
      ),
    );
    renderPanel();

    const dialog = await openDeployDialog("tdd");

    expectTooltipCause(
      await dialog.findByRole("button", { name: "Deploy skill" }),
      "Loading targets…",
    );
  });

  it("holds the status unresolved while the registry is still loading", async () => {
    // The repo set is unknown until the registry resolves, so the row must not
    // read a definite "Not deployed", and no status shows before the server
    // confirms it.
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (input: RequestInfo | URL) =>
          noCategories(input) ??
          withoutHarness(input) ??
          (String(input).startsWith("/api/registry")
            ? new Promise<Response>(() => undefined)
            : jsonResponse(
                {
                  primitives: [
                    {
                      type: "skill",
                      name: "tdd",
                      description: "TDD loop",
                      path: ".apm/skills/tdd",
                      pendingRelease: null,
                    },
                  ],
                  unreadTypes: [],
                },
                200,
              )),
      ),
    );
    renderPanel();

    await screen.findByText("tdd");
    expect(screen.queryByText("Not deployed")).not.toBeInTheDocument();
    expect(screen.queryByText("Up to date")).not.toBeInTheDocument();
  });

  it("disables the deploy action when the registry failed to load", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (input: RequestInfo | URL) =>
          noCategories(input) ??
          withoutHarness(input) ??
          (String(input).startsWith("/api/registry")
            ? jsonResponse({ message: "boom" }, 500)
            : jsonResponse(
                {
                  primitives: [
                    {
                      type: "skill",
                      name: "tdd",
                      description: "TDD loop",
                      path: ".apm/skills/tdd",
                      pendingRelease: null,
                    },
                  ],
                  unreadTypes: [],
                },
                200,
              )),
      ),
    );
    renderPanel();

    const dialog = await openDeployDialog("tdd");

    expectTooltipCause(
      await dialog.findByRole("button", { name: "Deploy skill" }),
      "Loading targets…",
    );
  });

  it("shows an actionable message when the inventory is not configured", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ error: "not-configured", message: "irrelevant" }, 409),
      ),
    );
    renderPanel();

    // A panel that failed to load announces politely: nothing followed a click (#465).
    const notice = (await screen.findByText("No Harness connected")).closest(
      '[role="status"]',
    );
    expect(notice).not.toBeNull();
    // The Harness screen's own words for the same refusal.
    expect(notice).toHaveTextContent(
      /^✕No Harness connectedSelect Change Harness location in Settings\.Re-read Skills$/,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("offers the Harness from the empty state when nothing is released", async () => {
    stubApi([], []);
    renderPanel();

    expect(
      await screen.findByText("No released skills yet"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Select Import skills on the Harness screen to add skills to the Harness.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open Harness" }),
    ).toBeInTheDocument();
  });

  it("shows the read failure with its own recovery when the release cannot be read", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "unreadable" }, 503)),
    );
    renderPanel();

    const notice = (
      await screen.findByText("Couldn't read the Inventory")
    ).closest<HTMLElement>('[role="status"]');
    if (notice === null) throw new Error("the notice isn't a status region");
    expect(notice).toHaveTextContent("Select Re-read Skills to try again.");
    expect(
      within(notice).getByRole("button", { name: "Re-read Skills" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  // A failed read keeps the previous rows and recovers in place; this reverses #841.
  it("keeps the rows and the count under a failed re-read, and recovers in place", async () => {
    let fail = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const none = noCategories(input);
        if (none) return none;
        if (url.startsWith("/api/registry")) return jsonResponse({ repos: [] });
        const harness = withoutHarness(input);
        if (harness !== null) return harness;
        if (url.startsWith("/api/deploy-state"))
          return jsonResponse({ primitives: [], skipped: [] });
        return fail
          ? jsonResponse({ error: "unreadable" }, 503)
          : jsonResponse({
              primitives: [
                {
                  type: "skill",
                  name: "tdd",
                  description: "TDD loop",
                  path: ".apm/skills/tdd",
                  pendingRelease: null,
                },
              ],
              unreadTypes: [],
            });
      }),
    );
    renderWithQuery(
      <MemoryRouter useTransitions={false} initialEntries={["/inventory"]}>
        <SkillsPanel />
        <RereadTrigger />
      </MemoryRouter>,
    );
    expect(await screen.findByText("tdd")).toBeInTheDocument();
    expect(skillsFact()).toBe("1");

    fail = true;
    await userEvent.click(
      screen.getByRole("button", { name: "Force re-read" }),
    );

    const heading = await screen.findByText("Couldn't read the Inventory");
    expect(screen.getByText("tdd")).toBeInTheDocument();
    expect(skillsFact()).toBe("1");

    fail = false;
    const notice = heading.closest<HTMLElement>('[role="status"]');
    if (notice === null) throw new Error("the notice isn't a status region");
    await userEvent.click(
      within(notice).getByRole("button", { name: "Re-read Skills" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByText("Couldn't read the Inventory"),
      ).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("tdd")).toBeInTheDocument();
  });

  describe("band 2", () => {
    // The Harness answers its origin and latest release; `failing` names the
    // reads that answer 503, and `global` the global deploy-state's own facts.
    const stubReads = (
      failing: string[] = [],
      global: Partial<GlobalTargetState> = {},
    ) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL) => {
          const url = String(input);
          const none = noCategories(input);
          if (none) return none;
          if (failing.some((path) => url.startsWith(path)))
            return jsonResponse({ error: "unreadable" }, 503);
          if (url === "/api/harness")
            return jsonResponse({
              origin: "github.com/acme/harness",
              github: { kind: "link", url: "https://github.com/acme/harness" },
              latestRelease: { known: true, version: "v1.4.0" },
            });
          if (url.startsWith("/api/registry"))
            return jsonResponse({ repos: [] });
          if (url.startsWith("/api/deploy-state"))
            return jsonResponse({ primitives: [], skipped: [], ...global });
          if (url.startsWith("/api/drift")) return jsonResponse({ behind: [] });
          return (
            noCategories(input) ??
            withoutHarness(input) ??
            jsonResponse({
              primitives: [
                {
                  type: "skill",
                  name: "tdd",
                  description: "TDD loop",
                  path: ".apm/skills/tdd",
                  pendingRelease: null,
                },
              ],
              unreadTypes: [],
            })
          );
        }),
      );

    it("states the Harness's origin and latest release, and Read once every reading answered", async () => {
      stubReads();
      renderPanel();

      expect(await screen.findByText("just now")).toBeInTheDocument();
      expect(factValue("Origin")).toBe("acme/harness");
      expect(factValue("Release")).toBe("v1.4.0");
      expect(skillsFact()).toBe("1");
    });

    it("dates Read by a release comparison older than the reads that carried it", async () => {
      stubReads([], {
        folders: [
          {
            path: "~/.claude/skills",
            tool: "claude",
            detected: true,
            primitives: [],
          },
        ],
        releaseHead: {
          release: "v1.4.0",
          latestRelease: "v1.4.0",
          changed: 0,
          changedSkills: [],
          selected: 0,
          comparedAt: new Date(Date.now() - 30 * 60_000).toISOString(),
        },
      });
      renderPanel();

      expect(await screen.findByText("30 min ago")).toBeInTheDocument();
    });

    // Skills reads the repo, not Global's folders (#1772, #1811).
    it("shows no Missing on a skill a Global folder lacks, in its row or its target rows", async () => {
      const tdd = { type: "skill" as const, name: "tdd", version: "v1.4.0" };
      stubReads([], {
        primitives: [tdd],
        folders: [
          {
            path: "~/.claude/skills",
            tool: "claude",
            detected: true,
            primitives: [tdd],
          },
          {
            path: "~/.agents/skills",
            tool: "codex",
            detected: true,
            primitives: [],
            missing: ["tdd"],
          },
        ],
      });
      renderPanel();

      const pane = await openPane("tdd");
      await waitFor(() =>
        expect(pane.getAllByRole("img").length).toBeGreaterThan(0),
      );
      expect(
        pane.getAllByRole("img").map((mark) => mark.getAttribute("aria-label")),
      ).toEqual(["Up to date"]);
      expect(screen.queryByText("Missing")).toBeNull();
    });

    it("keeps the screen read and its age when one target is unreadable (#1492)", async () => {
      stubReads(["/api/deploy-state/global"]);
      renderPanel();

      expect(await screen.findByText("just now")).toBeInTheDocument();
      expect(screen.queryByText("Read failed")).toBeNull();
    });

    it("reads Unknown for the Harness facts when the Harness read fails", async () => {
      stubReads(["/api/harness"]);
      renderPanel();

      await waitFor(() => expect(factValue("Origin")).toBe("Unknown"));
      expect(factValue("Release")).toBe("Unknown");
    });
  });

  it("shows skeleton rows at once when Re-read Skills is pressed", async () => {
    let hang = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const none = noCategories(input);
        if (none) return none;
        if (url.startsWith("/api/registry")) return jsonResponse({ repos: [] });
        const harness = withoutHarness(input);
        if (harness !== null) return harness;
        if (url.startsWith("/api/deploy-state"))
          return jsonResponse({ primitives: [], skipped: [] });
        if (hang) return new Promise<Response>(() => undefined);
        return jsonResponse({
          primitives: [
            {
              type: "skill",
              name: "tdd",
              description: "TDD loop",
              path: ".apm/skills/tdd",
              pendingRelease: null,
            },
          ],
          unreadTypes: [],
        });
      }),
    );
    renderPanel();
    expect(await screen.findByText("tdd")).toBeInTheDocument();

    hang = true;
    await userEvent.click(
      screen.getByRole("button", { name: "Re-read Skills" }),
    );

    const grid = screen.getByRole("grid", { name: "Skills table" });
    expect(grid).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("tdd")).not.toBeInTheDocument();
    expect(
      screen
        .getAllByRole("status")
        .find((each) => each.classList.contains("sr-only")),
    ).toHaveTextContent("Loading the Skills…");
  });
});
