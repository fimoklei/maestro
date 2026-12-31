import type {
  HarnessRelease,
  InventorySkill,
  WaitingChange,
} from "@maestro/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { skillMark } from "../deploy-state/skill-mark";
import type { DriftStatus } from "../drift/drift-view-model";
import type { SkillDeployment } from "../inventory/skill-deployments";
import { skillState } from "../inventory/skill-status";
import { expectDescription, openFootMenu, sentence } from "../test-utils";
import { releaseVersion, UNKNOWN_FACT_VALUE } from "../ui/band-copy";
import type { FootItem } from "../ui/foot-actions";
import { SkillDetailPane } from "./skill-detail-pane";
import { deployedToLine } from "./skills-copy";

const tdd: InventorySkill = {
  type: "skill",
  name: "tdd",
  path: ".apm/skills/tdd",
  pendingRelease: null,
  description: "Test-driven development.",
};

const dep = (
  label: string,
  release: string,
  status: DriftStatus,
): SkillDeployment => ({
  label,
  release,
  status,
  mark: skillMark(undefined, status),
  bucket: status === "behind" ? "behind" : "up-to-date",
  edited: false,
  version: release,
  target: { kind: "repo", repoPath: `/dev/${label}` },
  removeTarget: { kind: "repo", repoPath: `/dev/${label}`, name: label },
  updateName: label,
  rowId: `repo:/dev/${label}`,
  updatable: false,
});

const DEPLOY: FootItem = { label: "Deploy skill", onSelect: () => {} };

function renderPane(overrides: {
  deployments?: SkillDeployment[];
  targetCount?: number | null;
  behindCount?: number;
  localEditsCount?: number;
  unknownCount?: number;
  latestRelease?: HarnessRelease;
  waiting?: WaitingChange | null;
  pending?: boolean;
  unreadable?: boolean;
  category?: string | null;
  footItems?: FootItem[];
  targetItems?: ComponentProps["targetItems"];
  onClose?: () => void;
  getTriggerElement?: (name: string) => HTMLElement | null;
}) {
  const deployments = overrides.deployments ?? [];
  // A null count is a read still in flight.
  const targetCount =
    overrides.targetCount === undefined
      ? deployments.length
      : overrides.targetCount;
  const rollup = {
    targetCount: targetCount ?? 0,
    behindCount: overrides.behindCount ?? 0,
    newerReleaseCount: overrides.behindCount ?? 0,
    unknownCount: overrides.unknownCount ?? 0,
    localEditsCount: overrides.localEditsCount ?? 0,
    editsInHarnessCount: 0,
    pending: overrides.pending ?? targetCount === null,
    unreadable: overrides.unreadable ?? false,
  };
  return render(
    <SkillDetailPane
      primitive={tdd}
      waiting={overrides.waiting ?? null}
      rollup={rollup}
      state={skillState(
        rollup,
        deployments,
        releaseVersion(overrides.latestRelease),
      )}
      latestRelease={overrides.latestRelease}
      deployments={deployments}
      targetItems={overrides.targetItems ?? (() => [])}
      footItems={overrides.footItems ?? [DEPLOY]}
      barHoldsPrimary={false}
      onClose={overrides.onClose ?? (() => {})}
      getTriggerElement={overrides.getTriggerElement ?? (() => null)}
      listHeadingRef={null}
      category={overrides.category}
      footMenu={null}
    />,
    // The pending release sentence links the Harness screen.
    { wrapper: MemoryRouter },
  );
}

type ComponentProps = React.ComponentProps<typeof SkillDetailPane>;

// One row per target: its mark, its name, the release it follows, its ⋮.
const targetRow = (label: string) =>
  screen
    .getAllByRole("listitem")
    .find((item) => within(item).queryByText(label) !== null) as HTMLElement;

// A fact row: its label beside its value (#1065).
const fact = (label: string) =>
  screen.queryAllByText(label).find((element) => element.tagName === "DT")
    ?.nextElementSibling?.textContent ?? null;

// The paragraph's first sentence: the description runs on after it.
const opening =
  (text: string) => (_content: string, element: Element | null) => {
    const opens = (node: Element) => (node.textContent ?? "").startsWith(text);
    return (
      element !== null &&
      opens(element) &&
      [...element.children].every((child) => !opens(child))
    );
  };

const pane = () => screen.getByRole("complementary", { name: "tdd detail" });

