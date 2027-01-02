import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps, ReactElement } from "react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { htmlElement } from "../test-utils";
import { Dialog } from "./dialog";
import type { Problem } from "./notice";
import { Report, type ReportGroup } from "./report";

const LOCAL_EDITS = {
  tone: "attention" as const,
  label: "Local edits",
  message: "Deploy this skill again.",
};

const NO_RESPONSE = {
  tone: "failed" as const,
  label: "Deploy not confirmed",
  message: "The Maestro server didn't respond. Deploy to this target again.",
};

const GROUPS: ReportGroup[] = [
  {
    tone: "good",
    label: "Deployed",
    landed: true,
    rows: [{ name: "grilling" }],
  },
  {
    tone: "neutral",
    label: "Already up to date",
    landed: false,
    rows: [{ name: "wayfinder" }],
  },
  {
    tone: "attention",
    label: "Attention",
    landed: false,
    rows: [{ name: "tdd", problem: LOCAL_EDITS }],
  },
  {
    tone: "failed",
    label: "Failed",
    landed: false,
    rows: [{ name: "research", problem: NO_RESPONSE }],
  },
];

const SUMMARY =
  "Proposed 1 of 1 change. Review and merge each pull request on GitHub, then select Create a release.";

const renderInDialog = () =>
  render(
    <Dialog
      title="Propose 1 change"
      version={null}
      announce={true}
      phase="outcome"
      action={null}
      failure={null}
      description={SUMMARY}
      fieldsChanged={false}
      onClose={vi.fn()}
      band={
        <Report bar={null} lead={null} groups={GROUPS} stoppedHalfway={false} />
      }
      below={null}
    >
      {null}
    </Dialog>,
  );

