import type { ReleasePlan } from "@maestro/core";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectDescription, expectTooltipCause, sentence } from "../test-utils";
import type { NoticeContent } from "../ui/notice";
import { plainText } from "../ui/phrase";
import {
  FINDING_TEXT,
  inFlightNotice,
  skillChecksNotice,
  unmergedChangeProblem,
} from "./dialog-copy";
import type { InFlightItem } from "./harness-view-model";
import { ReleaseDialog } from "./release-dialog";

const chosenStep = () => screen.getByRole("radio", { checked: true });

const releaseSentence = (version: string) =>
  `This publishes the next release as ${version} on GitHub. Your targets keep their skills until you update them.`;

const row = (name: string) => {
  const item = screen.getByText(name).closest("tr");
  if (item === null) throw new Error(`${name} has no row`);
  return item;
};

const under = (name: string) =>
  screen.getByRole("row", { name }).nextElementSibling;

const olderVersionWords = (type: InFlightItem["type"]) => {
  const { label, message } = unmergedChangeProblem(type);
  return `⚠${label}${plainText(message)}`;
};

const PLAN: ReleasePlan = {
  delta: [
    {
      type: "skill",
      kind: "added",
      change: "addition",
      name: "research",
      author: "Grace",
    },
    {
      type: "skill",
      kind: "changed",
      change: "edit",
      name: "tdd",
      author: "Ada",
    },
  ],
  previousTag: "v1.2.3",
  previousTagCommit: "fedcba9876543210fedcba9876543210fedcba98",
  proposedStep: "minor",
  reason: "A skill was added.",
  versions: { major: "v2.0.0", minor: "v1.3.0", patch: "v1.2.4" },
  revision: "0123456789abcdef0123456789abcdef01234567",
  defaultBranch: "main",
  findings: [],
  blocked: null,
};

const renderReady = (
  plan: Partial<ReleasePlan> = {},
  overrides: {
    onClose?: () => void;
    onPublish?: (step: ReleasePlan["proposedStep"]) => void;
    publishing?: boolean;
    publishError?: NoticeContent | null;
    inFlight?: readonly InFlightItem[];
  } = {},
) =>
  render(
    <ReleaseDialog
      origin="github.com/acme/harness"
      inFlight={overrides.inFlight ?? []}
      load={{ kind: "ready", plan: { ...PLAN, ...plan } }}
      onClose={overrides.onClose ?? vi.fn()}
      onPublish={overrides.onPublish ?? vi.fn()}
      publishing={overrides.publishing ?? false}
      publishError={overrides.publishError ?? null}
    />,
  );

