import { render, screen } from "@testing-library/react";
import { ScrollRegion } from "./scroll-region";

describe("ScrollRegion", () => {
  it("renders as a landmark with its accessible name", () => {
    render(
      <ScrollRegion as="aside" aria-label="Navigation">
        links
      </ScrollRegion>,
    );

    expect(
      screen.getByRole("complementary", { name: "Navigation" }),
    ).toHaveTextContent("links");
  });

  it("keeps the role and name its caller gives it", () => {
    render(
      <ScrollRegion role="listbox" aria-label="Categories">
        options
      </ScrollRegion>,
    );

    expect(
      screen.getByRole("listbox", { name: "Categories" }),
    ).toHaveTextContent("options");
  });
});
