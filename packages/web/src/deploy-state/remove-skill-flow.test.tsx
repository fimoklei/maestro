import type {
  RemoveCheck,
  RemoveDeployedSkillResult,
  RemoveToolCheck,
  RemoveWarning,
  WriteReport,
} from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  RemovalRefusal,
  RemoveAnswer,
  RemoveCheckAnswer,
  TargetCheckRefusal,
} from "../server-answer-test-helpers";
import {
  expectTooltipCause,
  htmlElement,
  renderAtUrl,
  sentence,
  stubResponse,
} from "../test-utils";
import { RemoveSkillFlow } from "./remove-skill-flow";
import { ScreenHost } from "./remove-skill-row-test-helpers";
import { SKILL_MARKS, type SkillMark } from "./skill-mark";

// The flow as its callers mount it, with only `fetch` stubbed. Claims a row
// already makes through its menu live in remove-skill-row*.test.tsx.

afterEach(() => {
  vi.unstubAllGlobals();
  toast.dismiss();
});

type Target = Parameters<typeof RemoveSkillFlow>[0]["target"];
type CheckAnswer = () => RemoveCheckAnswer | Promise<never>;
type RemovalAnswer = () => RemoveAnswer | Promise<never>;
type RemovedScope = Extract<
  RemoveDeployedSkillResult,
  { ok: true }
>["removed"]["scope"];

const REPO_TARGET: Target = {
  kind: "repo",
  repoPath: "/Users/me/project",
  name: "…/me/project",
};
const CLAUDE_PATH = "~/.claude/skills";
const AGENTS_PATH = "~/.agents/skills";
// The next step for local edits in a folder Global does not write.
const NOT_WRITTEN_STEP =
  "Global doesn't write to ~/.agents/skills because its tool isn't detected. Delete the copy yourself. Then select Remove skill again.";
const GLOBAL_TARGET: Target = {
  kind: "global",
  folders: [CLAUDE_PATH, AGENTS_PATH],
};
const ONE_TOOL: Target = { kind: "global", folders: [CLAUDE_PATH] };
const RECEIPT = "b".repeat(64);

const never = () => new Promise<never>(() => {});
const removed =
  (scope: RemovedScope = { kind: "repo" }): RemovalAnswer =>
  () => ({
    body: {
      removed: { type: "skill", name: "tdd", version: "v0.5.0", scope },
    },
  });

const answer =
  (check: RemoveCheck): CheckAnswer =>
  () => ({ body: { check, receipt: RECEIPT } });
const repoCheck = (warning: RemoveWarning | null = null) =>
  answer({ scope: "repo", warning });
const toolChecks = (
  warnings: Partial<Record<RemoveToolCheck["tool"], RemoveWarning | null>>,
) =>
  answer({
    scope: "global",
    // Object.entries widens the keys to string; they came in as tools.
    tools: (
      Object.entries(warnings) as [
        RemoveToolCheck["tool"],
        RemoveWarning | null,
      ][]
    ).map(([tool, warning]) => ({
      tool,
      path: tool === "claude" ? CLAUDE_PATH : AGENTS_PATH,
      detected: true,
      warning,
    })),
  });
const cleanTools = (...tools: RemoveToolCheck["tool"][]) =>
  toolChecks(Object.fromEntries(tools.map((tool) => [tool, null])));
const refusedCheck =
  (body: TargetCheckRefusal, status: number): CheckAnswer =>
  () => ({ body, status });
const failedWith =
  (body: RemovalRefusal, status: number): RemovalAnswer =>
  () => ({ body, status });
const REFUSED = refusedCheck({ error: "repo-not-registered" }, 403);
const CHECK_FAILED = refusedCheck({ error: "preflight-failed" }, 502);
const REMOVE_FAILED = failedWith({ error: "remove-failed" }, 502);
const MAY_LOSE: RemoveWarning = "cannot-verify-local-edits";

