import type { WaitingChange } from "@maestro/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { waitingChangeCopy } from "../inventory/waiting-change-copy";
import { floatHolding, focusByKeyboard, sentence } from "../test-utils";
import { DataTable } from "../ui/data-table";
import { plainText } from "../ui/phrase";
import { reading } from "../ui/status-reading";
import { type SkillRow, skillsColumns } from "./skills-columns";
import { NOT_DEPLOYED_TO_ANY_TARGET } from "./skills-copy";

const TDD: SkillRow = {
  type: "skill",
  name: "tdd",
  description: "TDD loop",
  path: ".apm/skills/tdd",
  pendingRelease: null,
  status: reading("Not deployed", "neutral"),
  targets: 0,
  deployments: [],
  state: null,
  unreadable: false,
  category: null,
  readAge: null,
  actions: [],
  waiting: null,
};

const deletionAt = (stage: WaitingChange["stage"]): WaitingChange => ({
  type: "skill",
  name: "tdd",
  stage,
  change: "deletion",
  renamedTo: null,
});

const EDIT_WAITS: WaitingChange = {
  ...deletionAt("pending-release"),
  stage: "pending-release",
  change: "edit",
};

function openCard(row: SkillRow) {
  render(
    <DataTable
      sorting={{ state: [], onChange: () => {} }}
      marked={() => null}
      arriving={false}
      settled={null}
      label="Skills table"
      columns={skillsColumns({ onAction: () => {} })}
      data={[row]}
      getRowId={(skill) => skill.name}
    />,
  );
  focusByKeyboard(screen.getByRole("grid"));
  return floatHolding(screen.getByText(NOT_DEPLOYED_TO_ANY_TARGET));
}

const cardFacts = (card: HTMLElement) => {
  const labels = within(card).queryAllByRole("term");
  const values = within(card).queryAllByRole("definition");
  return labels.map((label, index) => [
    label.textContent,
    values[index]?.textContent,
  ]);
};

describe("the Skills Status hover card", () => {
  it.each([
    ["Pending proposal", "pending-proposal"],
    ["Pending review", "pending-review"],
    ["Pending release", "pending-release"],
  ] as const)(
    "under %s, names the waiting deletion and its next step above the targets",
    (stageName, stage) => {
      const waiting = deletionAt(stage);
      const card = openCard({ ...TDD, waiting });
      const line = waitingChangeCopy(TDD, waiting)?.line;
      if (line === undefined) throw new Error("no waiting copy");

      expect(cardFacts(card)).toEqual([
        ["Stage", stageName],
        ["Change", "Deletion"],
      ]);
      const next = within(card).getByText(sentence(plainText(line)));
      const targets = within(card).getByText(NOT_DEPLOYED_TO_ANY_TARGET);
      expect(
        next.compareDocumentPosition(targets) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).not.toBe(0);
      expect(
        within(card).getAllByRole("term")[1]?.compareDocumentPosition(next),
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(within(card).queryByRole("link")).toBeNull();
    },
  );

  it("with a waiting Edit, shows the card as with no waiting change", () => {
    const withEdit = openCard({
      ...TDD,
      waiting: EDIT_WAITS,
    });
    const shown = withEdit.textContent;
    expect(cardFacts(withEdit)).toEqual([]);
    cleanup();

    expect(openCard(TDD).textContent).toBe(shown);
  });
});