describe("Report", () => {
  it("orders the groups worst first, whatever order it was given", () => {
    render(
      <Report bar={null} lead={null} groups={GROUPS} stoppedHalfway={false} />,
    );

    expect(
      screen
        .getAllByRole("heading", { level: 3 })
        .map((each) => each.textContent),
    ).toEqual([
      "Failed · 1",
      "Attention · 1",
      "Already up to date · 1",
      "Deployed · 1",
    ]);
  });

  it("draws no group that has nothing in it", () => {
    render(
      <Report
        bar={null}
        stoppedHalfway={false}
        lead={null}
        groups={[
          {
            tone: "good",
            label: "Deployed",
            landed: true,
            rows: [{ name: "grilling" }],
          },
          { tone: "failed", label: "Failed", landed: false, rows: [] },
        ]}
      />,
    );

    expect(screen.queryByText(/Failed/)).toBeNull();
  });

  it("names every skill in a group, with its reason", () => {
    render(
      <Report bar={null} lead={null} groups={GROUPS} stoppedHalfway={false} />,
    );

    expect(screen.getByText("research")).toBeVisible();
    expect(
      screen.getByText(
        "The Maestro server didn't respond. Deploy to this target again.",
      ),
    ).toBeVisible();
  });

  it("states each row's Change word beside its name", () => {
    render(
      <Report
        bar={null}
        stoppedHalfway={false}
        lead={null}
        groups={[
          {
            tone: "good",
            label: "Proposed",
            landed: true,
            rows: [
              { name: "code-review", change: "Addition" },
              { name: "legacy-review", change: "Deletion" },
            ],
          },
        ]}
      />,
    );

    expect(
      screen.getAllByRole("listitem").map((row) => row.textContent),
    ).toEqual(["code-reviewAddition", "legacy-reviewDeletion"]);
  });

  it("links a row's pull request by its number, reachable by keyboard", () => {
    render(
      <Report
        bar={null}
        stoppedHalfway={false}
        lead={null}
        groups={[
          {
            tone: "good",
            label: "Proposed",
            landed: true,
            rows: [
              {
                name: "code-review",
                change: "Addition",
                pullRequest: {
                  number: 214,
                  url: "https://github.com/acme/harness/pull/214",
                },
              },
            ],
          },
        ]}
      />,
    );

    const link = screen.getByRole("link", {
      name: "Pull request #214, opens in a new tab",
    });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/acme/harness/pull/214",
    );
    expect(link).toHaveTextContent("#214");
    expect(link).not.toHaveAttribute("tabindex");
  });

  it("closes a group with its next step, after its rows", () => {
    render(
      <Report
        bar={null}
        stoppedHalfway={false}
        lead={null}
        groups={[
          {
            tone: "good",
            label: "Imported",
            landed: true,
            note: "Select Propose change on the Harness screen.",
            rows: [{ name: "tdd" }],
          },
        ]}
      />,
    );

    const note = screen.getByText(
      "Select Propose change on the Harness screen.",
    );
    expect(
      screen.getByRole("list").compareDocumentPosition(note) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("offers a row's own way out where the caller gave one", async () => {
    const onClick = vi.fn();
    render(
      <Report
        bar={null}
        stoppedHalfway={false}
        lead={null}
        groups={[
          {
            tone: "attention",
            label: "Attention",
            landed: false,
            rows: [
              {
                name: "tdd",
                problem: LOCAL_EDITS,
                action: { label: "Deploy tdd again", onClick },
              },
            ],
          },
        ]}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Deploy tdd again" }),
    );

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("states a landed row's version beside its name", () => {
    render(
      <Report
        bar={null}
        stoppedHalfway={false}
        lead={null}
        groups={[
          {
            tone: "good",
            label: "Deployed",
            landed: true,
            rows: [{ name: "grilling", version: "v1.4.0" }],
          },
        ]}
      />,
    );

    expect(screen.getByRole("listitem")).toHaveTextContent(
      /^grillingv1\.4\.0$/,
    );
  });

  it("states the summary and the run's next step in the dialog's description, above the groups", () => {
    renderInDialog();

    const description = screen.getByText(SUMMARY);
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(SUMMARY);
    const [first] = screen.getAllByRole("heading", { level: 3 });
    expect(
      description.compareDocumentPosition(htmlElement(first)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("has the dialog announce its description once, without moving focus", () => {
    renderInDialog();

    const live = screen
      .getAllByRole("status")
      .filter((region) => region.textContent?.includes(SUMMARY));
    expect(live).toHaveLength(1);
    expect(screen.getByRole("dialog")).toContainElement(htmlElement(live[0]));
  });

  it("announces nothing of its own", () => {
    render(
      <Report bar={null} lead={null} groups={GROUPS} stoppedHalfway={false} />,
    );

    expect(screen.queryByRole("status")).toBeNull();
  });
});

const TAKEN = {
  tone: "failed" as const,
  label: "Skill folder in the way",
  wholeRun: "No item landed.",
  message: "Rename the folder, then deploy again.",
  detail: "A folder with the same name blocks the whole deploy.",
};

const REFUSED = {
  tone: "failed" as const,
  label: "No GitHub access",
  wholeRun: "No item landed.",
  message: "Ask for access, then deploy again.",
};

const HELD = {
  tone: "attention" as const,
  label: "Local edits",
  message: "Deploy this skill again to replace the local edits.",
};

type ProblemRows = Extract<ReportGroup, { landed: false }>["rows"];

const failed = (rows: ProblemRows): ReportGroup => ({
  tone: "failed",
  label: "Failed",
  landed: false,
  rows,
});

const attention = (rows: ProblemRows): ReportGroup => ({
  tone: "attention",
  label: "Attention",
  landed: false,
  rows,
});

const report = (
  groups: readonly ReportGroup[],
  props: Partial<ComponentProps<typeof Report>> = {},
) =>
  render(
    <Report
      bar={null}
      lead={null}
      groups={groups}
      stoppedHalfway={false}
      {...props}
    />,
  );

const rows = () =>
  screen.getAllByRole("listitem").map((row) => row.textContent);

const headings = () =>
  screen
    .getAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);

describe("a Report's form", () => {
  it("states one cause that stopped every item in a bar, with names only below", () => {
    report([
      failed([
        { name: "tdd", problem: TAKEN },
        { name: "review", problem: TAKEN },
      ]),
    ]);

    const bar = screen.getByRole("alert");
    expect(bar).toHaveTextContent(
      /^✕Skill folder in the wayNo item landed\. Rename the folder, then deploy again\.A folder with the same name blocks the whole deploy\.$/,
    );
    expect(
      bar.compareDocumentPosition(screen.getByRole("list")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(headings()).toEqual(["Failed · 2"]);
    expect(rows()).toEqual(["tdd", "review"]);
  });

  it("leaves items already up to date out of what was tried", () => {
    report([
      failed([{ name: "tdd", problem: TAKEN }]),
      {
        tone: "neutral",
        label: "Already up to date",
        landed: false,
        rows: [{ name: "wayfinder" }],
      },
    ]);

    expect(screen.getByRole("alert")).toHaveTextContent("No item landed.");
    expect(rows()).toEqual(["tdd", "wayfinder"]);
  });

  it("draws the bar above the lead", () => {
    report([failed([{ name: "tdd", problem: TAKEN }])], {
      lead: <p>Folders</p>,
    });

    expect(
      screen
        .getByRole("alert")
        .compareDocumentPosition(screen.getByText("Folders")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("warns in the bar where one cause held every item back", () => {
    report([attention([{ name: "tdd", problem: HELD }])]);

    expect(screen.getByRole("alert")).toHaveTextContent(/^⚠Local edits/);
  });

  it.each([
    ["good", "Deployed"],
    ["neutral", "Updated"],
  ] as const)(
    "keeps rows once one item landed, in the %s colour",
    (tone, label) => {
      report([
        failed([
          { name: "tdd", problem: TAKEN },
          { name: "review", problem: TAKEN },
        ]),
        { tone, label, landed: true, rows: [{ name: "grilling" }] },
      ]);

      expect(screen.queryByRole("alert")).toBeNull();
      expect(rows()).toEqual([
        "tdd, review" +
          "✕Skill folder in the way" +
          "Rename the folder, then deploy again." +
          "A folder with the same name blocks the whole deploy.",
        "grilling",
      ]);
      expect(headings()).toEqual(["Failed · 2", `${label} · 1`]);
    },
  );

  it("keeps rows where two causes stopped the run", () => {
    report([
      failed([
        { name: "tdd", problem: TAKEN },
        { name: "research", problem: REFUSED },
        { name: "review", problem: TAKEN },
      ]),
    ]);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(rows()).toEqual([
      expect.stringMatching(/^tdd, review✕Skill folder in the way/),
      expect.stringMatching(/^research✕No GitHub access/),
    ]);
    expect(headings()).toEqual(["Failed · 3"]);
    expect(screen.queryByText(/No item landed/)).toBeNull();
  });

  it("keeps rows where the same heading and step have another cause", () => {
    report([
      failed([
        { name: "tdd", problem: TAKEN },
        { name: "review", problem: { ...TAKEN, detail: "Another cause." } },
      ]),
    ]);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(rows()).toHaveLength(2);
  });

  it("keeps a row where another item stopped halfway", () => {
    report([failed([{ name: "tdd", problem: TAKEN }])], {
      stoppedHalfway: true,
    });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(rows()).toEqual([
      expect.stringMatching(/^tdd✕Skill folder in the way/),
    ]);
  });

  it("keeps a row for an item without a problem of its own beside a refused one", () => {
    report([
      failed([{ name: "tdd", problem: TAKEN }]),
      attention([{ name: "review", problem: "in-bar" }]),
    ]);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(rows()).toEqual([
      expect.stringMatching(/^tdd✕Skill folder in the way/),
      "review",
    ]);
  });

  it("keeps one cause on rows that each have their own action", async () => {
    const onClick = vi.fn();
    report([
      attention([
        {
          name: "tdd",
          problem: HELD,
          action: { label: "Deploy tdd again", onClick },
        },
        {
          name: "review",
          problem: HELD,
          action: { label: "Deploy review again", onClick: vi.fn() },
        },
      ]),
    ]);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(rows()).toEqual([
      expect.stringMatching(/^tddDeploy tdd again⚠Local edits/),
      expect.stringMatching(/^reviewDeploy review again⚠Local edits/),
    ]);
    await userEvent.click(
      screen.getByRole("button", { name: "Deploy tdd again" }),
    );
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("keeps a row with its own link apart from the rows it shares a cause with", () => {
    report([
      failed([
        { name: "tdd", problem: TAKEN },
        {
          name: "lint",
          problem: TAKEN,
          compare: {
            label: "Create pull request on GitHub",
            url: "https://github.com/acme/harness/compare/lint",
          },
        },
        { name: "review", problem: TAKEN },
      ]),
    ]);

    expect(screen.queryByRole("alert")).toBeNull();
    expect(rows()).toEqual([
      expect.stringMatching(/^tdd, review✕/),
      expect.stringMatching(/^lintCreate pull request on GitHub/),
    ]);
    expect(headings()).toEqual(["Failed · 3"]);
  });

  it("states the bar it was handed, and no other one", () => {
    report(
      [
        attention([
          { name: "tdd", problem: "in-bar" },
          { name: "review", problem: "in-bar" },
        ]),
      ],
      {
        bar: { level: "warning", label: "Local edits", message: "Two edits." },
      },
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /^⚠Local editsTwo edits\.$/,
    );
    expect(rows()).toEqual(["tdd", "review"]);
  });

  it("keeps the row of an item the handed bar doesn't cover", () => {
    report(
      [
        attention([{ name: "tdd", problem: "in-bar" }]),
        failed([{ name: "lint", problem: TAKEN }]),
      ],
      { bar: { level: "warning", label: "Local edits", message: "One edit." } },
    );

    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(rows()).toEqual([
      expect.stringMatching(/^lint✕Skill folder in the way/),
      "tdd",
    ]);
    expect(screen.queryByText(/No item landed/)).toBeNull();
  });

  it("never replaces the handed bar with the one cause the rows share", () => {
    report([failed([{ name: "lint", problem: TAKEN }])], {
      bar: { level: "warning", label: "Local edits", message: "One edit." },
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      /^⚠Local editsOne edit\.$/,
    );
    expect(rows()).toEqual([
      expect.stringMatching(/^lint✕Skill folder in the way/),
    ]);
  });

  it("announces nothing from a row", () => {
    report([
      failed([
        { name: "tdd", problem: TAKEN },
        { name: "research", problem: REFUSED },
      ]),
    ]);

    expect(screen.getByText(TAKEN.message)).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});

const SR_ONLY = "sr-only";

const wordsInSight = (element: Element): string => {
  const sight = htmlElement(element.cloneNode(true) as Element);
  for (const part of [sight, ...sight.querySelectorAll("*")]) {
    for (const token of part.classList) {
      const inner = token.match(/^\[&(.+)\]:sr-only$/)?.[1];
      if (inner === undefined) continue;
      for (const hidden of part.querySelectorAll(
        `:scope${inner.replaceAll("_", " ")}`,
      )) {
        hidden.classList.add(SR_ONLY);
      }
    }
  }
  for (const hidden of sight.querySelectorAll(`.${SR_ONLY}`)) hidden.remove();
  return sight.textContent ?? "";
};

describe("a cause that heads its group", () => {
  const held = (names: readonly string[], problem: typeof HELD) =>
    names.map((name, index) => ({
      name,
      problem: { ...problem, detail: `Copy ${index + 1}.` },
    }));

  it("shows once, on the group, and is still heard with each row", () => {
    report([
      { ...attention(held(["tdd", "review"], HELD)), label: HELD.label },
    ]);

    expect(headings()).toEqual([`${HELD.label} · 2`]);
    expect(screen.getAllByRole("listitem").map(wordsInSight)).toEqual([
      `tdd⚠${HELD.message}Copy 1.`,
      `review⚠${HELD.message}Copy 2.`,
    ]);
    expect(rows()).toEqual([
      `tdd⚠${HELD.label}${HELD.message}Copy 1.`,
      `review⚠${HELD.label}${HELD.message}Copy 2.`,
    ]);
  });

  it("stays on each row of a group with several causes", () => {
    const other = { ...HELD, label: "Not checked" };
    report([
      {
        ...attention([...held(["tdd"], HELD), ...held(["review"], other)]),
        label: HELD.label,
      },
    ]);

    expect(screen.getAllByRole("listitem").map(wordsInSight)).toEqual([
      `tdd⚠${HELD.label}${HELD.message}Copy 1.`,
      `review⚠${other.label}${other.message}Copy 1.`,
    ]);
  });
});

describe("the rows a Report takes", () => {
  type Group<Tone extends string, Row> = {
    tone: Tone;
    label: string;
    landed: false;
    rows: readonly Row[];
  };

  it.each(["failed", "attention"] as const)(
    "takes a %s row only with its problem",
    (tone) => {
      type Tone = typeof tone;
      expectTypeOf<
        Group<Tone, { name: string; problem: Problem }>
      >().toExtend<ReportGroup>();
      expectTypeOf<Group<Tone, { name: string }>>().not.toExtend<ReportGroup>();
      expectTypeOf<
        Group<Tone, { name: string; detail: string }>
      >().not.toExtend<ReportGroup>();
      expectTypeOf<
        Group<Tone, { name: string; problem: string }>
      >().not.toExtend<ReportGroup>();
      expectTypeOf<
        Group<Tone, { name: string; problem: ReactElement }>
      >().not.toExtend<ReportGroup>();
      expectTypeOf<
        Group<Tone, { name: string; problem: Problem; version: string }>
      >().not.toExtend<ReportGroup>();
    },
  );

  it("moves in each row's problem, since the run the reader started ended in it", () => {
    render(
      <Report bar={null} lead={null} stoppedHalfway={false} groups={GROUPS} />,
    );

    const moving = document.querySelectorAll('[data-motion="notice-in"]');
    expect([...moving].map((each) => each.textContent)).toEqual([
      `✕${NO_RESPONSE.label}${NO_RESPONSE.message}`,
      `⚠${LOCAL_EDITS.label}${LOCAL_EDITS.message}`,
    ]);
  });

  it("takes no problem on a row in a calm group", () => {
    expectTypeOf<
      Group<"neutral", { name: string; problem: Problem }>
    >().not.toExtend<ReportGroup>();
  });
});