describe("SkillDetailPane", () => {
  it("names the skill and shows its description", () => {
    renderPane({});

    expect(screen.getByRole("heading", { name: /tdd/i })).toBeInTheDocument();
    expect(screen.getByText("Test-driven development.")).toBeInTheDocument();
  });

  // #1065: facts first, label beside value, then the description.
  it("states Targets as a label/value row, the description after it", () => {
    renderPane({
      deployments: [
        dep("Claude Code", "v1.0.0", "up-to-date"),
        dep("Codex", "v1.0.0", "up-to-date"),
        dep("acme-web", "v1.0.0", "up-to-date"),
      ],
    });

    expect(fact("Targets")).toBe("3");
    const list = screen
      .getByText("Targets", { selector: "dt" })
      .closest("dl") as HTMLElement;
    expect(list).toHaveClass("grid-cols-[auto_1fr]");
    expect(
      list.compareDocumentPosition(
        // The state sentence opens the paragraph; the description ends it.
        screen.getByText(sentence(/Test-driven development\.$/)),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  // #1435: the pane states the skill's state without the sidebar or the table.
  it("states Status, the latest release and how many targets are behind", () => {
    renderPane({
      deployments: [
        dep("Claude Code", "v1.3.2", "behind"),
        dep("Codex", "v1.3.2", "behind"),
        dep("acme-web", "v1.4.0", "up-to-date"),
      ],
      behindCount: 2,
      latestRelease: { known: true, version: "v1.4.0" },
    });

    expect(fact("Status")).toBe("Behind");
    expect(fact("Latest release")).toBe("v1.4.0");
    expect(fact("Behind")).toBe("2 of 3");
  });

  it("reads seven facts for a deployed skill with a waiting change and a category", () => {
    renderPane({
      deployments: [
        dep("Claude Code", "v1.3.2", "behind"),
        dep("acme-web", "v1.4.0", "up-to-date"),
      ],
      behindCount: 1,
      latestRelease: { known: true, version: "v1.4.0" },
      category: "Testing",
      waiting: {
        type: "skill",
        name: "tdd",
        stage: "pending-release",
        change: "edit",
        renamedTo: null,
      },
    });

    expect(
      within(pane())
        .getAllByRole("term")
        .map((term) => [
          term.textContent,
          term.nextElementSibling?.textContent,
        ]),
    ).toEqual([
      ["Status", "Behind"],
      ["Stage", "Pending release"],
      ["Change", "Edit"],
      ["Latest release", "v1.4.0"],
      ["Targets", "2"],
      ["Behind", "1 of 2"],
      ["Category", "Testing"],
    ]);
  });

  it("puts the release sentence before the deploy sentence", () => {
    renderPane({
      deployments: [
        {
          ...dep("Codex", "v1.3.2", "behind"),
          edited: true,
          mark: skillMark("local-edits", "behind"),
        },
      ],
      localEditsCount: 1,
      latestRelease: { known: true, version: "v1.4.0" },
      waiting: {
        type: "skill",
        name: "tdd",
        stage: "pending-release",
        change: "deletion",
        renamedTo: null,
      },
    });

    const release = screen.getByText(
      sentence(
        "Select Create a release on the Harness screen to publish the deletion.",
      ),
    );
    const deploy = screen.getByText(opening("1 of 1 target has local edits."));
    expect(
      release.compareDocumentPosition(deploy) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(release).getByRole("link", { name: "Harness screen" }),
    ).toHaveAttribute("href", "/harness?open=pending-release%3Askill%3Atdd");
  });

  it("names the new name and branch of a merged skill rename", () => {
    renderPane({
      waiting: {
        type: "skill",
        name: "tdd",
        stage: "pending-release",
        change: "rename",
        renamedTo: "test-first",
      },
    });

    expect(fact("Change")).toBe("Rename");
    expect(
      screen.getByText(
        sentence(
          "This skill was renamed to test-first in the next release. Select Create a release on the Harness screen to publish it.",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("says when the Harness has no release yet", () => {
    renderPane({ latestRelease: { known: true, version: null } });

    expect(fact("Latest release")).toBe("Not released yet");
  });

  it("reads Unknown where the releases could not be read", () => {
    renderPane({ latestRelease: { known: false } });

    expect(fact("Latest release")).toBe(UNKNOWN_FACT_VALUE);
  });

  it("states the edited copy and the step that keeps it, first in the paragraph", () => {
    renderPane({
      deployments: [
        {
          ...dep("Codex", "v1.3.2", "behind"),
          edited: true,
          mark: skillMark("local-edits", "behind"),
        },
        dep("acme-web", "v1.4.0", "up-to-date"),
      ],
      localEditsCount: 1,
      latestRelease: { known: true, version: "v1.4.0" },
    });

    expect(fact("Status")).toBe("Local edits");
    expect(
      screen.getByText(
        opening(
          "1 of 2 targets has local edits. Select Import local edits on Deploy-state to keep them.",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("names the release the behind targets follow and the one Update target moves them to", () => {
    renderPane({
      deployments: [
        { ...dep("Claude Code", "v1.3.2", "behind"), updatable: true },
        { ...dep("Codex", "v1.3.2", "behind"), updatable: true },
        dep("acme-web", "v1.4.0", "up-to-date"),
      ],
      behindCount: 2,
      latestRelease: { known: true, version: "v1.4.0" },
    });

    expect(
      screen.getByText(
        opening(
          "2 of 3 targets follow v1.3.2. Select Update target to move them to v1.4.0.",
        ),
      ),
    ).toBeInTheDocument();
  });

  // The list's own line names the unread target; no sentence calls it clean.
  it("states no clean skill while a target's read failed", () => {
    renderPane({
      deployments: [dep("Claude Code", "v1.4.0", "up-to-date")],
      unreadable: true,
    });

    expect(fact("Status")).toBe("Unknown");
    expect(
      screen.queryByText(opening("No newer release changes this skill.")),
    ).toBeNull();
    expect(screen.getByText("Test-driven development.")).toBeInTheDocument();
  });

  it("claims no Targets count before every read has answered", () => {
    renderPane({ targetCount: null, pending: true });

    expect(fact("Targets")).toBeNull();
  });

  it("names the release each target follows beside its label, in mono", () => {
    renderPane({
      deployments: [
        dep("Claude Code", "v1.0.0", "up-to-date"),
        dep("acme-web", "v1.1.0", "up-to-date"),
      ],
    });

    expect(targetRow("Claude Code")).toHaveTextContent("v1.0.0");
    expect(within(targetRow("acme-web")).getByText("v1.1.0")).toHaveClass(
      "font-mono",
    );
    // The release gives up its width to the name, so the hover holds it whole.
    expectDescription(
      within(targetRow("acme-web")).getByRole("img", { name: "Up to date" }),
      "v1.1.0",
    );
  });

  it("marks an in-sync target with a status word, not colour alone", () => {
    // The mark carries its word as its name: colour is never the only carrier of
    // meaning.
    renderPane({ deployments: [dep("Claude Code", "v1.0.0", "up-to-date")] });

    expect(
      within(targetRow("Claude Code")).getByRole("img", { name: "Up to date" }),
    ).toHaveTextContent("✓");
  });

  // One release is stated once: the Behind mark marks only a skill this release
  // changed (#956).
  it("marks a target Behind where this skill changed, naming only its release", () => {
    renderPane({ deployments: [dep("Claude Code", "v1.0.0", "behind")] });

    expect(targetRow("Claude Code")).toHaveTextContent("v1.0.0");
    expect(
      within(targetRow("Claude Code")).getByRole("img", { name: "Behind" }),
    ).toBeInTheDocument();
  });

  it("leaves a skill the release did not change without a Behind mark", () => {
    renderPane({ deployments: [dep("Claude Code", "v1.0.0", "up-to-date")] });

    expect(screen.queryByRole("img", { name: "Behind" })).toBeNull();
  });

  it("carries each target's own actions behind its ⋮", async () => {
    const onSelect = vi.fn();
    renderPane({
      deployments: [dep("acme-web", "v1.0.0", "behind")],
      targetItems: (deployment) => [
        { label: "Update target", onSelect: () => onSelect(deployment.label) },
      ],
    });

    await userEvent.click(
      within(targetRow("acme-web")).getByRole("button", {
        name: "Actions for /dev/acme-web",
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Update target" }),
    );
    expect(onSelect).toHaveBeenCalledWith("acme-web");
  });

  it("names a repo target's ⋮ by its whole path, never the shortened label", () => {
    renderPane({
      deployments: [
        {
          ...dep("…/me/project", "v1.0.0", "behind"),
          target: { kind: "repo", repoPath: "/Users/me/project" },
        },
      ],
      targetItems: () => [{ label: "Update target", onSelect: () => {} }],
    });

    expect(
      screen.getByRole("button", { name: "Actions for /Users/me/project" }),
    ).toBeInTheDocument();
    for (const named of screen.getAllByRole("button")) {
      expect(named).not.toHaveAccessibleName(/…/);
    }
  });

  it("states the skill is deployed nowhere when it has no targets", () => {
    renderPane({ deployments: [] });

    expect(
      screen.getByText(
        "Not deployed to any target. Deploy it to a repository or to Global.",
      ),
    ).toBeInTheDocument();
  });

  it.each(["pending-proposal", "pending-review", "pending-release"] as const)(
    "states the skill is deployed nowhere, without a deploy step, while its deletion waits under %s",
    (stage) => {
      renderPane({
        deployments: [],
        waiting: {
          type: "skill",
          name: "tdd",
          stage,
          change: "deletion",
          renamedTo: null,
        },
      });

      expect(screen.getByText(sentence(deployedToLine(0)))).toBeInTheDocument();
    },
  );

  // The target list, busy while a read behind it runs.
  const targetList = () =>
    screen.getByText("Deployed to").parentElement?.querySelector("ul") ?? null;

  it("holds off on 'Not deployed' while a read is pending, with no read words", () => {
    // An empty list is then "not known yet", never "deployed nowhere".
    renderPane({ deployments: [], pending: true });

    expect(
      screen.queryByText(/Not deployed to any target\./i),
    ).not.toBeInTheDocument();
    expect(targetList()).toHaveAttribute("aria-busy", "true");
    expect(pane()).not.toHaveTextContent(/Loading/);
  });

  it("keeps the known targets while another read is pending, with no read words", () => {
    renderPane({
      deployments: [dep("Claude Code", "v1.0.0", "up-to-date")],
      pending: true,
    });

    expect(screen.getByText("Claude Code")).toBeInTheDocument();
    expect(targetList()).toHaveAttribute("aria-busy", "true");
    expect(pane()).not.toHaveTextContent(/Loading/);
  });

  it("states a failed read as a failure, never as loading", () => {
    renderPane({
      deployments: [dep("Claude Code", "v1.0.0", "up-to-date")],
      unreadable: true,
    });

    expect(targetList()).not.toHaveAttribute("aria-busy");
    expect(pane()).not.toHaveTextContent(/Loading/);
    expect(
      screen.getByText("Some targets couldn't be read."),
    ).toBeInTheDocument();
  });

  it("claims no 'Not deployed' when every read failed", () => {
    renderPane({ deployments: [], unreadable: true });

    expect(
      screen.queryByText(/Not deployed to any target\./i),
    ).not.toBeInTheDocument();
    expect(pane()).not.toHaveTextContent(/Loading/);
    expect(
      screen.getByText("Some targets couldn't be read."),
    ).toBeInTheDocument();
  });

  it("closes when the close control is activated", async () => {
    const onClose = vi.fn();
    renderPane({ onClose });

    await userEvent.click(screen.getByRole("button", { name: /close/i }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes when Escape is pressed", async () => {
    // The pane is not a modal, but a keyboard user still needs an escape route.
    const onClose = vi.fn();
    renderPane({ onClose });

    await userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("moves focus to its heading when it opens", () => {
    // Focus lands somewhere predictable and a screen reader announces the skill.
    renderPane({});

    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: /tdd/i }),
    );
  });

  it("gives the heading a visible focus ring, so a keyboard user can see where focus landed", () => {
    // Focus must be visible: the standard focus-visible ring.
    renderPane({});

    expect(screen.getByRole("heading", { name: /tdd/i })).toHaveClass(
      "focus-visible:outline-2",
      "focus-visible:outline-offset-2",
      "focus-visible:outline-blue-9",
    );
  });

  it("returns focus to the element that opened it once it closes", () => {
    // Return target is the caller-supplied lookup, not `document.activeElement`
    // (corrupted by the pane's own mount effect) — resolved fresh at close
    // time since the row can remount behind a narrowing search.
    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = renderPane({ getTriggerElement: () => trigger });
    unmount();

    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it("puts the deploy and remove actions at the foot, after the reach they change", async () => {
    // The foot of the pane (#992), so a long Deployed-to list never hides them.
    renderPane({
      deployments: [dep("Claude Code", "v1.0.0", "up-to-date")],
      footItems: [
        DEPLOY,
        {
          label: "Remove from all 2 targets",
          danger: true,
          onSelect: () => {},
        },
      ],
    });

    const reach = screen.getByText("Claude Code");
    const deploy = screen.getByRole("button", { name: "Deploy skill" });
    const more = screen.getByRole("button", { name: "Actions for tdd" });
    const follows = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(reach, deploy)).toBe(true);
    expect(follows(deploy, more)).toBe(true);
    // #1065: one primary, 32px controls; #1485: the danger item behind the ⋯.
    expect(deploy).toHaveClass("bg-gray-12", "h-control");
    expect(more).toHaveClass("h-8");
    const menu = await openFootMenu(pane(), "tdd");
    expect(
      menu.getByRole("menuitem", { name: "Remove from all 2 targets" }),
    ).toHaveClass("text-red-11");
  });

  // #1066: the foot reads no coloured or mono status line, and no picker.
  it("holds only its controls at the foot", () => {
    renderPane({ deployments: [dep("Claude Code", "v1.0.0", "up-to-date")] });

    const foot = screen.getByRole("button", { name: "Deploy skill" })
      .parentElement as HTMLElement;
    expect(foot.textContent).toBe("Deploy skill");
    expect(within(pane()).queryByRole("combobox")).toBeNull();
    expect(within(pane()).queryByText(/In sync/)).toBeNull();
  });
});
