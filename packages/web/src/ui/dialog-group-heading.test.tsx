import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
      />,
    );

    expect(
      screen.getByRole("heading", { level: 3, name: "To deploy · 2" }),
    ).toBeInTheDocument();
  });
});