function renderFlow({
  target = REPO_TARGET,
  version = "v0.5.0" as string | null,
  preflight = repoCheck(),
  remove = removed(
    target.kind === "repo"
      ? { kind: "repo" }
      : { kind: "global", tools: ["claude", "codex"] },
  ),
  mark = null as SkillMark | null,
}: {
  target?: Target;
  version?: string | null;
  preflight?: CheckAnswer;
  remove?: RemovalAnswer;
  mark?: SkillMark | null;
} = {}) {
  const fetchMock = vi.fn(async (path: string) =>
    stubResponse(
      await (path === "/api/deploy/remove/preflight" ? preflight() : remove()),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  const onCancel = vi.fn();
  const onRemoved = vi.fn();
  const { unmount } = renderAtUrl(
    <ScreenHost>
      <RemoveSkillFlow
        skillName="tdd"
        version={version}
        target={target}
        mark={mark}
        onCancel={onCancel}
        onRemoved={onRemoved}
      />
    </ScreenHost>,
    "/",
  );
  const removeCalls = () =>
    fetchMock.mock.calls.filter(([path]) => path === "/api/deploy/remove");
  return { onCancel, onRemoved, removeCalls, unmount };
}

// The confirm, once the check has answered and offered the removal.
const answered = () =>
  waitFor(() => {
    const button = screen.getByRole("button", { name: "Remove skill" });
    expect(button).not.toHaveAttribute("aria-disabled");
    return button;
  });

async function confirm() {
  await userEvent.click(await answered());
}

async function fail() {
  await confirm();
  return screen.findByRole("alert");
}

// A removal that never answers, so the in-flight dialog can be read.
async function removing() {
  await confirm();
  return screen.findByRole("button", { name: /removing/i });
}

// The cockpit's type scale, largest first. Tests assert a step's position, not its size.
const SCALE = [
  "text-title",
  "text-prose",
  "text-prose",
  "text-row",
  "text-meta",
  "text-meta",
  "text-meta",
  "text-meta",
];
const stepOf = (element: HTMLElement) =>
  SCALE.findIndex((size) => element.className.includes(size));

const rowFor = (name: string) =>
  screen
    .getAllByRole("listitem")
    .find((row) => row.textContent?.includes(name)) as HTMLElement;

const footerClose = () =>
  screen.getAllByRole("button", { name: "Close" }).at(-1) as HTMLElement;

const removalIn = (
  places: { tool: string; path: string | null; state: string }[],
) => ({
  release: "v1.0.0",
  places: places.map(({ tool, path, state }) => ({
    tool,
    path,
    detected: true,
    skills: [{ name: "tdd", state }],
  })),
});

type RemovalState = "removed" | "not-removed" | "not-confirmed";

const validRemoval = (
  places: {
    tool: "claude" | "codex";
    path: string | null;
    state: RemovalState;
  }[],
) =>
  ({
    release: "v1.0.0",
    places: places.map(({ tool, path, state }) => ({
      tool,
      path,
      detected: true,
      skills: [{ name: "tdd", state }],
    })),
  }) satisfies WriteReport;

const repoRemoval = (state: RemovalState) =>
  validRemoval([
    { tool: "claude", path: null, state },
    { tool: "codex", path: null, state },
  ]);

describe("RemoveSkillFlow", () => {
  it("asks without a version when the row has none to name", async () => {
    renderFlow({ version: null });

    expect(
      await screen.findByRole("heading", { level: 2, name: "Remove tdd" }),
    ).toBeInTheDocument();
  });

  // This dialog deletes files, so Enter on open must never remove anything.
  it("takes focus onto Cancel when it opens", async () => {
    renderFlow();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );
  });

  describe("its ledger of targets", () => {
    it("names the repository in a single row, as the table does", async () => {
      renderFlow();
      await answered();

      expect(screen.getAllByRole("listitem").map((r) => r.textContent)).toEqual(
        ["…/me/project"],
      );
    });

    it("keeps the repository on one line, its full path on hover", async () => {
      renderFlow();
      await answered();

      const name = screen.getByText("…/me/project");
      expect(name).toHaveClass("truncate");
      expect(name).toHaveAttribute("title", "/Users/me/project");
    });

    it("introduces the ledger with one heading, after what the removal changes", async () => {
      renderFlow();
      await answered();

      expect(
        screen.getByRole("heading", {
          level: 3,
          name: "Targets · 1",
        }),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
        "The skill is only removed from these targets. To add it back, select Deploy skill.",
      );
    });

    // No per-tool remove: apm's uninstall has no -t, so rows have nothing to press.
    it("gives no row anything to press, focus, read as a control, or a glyph", async () => {
      renderFlow({
        target: GLOBAL_TARGET,
        preflight: cleanTools("claude", "codex"),
      });
      await answered();

      for (const row of screen.getAllByRole("listitem")) {
        expect(
          row.querySelector("button, a, input, [role='button']"),
        ).toBeNull();
        expect(row.querySelector("[tabindex]")).toBeNull();
        expect(row).not.toHaveAttribute("tabindex");
        expect(row).not.toHaveAttribute("onclick");
        expect(row.textContent).not.toMatch(/[▲⚠✕✓·•→]/);
      }
    });
  });

  describe("its footer controls", () => {
    it("confirms and cancels with fixed labels that carry no name", async () => {
      renderFlow();

      const confirm = await answered();
      expect(confirm).toHaveTextContent("Remove skill");
      expect(confirm).not.toHaveTextContent("tdd");
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveTextContent(
        "Cancel",
      );
    });

    it("confirms with the outlined danger button", async () => {
      renderFlow();

      const confirm = await answered();
      expect(confirm).toHaveClass("text-red-11", "border-red-7");
      expect(confirm).not.toHaveClass("bg-gray-12");
    });

    it("puts Cancel on the leading side of the footer", () => {
      renderFlow({ preflight: never });

      const cancel = screen.getByRole("button", { name: "Cancel" });
      expect(cancel.parentElement?.firstElementChild).toBe(cancel);
      expect(cancel.parentElement).toHaveClass("justify-between");
    });

    it("cancels through the host", async () => {
      const { onCancel } = renderFlow();
      await answered();

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

      expect(onCancel).toHaveBeenCalledTimes(1);
    });
  });

  describe("while the removal is in flight", () => {
    it("holds both controls unpressable, naming nobody", async () => {
      renderFlow({ remove: never });

      const busy = await removing();
      expect(busy).toHaveAttribute("aria-disabled", "true");
      expect(busy).not.toHaveTextContent("tdd");
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
    });
  });

  describe("once a removal has failed", () => {
    it("offers close and the same confirm, and nothing else", async () => {
      renderFlow({ remove: REMOVE_FAILED });

      // A retry picks up only what the failure left behind.
      expect(await fail()).not.toHaveTextContent(/mixed state/i);

      expect(footerClose()).toBeEnabled();
      expect(
        screen.getByRole("button", { name: "Remove skill" }),
      ).toBeEnabled();
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Confirm removal" }),
      ).toBeNull();
    });

    it("states one failure only, directly above the footer", async () => {
      renderFlow({ remove: REMOVE_FAILED });
      await fail();

      const alerts = screen.getAllByRole("alert");
      expect(alerts).toHaveLength(1);
      expect(alerts[0]?.compareDocumentPosition(footerClose())).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });

    it("wears danger with a glyph and its own label, whatever the server said", async () => {
      renderFlow({
        remove: () => ({
          brokenBody: { error: "remove-failed", message: "apm printed this" },
          status: 502,
        }),
      });

      const alert = await fail();
      expect(alert.className).toContain("-red-");
      expect(alert.className).not.toContain("amber");
      expect(alert).toHaveTextContent("✕");
      const label = within(alert).getByText("Removal outcome unknown");
      expect(label.className).not.toContain("font-mono");
      expect(label.className).toContain("font-semibold");
      expect(alert).not.toHaveTextContent("apm printed this");
    });

    it("never names a failure more quietly than it explains it", async () => {
      renderFlow({ remove: REMOVE_FAILED });
      await fail();

      const label = screen.getByText("Removal outcome unknown");
      const message = screen.getByText(
        "The copy may be gone or may still be there. Confirm the removal again to delete whatever is left.",
      );
      expect(stepOf(label)).toBeGreaterThanOrEqual(0);
      expect(stepOf(label)).toBeLessThanOrEqual(stepOf(message));
    });
  });

  describe("what the failed removal came off, target by target", () => {
    const partial = validRemoval([
      { tool: "claude", path: "~/.claude/skills", state: "removed" },
      { tool: "codex", path: "~/.agents/skills", state: "not-removed" },
    ]);
    const partialFailure = failedWith(
      { error: "remove-failed", report: partial },
      502,
    );
    const groupOf = (name: string) =>
      screen.getByText(name).closest("section")?.querySelector("h3")
        ?.textContent;

    const renderPartialFailure = (preflight = cleanTools("claude", "codex")) =>
      renderFlow({
        target: GLOBAL_TARGET,
        preflight,
        remove: partialFailure,
      });

    it("counts the folders it came off in the report's heading, the ledger gone", async () => {
      renderPartialFailure();
      await fail();

      expect(
        screen.getByText("Removed from 1 of 2 folders."),
      ).toBeInTheDocument();
      expect(screen.queryByText("Writes to")).toBeNull();
    });

    it("puts each target under its outcome, the failed one first", async () => {
      renderPartialFailure();
      await fail();

      expect(groupOf(AGENTS_PATH)).toBe("Not removed · 1");
      expect(groupOf(CLAUDE_PATH)).toBe("Removed · 1");
      expect(
        screen.getAllByRole("listitem").map((row) => row.textContent),
      ).toEqual([AGENTS_PATH, CLAUDE_PATH]);
    });

    it("sets each folder as a machine value", async () => {
      renderPartialFailure();
      await fail();

      for (const path of [AGENTS_PATH, CLAUDE_PATH]) {
        expect(screen.getByText(path)).toHaveAttribute("translate", "no");
      }
    });

    it("states the reason once, in a bar above the targets", async () => {
      renderPartialFailure();
      const alert = await fail();

      expect(alert).toHaveTextContent("Removal outcome unknown");
      expect(screen.getAllByText("Removal outcome unknown")).toHaveLength(1);
      expect(
        alert.compareDocumentPosition(
          screen.getByRole("heading", { level: 3, name: "Not removed · 1" }),
        ),
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      for (const row of screen.getAllByRole("listitem")) {
        expect(row).not.toContainElement(alert);
      }
    });

    it("never reads a target the probe could not answer for as removed", async () => {
      renderFlow({
        remove: failedWith(
          {
            error: "remove-failed",
            report: repoRemoval("not-confirmed"),
          },
          502,
        ),
      });
      await fail();

      expect(groupOf("…/me/project")).toBe("Outcome unknown · 1");
    });

    it("drops the cost it named before the attempt", async () => {
      renderPartialFailure(toolChecks({ claude: null, codex: MAY_LOSE }));
      await fail();

      expect(screen.getByRole("dialog")).not.toHaveTextContent(
        /may lose work/i,
      );
    });

    it("still offers the same confirm beside the report", async () => {
      renderPartialFailure();
      await fail();

      expect(
        screen.getByRole("button", { name: "Remove skill" }),
      ).toBeEnabled();
    });

    // Nothing validates the failure's body: a report this build cannot read is
    // dropped whole, never drawn from a guess.
    it("states the failure alone when the answer proved nothing it can read", async () => {
      const reports = [
        undefined,
        removalIn([{ tool: "claude", path: null, state: "maybe" }]),
        removalIn([
          { tool: "claude", path: "~/.claude/skills", state: "probably" },
        ]),
        {
          release: "v1.0.0",
          places: [
            {
              tool: "cursor",
              path: null,
              detected: true,
              skills: [{ name: "tdd", state: "removed" }],
            },
          ],
        },
        { release: "v1.0.0" },
        { places: [] },
        "removed",
      ];
      for (const report of reports) {
        const { unmount } = renderFlow({
          remove: () => ({
            brokenBody: { error: "remove-failed", report },
            status: 502,
          }),
        });

        expect(await fail()).toHaveTextContent("Removal outcome unknown");
        expect(screen.queryAllByRole("listitem")).toEqual([]);
        unmount();
      }
    });

    it("states the failure alone when the request never reached the server", async () => {
      renderFlow({
        remove: () => Promise.reject(new TypeError("network down")),
      });

      expect(await fail()).toHaveTextContent(
        "Nothing confirmed the removal. Check the target on the Deploy-state screen to see whether the skill is still deployed.",
      );
      expect(screen.queryAllByRole("listitem")).toEqual([]);
    });
  });

  describe("when the copy changed since the check", () => {
    const restating = (first: RemoveAnswer): RemovalAnswer => {
      let attempts = 0;
      return () => {
        attempts += 1;
        return attempts === 1 ? first : removed()();
      };
    };
    // A fresh counter per test: each one's first attempt is refused.
    const restated = () =>
      restating({
        body: {
          error: "cost-not-acknowledged",
          check: { scope: "repo", warning: MAY_LOSE },
          receipt: "c".repeat(64),
        },
        status: 409,
      });

    it("wears the amber of a cost, never the danger of a failure", async () => {
      renderFlow({ remove: restated() });

      const alert = await fail();
      expect(alert.className).toContain("amber");
      expect(alert.className).not.toContain("-red-");
      expect(alert).toHaveTextContent("⚠");
      expect(alert).toHaveTextContent(
        "Removal not confirmed" +
          "Nothing was removed. A copy changed after the check. Read the list again, then select Remove skill.",
      );
    });

    it("carries the one confirm in its panel, and Cancel still leaves", async () => {
      renderFlow({ remove: restated() });

      const alert = await fail();
      const confirm = screen.getByRole("button", { name: "Remove skill" });
      expect(alert).toContainElement(confirm);
      expect(confirm).toBeEnabled();
      expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    });

    it("describes the leave control by the panel's busy label while that confirm runs", async () => {
      const first = restated();
      let attempts = 0;
      renderFlow({
        remove: () => {
          attempts += 1;
          return attempts === 1 ? first() : never();
        },
      });

      const alert = await fail();
      await userEvent.click(
        within(alert).getByRole("button", { name: "Remove skill" }),
      );

      await waitFor(() =>
        expectTooltipCause(
          screen.getByRole("button", { name: /^(Cancel|Close)$/ }),
          "Removing…",
        ),
      );
    });

    // All or nothing: a fresh cost paired with an older consent is #364.
    it("states a failure, offering no new consent, for a restatement it cannot read", async () => {
      for (const body of [
        { check: { scope: "repo", warning: null } },
        {
          check: { scope: "repo", warning: "some-future-warning" },
          receipt: "c".repeat(64),
        },
      ]) {
        const { unmount } = renderFlow({
          remove: restating({
            brokenBody: { error: "cost-not-acknowledged", ...body },
            status: 409,
          }),
        });

        const alert = await fail();
        expect(alert.className).toContain("-red-");
        expect(alert).not.toContainElement(
          screen.getByRole("button", { name: "Remove skill" }),
        );
        unmount();
      }
    });

    it("ignores a priced body on any other refusal", async () => {
      renderFlow({
        remove: failedWith(
          {
            error: "remove-failed",
            check: { scope: "repo", warning: MAY_LOSE },
            receipt: "c".repeat(64),
          },
          409,
        ),
      });

      const alert = await fail();
      expect(alert).toHaveTextContent("Removal outcome unknown");
      expect(alert.className).not.toContain("amber");
    });
  });

  describe("a skill that stays with an Unverified copy", () => {
    it("warns that the removal overwrites it, and still offers the removal", async () => {
      renderFlow({
        preflight: answer({
          scope: "repo",
          warning: null,
          keptUnverified: [{ name: "prototype", folders: [] }],
        }),
      });
      await answered();

      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveTextContent("Overwrites an unverified skill");
      expect(
        within(dialog).getByText(
          sentence(
            "Removing a skill also redeploys existing skills. prototype is unverified, so any edits in its copy will be lost.",
          ),
        ),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByRole("button", { name: "Remove skill" }),
      ).not.toHaveAttribute("aria-disabled", "true");
    });

    it("gives way to the restated price once a copy changed after the check", async () => {
      renderFlow({
        preflight: answer({
          scope: "repo",
          warning: null,
          keptUnverified: [{ name: "prototype", folders: [] }],
        }),
        remove: () => ({
          body: {
            error: "cost-not-acknowledged",
            check: {
              scope: "repo",
              warning: MAY_LOSE,
              keptUnverified: [{ name: "prototype", folders: [] }],
            },
            receipt: "c".repeat(64),
          },
          status: 409,
        }),
      });
      await answered();
      await userEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Remove skill",
        }),
      );

      await fail();
      expect(screen.getByRole("dialog")).not.toHaveTextContent(
        /unverified skill/i,
      );
    });

    it("shows no such warning when every skill that stays is verified", async () => {
      renderFlow({ preflight: repoCheck() });
      await answered();

      expect(screen.getByRole("dialog")).not.toHaveTextContent(
        /unverified skill/i,
      );
    });
  });

  describe("what the check says, on the row it is about", () => {
    it("marks only the tool whose copy carries a cost, in amber with its glyph", async () => {
      renderFlow({
        target: GLOBAL_TARGET,
        preflight: toolChecks({ claude: null, codex: MAY_LOSE }),
      });
      await answered();

      expect(rowFor(AGENTS_PATH)).toHaveTextContent(
        "Nothing recorded. May lose work.",
      );
      expect(rowFor(AGENTS_PATH)).not.toHaveTextContent(/local edits/i);
      expect(rowFor(AGENTS_PATH).className).toContain("amber");
      expect(rowFor(AGENTS_PATH)).toHaveTextContent("⚠");
      expect(rowFor(CLAUDE_PATH)).not.toHaveTextContent(/may lose work/i);
      expect(rowFor(CLAUDE_PATH).className).not.toContain("amber");
      expect(rowFor(CLAUDE_PATH)).not.toHaveTextContent("⚠");
    });

    it("keeps a check that never ran apart from a missing baseline", async () => {
      renderFlow({
        target: GLOBAL_TARGET,
        preflight: toolChecks({ claude: "check-did-not-run", codex: null }),
      });
      await answered();

      const row = rowFor(CLAUDE_PATH);
      expect(row).toHaveTextContent("Check didn't run. May lose work.");
      expect(row).not.toHaveTextContent(/nothing recorded/i);
    });

    it("reads a tool the answer left out as unchecked, never as clean", async () => {
      renderFlow({
        target: GLOBAL_TARGET,
        preflight: toolChecks({ claude: null }),
      });
      await answered();

      expect(rowFor(AGENTS_PATH)).toHaveTextContent("Check didn't run");
      expect(rowFor(CLAUDE_PATH)).not.toHaveTextContent("Check didn't run");
    });

    it("states a failed check on every row, because it answered for none", async () => {
      renderFlow({ target: GLOBAL_TARGET, preflight: CHECK_FAILED });
      await answered();

      for (const row of screen.getAllByRole("listitem")) {
        expect(row).toHaveTextContent("Check didn't run. May lose work.");
      }
    });

    it("puts the repo scope's answer on its single row, with no separate block", async () => {
      renderFlow({ preflight: repoCheck(MAY_LOSE) });
      await answered();

      const rows = screen.getAllByRole("listitem");
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveTextContent("Nothing recorded. May lose work.");
      expect(screen.getByRole("dialog")).not.toHaveTextContent(
        /removing it deletes them|copy them out/i,
      );
    });

    it("shows no cost and keeps the neutral outline once the copy came back clean", async () => {
      renderFlow({ preflight: repoCheck() });

      expect(await answered()).not.toHaveAttribute("aria-disabled");
      const dialog = screen.getByRole("dialog");
      expect(dialog.className).not.toContain("drift");
      expect(dialog).not.toHaveTextContent(
        /may lose work|deleted too|deleted in full/i,
      );
    });

    it("leaves the confirm usable when the check did not run on the copy", async () => {
      const { removeCalls } = renderFlow({
        preflight: repoCheck("check-did-not-run"),
      });

      await confirm();

      await waitFor(() => expect(removeCalls()).toHaveLength(1));
    });
  });

  describe("while the check is still running", () => {
    it("leaves every row plain, with no fill and no glyph", () => {
      renderFlow({ target: GLOBAL_TARGET, preflight: never });

      for (const row of screen.getAllByRole("listitem")) {
        expect(row.className).not.toContain("amber");
        expect(row).not.toHaveTextContent("⚠");
        expect(row).not.toHaveTextContent(/may lose work|deleted too/i);
      }
      expect(screen.getByRole("dialog").className).not.toContain("drift");
    });

    it("holds the confirm, naming the check as its cause, and leaves cancel usable", async () => {
      const { removeCalls } = renderFlow({ preflight: never });

      const confirm = screen.getByRole("button", { name: "Remove skill" });
      expectTooltipCause(confirm, "Checking for local edits…");
      await userEvent.click(confirm);
      expect(removeCalls()).toEqual([]);
      expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    });
  });

  describe("its voice", () => {
    it("addresses nobody as 'you' or 'we', in any state", async () => {
      const states: [CheckAnswer, () => Promise<unknown>][] = [
        [never, async () => undefined],
        [CHECK_FAILED, answered],
        ...([null, MAY_LOSE, "check-did-not-run"] as const).map(
          (warning) =>
            [toolChecks({ claude: warning, codex: warning }), answered] as [
              CheckAnswer,
              () => Promise<unknown>,
            ],
        ),
        [REFUSED, () => screen.findByRole("alert")],
      ];

      for (const [preflight, settled] of states) {
        const { unmount } = renderFlow({ target: GLOBAL_TARGET, preflight });
        await settled();

        expect(screen.getByRole("dialog").textContent).not.toMatch(
          /\b(you|your|we|our)\b/i,
        );
        unmount();
      }
    });

    it("claims no more about the edits than the check can prove", async () => {
      renderFlow({ preflight: repoCheck(MAY_LOSE) });
      await answered();

      const dialog = screen.getByRole("dialog");
      expect(dialog).not.toHaveTextContent(/central/i);
      expect(dialog).not.toHaveTextContent(/nowhere else|for good|only copy/i);
    });

    it("promises no redeploy, because a redeploy pins to the latest tag", async () => {
      renderFlow();
      await answered();

      expect(screen.getByRole("dialog")).not.toHaveTextContent(
        /^overwrite and deploy it$/i,
      );
    });
  });

  describe("its typography", () => {
    it("sets folder paths as machine values and sentences as prose", async () => {
      renderFlow({
        target: GLOBAL_TARGET,
        preflight: toolChecks({ claude: MAY_LOSE, codex: null }),
      });
      await answered();

      for (const name of [CLAUDE_PATH, AGENTS_PATH]) {
        expect(screen.getByText(name).className).toContain("font-mono");
      }
      expect(
        screen.getByRole("heading", { level: 3, name: "Writes to" }).className,
      ).toContain("font-ui");
      expect(
        screen.getByText("Nothing recorded. May lose work.").className,
      ).toContain("font-ui");
    });

    it("steps the ledger above the lead-in that introduces it", async () => {
      renderFlow();
      await answered();

      const leadIn = screen.getByRole("heading", {
        level: 3,
        name: "Targets · 1",
      });
      const name = screen.getByText("…/me/project");
      expect(name.className).not.toContain("font-mono");
      expect(stepOf(name)).toBeGreaterThanOrEqual(0);
      expect(stepOf(name)).toBeLessThan(stepOf(leadIn));
      expect(leadIn.className).toContain("text-gray-11");
      expect(name.className).not.toContain("text-gray-11");
    });
  });

  describe("when the check refused over local edits", () => {
    const LOCAL_EDITS = refusedCheck(
      { error: "deployed-diverged-from-lock" },
      409,
    );
    const OTHER_SKILLS = refusedCheck(
      { error: "kept-diverged-from-lock", blockingCopies: [] },
      409,
    );

    it.each([
      [
        "its own copy, edited in the Harness",
        LOCAL_EDITS,
        SKILL_MARKS["edits-in-harness"],
        "Edits in your clone",
        "The skill wasn't removed. First select Deploy skill to restore the released files.",
      ],
      [
        "its own copy, edited here",
        LOCAL_EDITS,
        SKILL_MARKS["local-edits"],
        "Local edits",
        "The skill wasn't removed. First select Deploy skill to restore the released files.",
      ],
      [
        "other skills",
        OTHER_SKILLS,
        SKILL_MARKS["up-to-date"],
        "Other skills have local edits",
        "Nothing was removed. Removing would overwrite their edits. On Deploy-state, select Import local edits first.",
      ],
    ])(
      "names %s by the reading's word, what failed and its one step",
      async (_, preflight, mark, word, message) => {
        renderFlow({ preflight, mark });

        const alert = await screen.findByRole("alert");
        expect(within(alert).getByText(word)).toBeInTheDocument();
        expect(within(alert).getByText(message)).toBeInTheDocument();
        expect(alert.textContent).toBe(`✕${word}${message}`);
      },
    );

    it("names the same reading when the removal itself is refused", async () => {
      renderFlow({
        remove: failedWith({ error: "deployed-diverged-from-lock" }, 409),
        mark: SKILL_MARKS["edits-in-harness"],
      });

      const alert = await fail();
      expect(
        within(alert).getByText("Edits in your clone"),
      ).toBeInTheDocument();
      expect(alert).toHaveTextContent(
        "First select Deploy skill to restore the released files.",
      );
    });
  });

  describe("when the check came back refused", () => {
    const refusedOn = async (target: Target = REPO_TARGET) => {
      const rendered = renderFlow({ target, preflight: REFUSED });
      return { ...rendered, alert: await screen.findByRole("alert") };
    };

    it("labels the block, in red with a glyph a screen reader skips", async () => {
      const { alert } = await refusedOn();

      expect(alert.className).toContain("-red-");
      expect(alert.querySelector("[aria-hidden='true']")).toHaveTextContent(
        "✕",
      );
      expect(
        within(alert).getByText("Repository not registered"),
      ).not.toHaveAttribute("aria-hidden");
      expect(alert).toHaveTextContent(
        "Select Register repository on the Repositories screen, then remove again.",
      );
    });

    it("lists no target and promises nothing, because nothing is lost", async () => {
      await refusedOn(GLOBAL_TARGET);

      const dialog = screen.getByRole("dialog");
      expect(screen.queryAllByRole("listitem")).toEqual([]);
      expect(screen.queryByText(/^Targets ·/)).toBeNull();
      expect(dialog).not.toHaveTextContent(/couldn't check this copy/i);
      expect(dialog).not.toHaveTextContent(/^overwrite and deploy it$/i);
    });

    it("leaves exactly one control in the footer, and it closes", async () => {
      const { onCancel } = await refusedOn();

      expect(
        screen.getAllByRole("button").map((control) => control.textContent),
      ).toEqual(["Close"]);
      await userEvent.click(footerClose());
      expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it("describes itself with the refusal, now that it is the whole panel", async () => {
      const { alert } = await refusedOn();

      expect(screen.getByRole("dialog").getAttribute("aria-describedby")).toBe(
        alert.id,
      );
    });
  });

  describe("on the global target", () => {
    it("lists the Global folders under Writes to, by path, naming no tool", async () => {
      renderFlow({
        target: GLOBAL_TARGET,
        preflight: cleanTools("claude", "codex"),
      });
      await answered();

      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveTextContent("Writes to");
      expect(dialog).not.toHaveTextContent(/Targets ·/);
      expect(dialog).not.toHaveTextContent(/Claude Code|Codex/);
    });

    it("lists one row per folder, in the order the check named them", async () => {
      renderFlow({
        target: { kind: "global", folders: [AGENTS_PATH, CLAUDE_PATH] },
        preflight: cleanTools("codex", "claude"),
      });
      await answered();

      expect(
        screen.getAllByRole("listitem").map((row) => row.textContent),
      ).toEqual([AGENTS_PATH, CLAUDE_PATH]);
    });

    it("lists an undetected tool's folder the last skill's removal deletes, muted", async () => {
      renderFlow({
        target: ONE_TOOL,
        preflight: answer({
          scope: "global",
          tools: [
            {
              tool: "claude",
              path: CLAUDE_PATH,
              detected: true,
              warning: null,
            },
            {
              tool: "codex",
              path: AGENTS_PATH,
              detected: false,
              warning: null,
            },
          ],
        }),
      });
      await answered();

      const [claude, agents] = screen.getAllByRole("listitem");
      expect(claude).toHaveTextContent(CLAUDE_PATH);
      expect(agents).toHaveTextContent(`${AGENTS_PATH}Codex not detected`);
      expect(
        within(htmlElement(agents))
          .getByText(AGENTS_PATH)
          .closest(".text-gray-11"),
      ).not.toBeNull();
    });

    it("states the folder's local edits as the bulk dialog does: its reading and one step", async () => {
      renderFlow({
        target: ONE_TOOL,
        preflight: refusedCheck(
          {
            error: "deployed-diverged-from-lock",
            folders: [AGENTS_PATH],
          },
          409,
        ),
      });

      const alert = await screen.findByRole("alert");
      expect(within(alert).getByText("Local edits")).toBeInTheDocument();
      expect(alert).toHaveTextContent(
        "First select Deploy skill to restore the released files.",
      );
      expect(alert).not.toHaveTextContent(/changed after deployment/);
    });

    it("gives a next step that works for a folder Global does not write", async () => {
      renderFlow({
        target: ONE_TOOL,
        preflight: refusedCheck(
          {
            error: "deployed-diverged-from-lock",
            folders: [AGENTS_PATH],
            notWritten: [AGENTS_PATH],
          },
          409,
        ),
      });

      expect(
        await screen.findByText(sentence(NOT_WRITTEN_STEP)),
      ).toBeInTheDocument();
    });

    it("names the single detected tool's folder when the machine has only one", async () => {
      renderFlow({ target: ONE_TOOL, preflight: cleanTools("claude") });
      await answered();

      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveTextContent(CLAUDE_PATH);
      expect(dialog).not.toHaveTextContent(AGENTS_PATH);
    });

    it("says nothing extra, in the neutral outline, when every copy is clean", async () => {
      renderFlow({
        target: GLOBAL_TARGET,
        preflight: cleanTools("claude", "codex"),
      });
      await answered();

      expect(screen.getAllByRole("listitem")).toHaveLength(2);
      expect(screen.getByRole("dialog").className).not.toContain("drift");
    });
  });

  describe("announcing the removal", () => {
    it("keeps a long repo label whole", async () => {
      const name = "…/client-work/a-repository-with-a-very-long-name";
      renderFlow({
        target: { kind: "repo", repoPath: "/Users/me/x", name },
      });
      await confirm();

      expect(
        await screen.findByText(sentence(`Removed tdd v0.5.0 from ${name}.`)),
      ).toBeInTheDocument();
    });

    it("names Global, never its tools", async () => {
      const { onRemoved } = renderFlow({
        target: ONE_TOOL,
        preflight: cleanTools("claude"),
      });
      await confirm();

      expect(
        await screen.findByText(sentence("Removed tdd v0.5.0 from Global.")),
      ).toBeInTheDocument();
      expect(onRemoved).toHaveBeenCalledTimes(1);
    });
  });
});