describe("ReleaseDialog", () => {
  it("titles the panel with the confirm button's verb and the repo name", () => {
    renderReady();

    const title = "Publish release for harness";
    expect(
      screen.getByRole("heading", { name: title, level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: title })).toBeInTheDocument();
  });

  it("names the version it would release and why Maestro suggested it", () => {
    renderReady();

    expect(chosenStep()).toHaveAccessibleName("Minor");
    expect(chosenStep()).toHaveAccessibleDescription("v1.3.0");
    expect(
      screen.getByText(sentence(/Suggested: v1\.3\.0\. A skill was added\./)),
    ).toBeInTheDocument();
  });

  it("sets the suggested version apart", () => {
    renderReady();

    const line = screen.getByText(sentence(/^Suggested: v1\.3\.0\./));
    expect(
      within(line).getByText("v1.3.0", { selector: ".font-mono" }),
    ).toBeInTheDocument();
  });

  it("offers each version step as a choice with the version it produces", () => {
    renderReady();

    const step = screen.getByRole("group", { name: "Version step" });
    expect(
      within(step)
        .getAllByRole("radio")
        .map((radio) => radio.getAttribute("value")),
    ).toEqual(["patch", "minor", "major"]);
    expect(
      within(step).getByRole("radio", { name: "Patch" }),
    ).toHaveAccessibleDescription("v1.2.4");
    expect(
      within(step).getByRole("radio", { name: "Major" }),
    ).toHaveAccessibleDescription("v2.0.0");
  });

  it("names the full origin as the card's first fact", () => {
    renderReady();

    const facts = screen.getAllByRole("term").map((term) => term.textContent);
    expect(facts.slice(0, 3)).toEqual(["Origin", "Previous tag", "Revision"]);
    expect(screen.getByText("Origin").nextElementSibling).toHaveTextContent(
      "github.com/acme/harness",
    );
  });

  it("names the previous tag and exact revision, and no branch fact", () => {
    renderReady();

    expect(screen.getByText("v1.2.3")).toBeInTheDocument();
    expect(screen.queryByText("Default branch")).not.toBeInTheDocument();
    expect(screen.queryByText("main")).toBeNull();
    // The whole commit, not an abbreviation: a short hash is not the exact
    // revision the tag would point at, and need not be unique (#519).
    expect(
      screen.getByText("0123456789abcdef0123456789abcdef01234567"),
    ).toBeInTheDocument();
  });

  it("states a first release in the release words of every screen", () => {
    renderReady({ previousTag: null, previousTagCommit: null });

    expect(
      screen.getByText("Previous tag").nextElementSibling,
    ).toHaveTextContent("Not released yet");
  });

  it("starts with the version step, so it stays in view above the table", () => {
    renderReady({
      findings: [{ skill: "broken", problem: "missing-manifest" }],
    });

    const step = screen.getByRole("radio", { name: "Major" });
    const delta = screen.getByRole("heading", {
      level: 3,
      name: /pending release/i,
    });
    const advisory = screen.getByText("Skill checks found issues");

    expect(
      step.compareDocumentPosition(delta) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // A notice in a dialog sits above the footer.
    expect(
      row("tdd").compareDocumentPosition(advisory) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps Maestro's proposal readable after the author overrides it", async () => {
    renderReady();

    await userEvent.click(screen.getByRole("radio", { name: "Major" }));

    expect(chosenStep()).toHaveAccessibleName("Major");
    // The proposal is a fact about the delta, not about the author's pick.
    expect(
      screen.getByText(sentence(/Suggested: v1\.3\.0\. A skill was added\./)),
    ).toBeInTheDocument();
  });

  it("shows the whole merged delta as a table of each change and its author", () => {
    renderReady({
      delta: [
        {
          type: "skill",
          kind: "added",
          change: "addition",
          name: "research",
          author: "Grace",
        },
        {
          type: "prompt",
          kind: "changed",
          change: "edit",
          name: "review",
          author: "Ada",
        },
      ],
    });

    const table = screen.getByRole("table", { name: "Pending release" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["Name", "Change", "Author"]);
    expect(row("research")).toHaveTextContent(/^researchAdditionGrace$/);
    expect(row("review")).toHaveTextContent(/^reviewEditAda$/);
    expect(
      screen.getByRole("heading", { level: 3, name: "Pending release · 2" }),
    ).toBeInTheDocument();
  });

  it("lists a categories-only change as Categories, Edit, and suggests a patch", () => {
    renderReady({
      delta: [
        {
          type: "categories",
          kind: "changed",
          change: "edit",
          name: "categories",
          author: "Ada",
        },
      ],
      proposedStep: "patch",
      reason: "No skill was added, deleted or renamed.",
    });

    expect(row("Categories")).toHaveTextContent(/^CategoriesEditAda$/);
    expect(chosenStep()).toHaveAccessibleName("Patch");
  });

  // Moved from the retired PendingRelease (#1045).
  it("shows a rename as one movement, naming the name it had", () => {
    renderReady({
      delta: [
        {
          type: "skill",
          kind: "renamed",
          change: "rename",
          name: "test-first",
          previousName: "tdd",
          author: "Ada",
        },
      ],
    });

    expect(row("tdd → test-first")).toBeInTheDocument();
  });

  it("orders the delta by its change words: added, changed, renamed, deleted", () => {
    renderReady({
      delta: [
        {
          type: "skill",
          kind: "removed",
          change: "deletion",
          name: "grilling",
          author: "Linus",
        },
        {
          type: "skill",
          kind: "changed",
          change: "edit",
          name: "tdd",
          author: "Ada",
        },
        {
          type: "prompt",
          kind: "renamed",
          change: "rename",
          name: "triage",
          previousName: "sort",
          author: "Ada",
        },
        {
          type: "skill",
          kind: "added",
          change: "addition",
          name: "research",
          author: "Grace",
        },
      ],
    });

    const [, ...rows] = within(
      screen.getByRole("table", { name: "Pending release" }),
    ).getAllByRole("row");
    expect(rows.map((item) => item.textContent)).toEqual([
      "researchAdditionGrace",
      "tddEditAda",
      "sort → triageRenameAda",
      "grillingDeletionLinus",
    ]);
  });

  it("says plainly that an author is unknown rather than leaving a gap", () => {
    renderReady({
      delta: [
        {
          type: "skill",
          kind: "added",
          change: "addition",
          name: "research",
          author: null,
        },
      ],
    });

    expect(row("research")).toHaveTextContent("Unknown");
  });

  it("states an empty plan, and offers no version to release", () => {
    renderReady({ delta: [], blocked: "empty-delta" });

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "No change has merged since the latest release. A proposed change can be released once its pull request is merged on GitHub.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.queryByText(sentence(/^Suggested:/))).not.toBeInTheDocument();
    expect(screen.getByText("Origin")).toBeInTheDocument();
    expect(screen.getByText("Previous tag")).toBeInTheDocument();
  });

  it("lets the author pick a different step, and states that version", async () => {
    renderReady();

    await userEvent.click(screen.getByRole("radio", { name: "Major" }));

    expect(chosenStep()).toHaveAccessibleName("Major");
    expectDescription(screen.getByRole("dialog"), releaseSentence("v2.0.0"));
  });

  it("states the structural checks as a warning, one line per broken skill", () => {
    renderReady({
      findings: [
        { skill: "broken", problem: "missing-manifest" },
        { skill: "blank", problem: "empty-description" },
      ],
    });

    const advisory = screen.getByRole("status");
    expect(advisory).toHaveTextContent("⚠");
    expect(advisory).toHaveTextContent("Skill checks found issues");
    expect(advisory).toHaveTextContent("You can still publish the release.");
    expect(
      within(advisory)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["broken has no SKILL.md.", "blank has an empty description."]);
  });

  it.each<[NonNullable<ReleasePlan["blocked"]>, Partial<ReleasePlan>]>([
    ["root-skill-file", {}],
    ["empty-delta", { delta: [] }],
  ])(
    "lists the findings without offering to publish while %s blocks it",
    (blocked, plan) => {
      renderReady({
        ...plan,
        blocked,
        findings: [
          { skill: "broken", problem: "missing-manifest" },
          { skill: "blank", problem: "empty-description" },
        ],
      });

      const advisory = screen
        .getAllByRole("status")
        .find((region) => within(region).queryAllByRole("listitem").length > 0);
      expect(
        within(advisory ?? document.body)
          .getAllByRole("listitem")
          .map((item) => item.textContent),
      ).toEqual([
        `broken ${FINDING_TEXT["missing-manifest"]}`,
        `blank ${FINDING_TEXT["empty-description"]}`,
      ]);
      expect(screen.queryByText(/You can still/)).not.toBeInTheDocument();
    },
  );

  it("states a finding under its skill where the table shows it, and the rest in the bar", () => {
    renderReady({
      findings: [
        { skill: "tdd", problem: "empty-description" },
        { skill: "broken", problem: "missing-manifest" },
      ],
    });

    const under = screen.getByRole("row", {
      name: "tdd Edit Ada",
    }).nextElementSibling;
    expect(under?.textContent).toBe(
      `⚠Skill checks found issuesThis skill ${FINDING_TEXT["empty-description"]}`,
    );
    const advisory = screen.getByRole("status");
    expect(advisory).toHaveTextContent(
      plainText(skillChecksNotice("publish", []).message),
    );
    expect(
      within(advisory)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([`broken ${FINDING_TEXT["missing-manifest"]}`]);
  });

  it("states a finding only on its row when the table shows every such skill", () => {
    renderReady({
      findings: [{ skill: "tdd", problem: "empty-description" }],
    });

    expect(screen.getAllByText("Skill checks found issues")).toHaveLength(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps a skill's finding off a prompt with the same name", () => {
    renderReady({
      delta: [
        {
          type: "prompt",
          kind: "changed",
          change: "edit",
          name: "tdd",
          author: "Ada",
        },
      ],
      findings: [{ skill: "tdd", problem: "empty-description" }],
    });

    expect(
      screen.getByRole("row", { name: "tdd Edit Ada" }).nextElementSibling,
    ).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(
      `tdd ${FINDING_TEXT["empty-description"]}`,
    );
  });

  it("states a finding on the skill of two items that share a name", () => {
    renderReady({
      delta: [
        {
          type: "prompt",
          kind: "changed",
          change: "edit",
          name: "tdd",
          author: "Linus",
        },
        {
          type: "skill",
          kind: "changed",
          change: "edit",
          name: "tdd",
          author: "Ada",
        },
      ],
      findings: [{ skill: "tdd", problem: "empty-description" }],
    });

    expect(
      screen.getByRole("row", { name: "tdd Edit Linus" }).nextElementSibling,
    ).toBe(screen.getByRole("row", { name: "tdd Edit Ada" }));
    expect(screen.getAllByText("Skill checks found issues")).toHaveLength(1);
  });

  it("warns on the row of each shown item that another change isn't merged", () => {
    renderReady(
      {
        delta: [
          {
            type: "skill",
            kind: "changed",
            change: "edit",
            name: "tdd",
            author: "Ada",
          },
          {
            type: "prompt",
            kind: "changed",
            change: "edit",
            name: "standup",
            author: "Linus",
          },
          {
            type: "categories",
            kind: "changed",
            change: "edit",
            name: "categories",
            author: "Grace",
          },
        ],
      },
      {
        inFlight: [
          { type: "skill", name: "tdd" },
          { type: "prompt", name: "standup" },
          { type: "categories", name: "Categories" },
        ],
      },
    );

    expect(under("tdd Edit Ada")?.textContent).toBe(olderVersionWords("skill"));
    expect(under("standup Edit Linus")?.textContent).toBe(
      olderVersionWords("prompt"),
    );
    expect(under("Categories Edit Grace")?.textContent).toBe(
      olderVersionWords("categories"),
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps an item with another change in the bar when the table doesn't show it", () => {
    renderReady(
      {},
      {
        inFlight: [
          { type: "skill", name: "tdd" },
          { type: "prompt", name: "research" },
        ],
      },
    );

    expect(under("research Addition Grace")).toBe(
      screen.getByRole("row", { name: "tdd Edit Ada" }),
    );
    expect(under("tdd Edit Ada")?.textContent).toBe(olderVersionWords("skill"));
    expect(screen.getByRole("status")).toHaveTextContent(
      plainText(inFlightNotice(["research"])?.message ?? ""),
    );
  });

  it("states a skill's finding before its other change on one row", () => {
    renderReady(
      { findings: [{ skill: "tdd", problem: "empty-description" }] },
      { inFlight: [{ type: "skill", name: "tdd" }] },
    );

    expect(under("tdd Edit Ada")?.textContent).toBe(
      `⚠Skill checks found issuesThis skill ${FINDING_TEXT["empty-description"]}${olderVersionWords("skill")}`,
    );
  });

  it("shows no structural checks when every skill is sound", () => {
    renderReady();

    expect(
      screen.queryByText("Skill checks found issues"),
    ).not.toBeInTheDocument();
  });

  it("opens with focus on Cancel", async () => {
    renderReady();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );
  });

  it("publishes the proposed step when the author does not override it", async () => {
    const onPublish = vi.fn();
    renderReady({}, { onPublish });

    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    expect(onPublish).toHaveBeenCalledWith("minor", PLAN);
  });

  it("publishes the step the author chose, not the proposal", async () => {
    const onPublish = vi.fn();
    renderReady({}, { onPublish });

    await userEvent.click(screen.getByRole("radio", { name: "Major" }));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    expect(onPublish).toHaveBeenCalledWith("major", PLAN);
  });

  it("drops the author's step choice when the plan underneath it is replaced", async () => {
    // A step picked against one previous tag names a different release under
    // the next. The recomputed plan's own proposal takes over (#521).
    const onPublish = vi.fn();
    const { rerender } = renderReady({}, { onPublish });
    await userEvent.click(screen.getByRole("radio", { name: "Major" }));
    expect(chosenStep()).toHaveAccessibleName("Major");

    const recomputed: ReleasePlan = {
      ...PLAN,
      previousTag: "v1.3.0",
      previousTagCommit: "1111111111111111111111111111111111111111",
      proposedStep: "patch",
      versions: { major: "v2.0.0", minor: "v1.4.0", patch: "v1.3.1" },
      revision: "89abcdef0123456789abcdef0123456789abcdef",
    };
    rerender(
      <ReleaseDialog
        origin="github.com/acme/harness"
        inFlight={[]}
        load={{ kind: "ready", plan: recomputed }}
        onClose={vi.fn()}
        onPublish={onPublish}
        publishing={false}
        publishError={null}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );
    expect(onPublish).toHaveBeenCalledWith("patch", recomputed);
  });

  it("holds publish back when nothing has changed since the latest release", async () => {
    const onPublish = vi.fn();
    renderReady({ delta: [], blocked: "empty-delta" }, { onPublish });

    const publish = screen.getByRole("button", { name: "Publish release" });
    expectTooltipCause(publish, "Nothing to release");
    await userEvent.click(publish);
    expect(onPublish).not.toHaveBeenCalled();
  });

  it("holds publish back while the default branch holds a SKILL.md at its root", async () => {
    const onPublish = vi.fn();
    renderReady(
      { blocked: "root-skill-file", defaultBranch: "trunk" },
      { onPublish },
    );

    const notice = screen.getByText("SKILL.md at the Harness root");
    expect(notice.closest('[role="status"]')).not.toHaveAttribute(
      "data-motion",
    );
    expect(
      screen.getByText(
        sentence(/^Remove SKILL\.md from the root of trunk on GitHub\. /),
      ),
    ).toBeInTheDocument();
    const publish = screen.getByRole("button", { name: "Publish release" });
    expect(publish).toHaveAttribute("aria-disabled", "true");
    expect(publish).toHaveAccessibleDescription(
      expect.stringContaining("SKILL.md at the Harness root"),
    );
    await userEvent.click(publish);
    expect(onPublish).not.toHaveBeenCalled();
  });

  it("decides whether it can publish from the plan's block alone, never the delta", async () => {
    const onPublish = vi.fn();
    renderReady({ delta: [], blocked: null }, { onPublish });

    await userEvent.click(
      screen.getByRole("button", { name: "Publish release" }),
    );

    expect(onPublish).toHaveBeenCalled();
  });

  it("says Publishing… and cannot be closed while a release is in flight", async () => {
    const onClose = vi.fn();
    renderReady({}, { publishing: true, onClose });

    expect(screen.getByRole("button", { name: "Publishing…" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("states a failed publish above the footer, and the leave control becomes Close", () => {
    renderReady(
      {},
      {
        publishError: {
          level: "error",
          label: "the tag wasn't pushed",
          message: "The Harness is as it was.",
        },
      },
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/the tag wasn't pushed/i);
    const step = screen.getByRole("radio", { name: "Major" });
    const leave = screen.getAllByRole("button", { name: "Close" }).at(-1);
    expect(
      step.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      alert.compareDocumentPosition(leave as HTMLElement) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("describes itself by the tag it pushes, under the title", () => {
    renderReady();

    const dialog = screen.getByRole("dialog");
    expectDescription(dialog, releaseSentence("v1.3.0"));
    expect(
      within(dialog)
        .getByText(sentence(releaseSentence("v1.3.0")))
        .compareDocumentPosition(
          screen.getByRole("group", { name: "Version step" }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("describes itself by the version of the step the author chose", async () => {
    renderReady();

    await userEvent.click(screen.getByRole("radio", { name: "Major" }));

    expectDescription(screen.getByRole("dialog"), releaseSentence("v2.0.0"));
  });

  it("describes an empty plan by its lead sentence", () => {
    renderReady({ delta: [], blocked: "empty-delta" });

    expectDescription(
      screen.getByRole("dialog"),
      "No change has merged since the latest release. A proposed change can be released once its pull request is merged on GitHub.",
    );
  });

  it("states an empty first release by what the next release lacks", () => {
    renderReady({
      delta: [],
      blocked: "empty-delta",
      previousTag: null,
      previousTagCommit: null,
    });

    expectDescription(
      screen.getByRole("dialog"),
      "The next release doesn't contain skills or prompts yet. A skill or prompt can be released once its pull request is merged on GitHub.",
    );
  });

  it("has no description while the plan loads", () => {
    render(
      <ReleaseDialog
        origin="github.com/acme/harness"
        inFlight={[]}
        load={{ kind: "loading" }}
        onClose={vi.fn()}
        onPublish={vi.fn()}
        publishing={false}
        publishError={null}
      />,
    );

    expect(screen.getByRole("dialog")).not.toHaveAttribute("aria-describedby");
  });

  it("says it is working while the plan is still loading", () => {
    render(
      <ReleaseDialog
        origin="github.com/acme/harness"
        inFlight={[]}
        load={{ kind: "loading" }}
        onClose={vi.fn()}
        onPublish={vi.fn()}
        publishing={false}
        publishError={null}
      />,
    );

    const publish = screen.getByRole("button", { name: "Publish release" });
    expect(publish).toHaveAccessibleDescription("Loading the release plan…");
    expect(publish).toHaveAttribute("aria-disabled", "true");
  });

  it("states a plan that could not be computed as a readable error", () => {
    render(
      <ReleaseDialog
        origin="github.com/acme/harness"
        inFlight={[]}
        load={{
          kind: "error",
          notice: {
            level: "error",
            label: "no answer from GitHub",
            message: "Select Re-read Harness, then open the release again.",
          },
        }}
        onClose={vi.fn()}
        onPublish={vi.fn()}
        publishing={false}
        publishError={null}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /select re-read harness/i,
    );
    const publish = screen.getByRole("button", { name: "Publish release" });
    // The failure notice's heading is the cause.
    expectTooltipCause(publish, "no answer from GitHub");
  });
});
