import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { htmlElement } from "../test-utils";
import { Dialog } from "./dialog";
import { Report } from "./report";

const GROUPS = [
  { tone: "good" as const, label: "Deployed", rows: [{ name: "grilling" }] },
  {
    tone: "neutral" as const,
    label: "Already up to date",
    rows: [{ name: "wayfinder" }],
  },
  {
    tone: "attention" as const,
    label: "Attention",
    rows: [{ name: "tdd", detail: "Local changes in deployed files" }],
  },
  {
    tone: "failed" as const,
    label: "Failed",
    rows: [
      {
        name: "research",
        detail:
          "The Maestro server didn't respond. Deploy to this target again.",
      },
    ],
  },
];

const SUMMARY =
  "Proposed 1 of 1 change. Review and merge each pull request on GitHub. Then select Create a release.";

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
      band={<Report lead={null} groups={GROUPS} />}
      below={null}
    >
      {null}
    </Dialog>,
  );

describe("Report", () => {
  it("orders the groups worst first, whatever order it was given", () => {
    render(<Report lead={null} groups={GROUPS} />);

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
        lead={null}
        groups={[
          { tone: "good", label: "Deployed", rows: [{ name: "grilling" }] },
          { tone: "failed", label: "Failed", rows: [] },
        ]}
      />,
    );

    expect(screen.queryByText(/Failed/)).toBeNull();
  });

  it("names every skill in a group, with its reason", () => {
    render(<Report lead={null} groups={GROUPS} />);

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
        lead={null}
        groups={[
          {
            tone: "good",
            label: "Proposed",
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
        lead={null}
        groups={[
          {
            tone: "good",
            label: "Proposed",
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
        lead={null}
        groups={[
          {
            tone: "good",
            label: "Imported",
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

  it("states a step once under the consecutive rows that share it", () => {
    render(
      <Report
        lead={null}
        groups={[
          {
            tone: "failed",
            label: "Refused",
            rows: [
              { name: "acme-web", detail: "Local edits", step: "Restore it." },
              { name: "acme-api", detail: "Local edits", step: "Restore it." },
              { name: "global", detail: "Busy" },
            ],
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("region", { name: "Refused · 3" }).textContent,
    ).toBe(
      "Refused · 3acme-webLocal editsacme-apiLocal editsRestore it.globalBusy",
    );
  });

  it("offers a row's own way out where the caller gave one", async () => {
    const onClick = vi.fn();
    render(
      <Report
        lead={null}
        groups={[
          {
            tone: "attention",
            label: "Attention",
            rows: [
              {
                name: "tdd",
                detail: "Local changes in deployed files",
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

  it("counts the skills a group holds, where one row stands for several", () => {
    render(
      <Report
        lead={null}
        groups={[
          {
            tone: "failed",
            label: "Failed",
            rows: [{ name: "tdd, review", count: 2, detail: "Deploy failed" }],
          },
        ]}
      />,
    );

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Failed · 2",
    );
  });

  it("states a row's whole notice: heading, sentence and detail", () => {
    render(
      <Report
        lead={null}
        groups={[
          {
            tone: "failed",
            label: "Failed",
            rows: [
              {
                name: "tdd",
                notice: {
                  label: "No GitHub access",
                  message:
                    "Nothing was deployed. Set up GitHub access in git, then deploy again.",
                  detail: "GitHub refused the download.",
                },
              },
            ],
          },
        ]}
      />,
    );

    const row = screen.getByRole("listitem");
    expect(within(row).getByText("No GitHub access")).toBeVisible();
    expect(
      within(row).getByText(
        "Nothing was deployed. Set up GitHub access in git, then deploy again.",
      ),
    ).toBeVisible();
    expect(within(row).getByText("GitHub refused the download.")).toBeVisible();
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
    render(<Report lead={null} groups={GROUPS} />);

    expect(screen.queryByRole("status")).toBeNull();
  });
});
