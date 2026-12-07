import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DialogGroupHeading } from "./dialog-group-heading";

describe("DialogGroupHeading", () => {
  it("names its group by the name and count, its status dot unheard", () => {
    render(
      <fieldset>
        <DialogGroupHeading
          as="legend"
          label="Not proposed"
          count={1}
          dot="failed"
          note={null}
          fold={null}
        />
      </fieldset>,
    );

    expect(
      screen.getByRole("group", { name: "Not proposed · 1" }),
    ).toBeInTheDocument();
  });

  it("takes a label that already carries its count whole", () => {
    render(
      <DialogGroupHeading
        as="h3"
        label="To deploy · 2"
        count={null}
        dot={null}
        note={null}
        fold={null}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 3, name: "To deploy · 2" }),
    ).toBeInTheDocument();
  });

  it("folds its group from a button that names it", async () => {
    const onToggle = vi.fn();
    render(
      <fieldset>
        <DialogGroupHeading
          as="legend"
          label="Addition · 2"
          count={null}
          dot={null}
          note={null}
          fold={{ open: true, controls: "rows", onToggle }}
        />
      </fieldset>,
    );

    const fold = screen.getByRole("button", { name: "Addition · 2" });
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(fold).toHaveAttribute("aria-controls", "rows");
    expect(
      screen.getByRole("group", { name: "Addition · 2" }),
    ).toBeInTheDocument();
    await userEvent.click(fold);

    expect(onToggle).toHaveBeenCalledOnce();
  });
});
