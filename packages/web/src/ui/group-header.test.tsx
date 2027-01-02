import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  expectDescription,
  expectNoFloat,
  hoverOpen,
  sentence,
  shownTooltip,
} from "../test-utils";
import { GroupHeader } from "./group-header";
import { machine, phrase } from "./phrase";

function renderHeader() {
  return render(
    <table>
      <tbody>
        <GroupHeader label="Repositories" count={5} columnCount={4} />
      </tbody>
    </table>,
  );
}

describe("GroupHeader", () => {
  it("names the group and counts its rows in one cell across the table", () => {
    renderHeader();

    const cell = within(screen.getByRole("row")).getByRole("gridcell");
    expect(cell).toHaveTextContent("Repositories 5");
    expect(cell).toHaveAttribute("colspan", "4");
  });

  it("names a group with no count, and carries its meta on the same line", () => {
    render(
      <table>
        <tbody>
          <GroupHeader label="Pending review" meta="Merged" columnCount={4} />
        </tbody>
      </table>,
    );

    expect(screen.getByRole("row")).toHaveTextContent(/^Pending reviewMerged$/);
  });

  describe("with a tooltip on its name", () => {
    const renderWithTooltip = () => {
      render(
        <table>
          <tbody>
            <GroupHeader
              label="Ripe fruit"
              count={3}
              tooltip={phrase`Picked after ${machine("v2.0.0")}`}
              columnCount={4}
            />
          </tbody>
        </table>,
      );
      return screen.getByText("Ripe fruit");
    };

    it("opens from the keyboard, with the fact alone and its version in mono", async () => {
      const name = renderWithTooltip();

      await userEvent.tab();

      expect(name).toHaveFocus();
      const tooltip = await shownTooltip();
      expect(
        within(tooltip).getByText(sentence("Picked after v2.0.0")),
      ).toBeVisible();
      expect(within(tooltip).getByText("v2.0.0")).toHaveClass("font-mono");
      expect(tooltip).not.toHaveTextContent("Ripe fruit");
    });

    it("opens on hover", async () => {
      await hoverOpen(renderWithTooltip());

      expect(await shownTooltip()).toHaveTextContent("Picked after v2.0.0");
    });

    it("describes the name while closed, and leaves the fact off the header", () => {
      const name = renderWithTooltip();

      expectDescription(name, "Picked after v2.0.0");
      expect(screen.getByRole("row")).toHaveTextContent(/^Ripe fruit 3$/);
    });
  });

  it("keeps a name without a tooltip out of the Tab order", async () => {
    renderHeader();

    await userEvent.tab();

    expect(document.body).toHaveFocus();
    expectNoFloat();
  });
});
