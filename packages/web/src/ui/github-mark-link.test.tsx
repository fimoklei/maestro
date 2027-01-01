import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GitHubMarkLink } from "./github-mark-link";

describe("GitHubMarkLink", () => {
  it("links GitHub's mark to the page in a new tab, out of the Tab order", () => {
    render(
      <GitHubMarkLink
        name="maestro"
        page={{ kind: "link", url: "https://github.com/o/maestro" }}
      />,
    );
    const link = screen.getByRole("link", { name: "View maestro on GitHub" });
    expect(link).toHaveAttribute("href", "https://github.com/o/maestro");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
    expect(link).toHaveAttribute("tabindex", "-1");
  });

  // Outside a grid there is no ⋮ menu to carry the keyboard's way (#1181).
  it("stays in the Tab order when it is the only way to the page", () => {
    render(
      <GitHubMarkLink
        name="tdd"
        page={{ kind: "link", url: "https://github.com/o/r" }}
        focusable={true}
      />,
    );
    expect(
      screen.getByRole("link", { name: "View tdd on GitHub" }),
    ).not.toHaveAttribute("tabindex");
  });

  it("stays empty where there is no page", () => {
    const { container } = render(
      <GitHubMarkLink name="maestro" page={undefined} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
