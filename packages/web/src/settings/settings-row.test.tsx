import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../ui/button";
import { SettingsRow } from "./settings-row";

describe("SettingsRow", () => {
  it("states its name and one sentence beside it", () => {
    render(
      <SettingsRow
        name="Change Harness location"
        description="Point Maestro at another local Harness clone."
        control={<Button>Change Harness location</Button>}
      />,
    );

    expect(
      screen.getByText("Point Maestro at another local Harness clone."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Change Harness location" }),
    ).toBeInTheDocument();
  });

  it("sets a machine value in Geist Mono with the whole value on hover", () => {
    const path = "/home/me/workspaces/very-long-team-name/harness";
    render(<SettingsRow name="Local clone" value={path} />);

    expect(screen.getByText("Local clone")).toBeInTheDocument();
    const value = screen.getByText(path);
    expect(value).toHaveAttribute("title", path);
    expect(value).toHaveClass("font-mono", "truncate");
    expect(value).toHaveAttribute("translate", "no");
  });

  it("sets a plain word in the interface font", () => {
    render(
      <SettingsRow
        name="GitHub repository"
        value="GitHub repository not read"
        machine={false}
      />,
    );

    expect(screen.getByText("GitHub repository not read")).not.toHaveClass(
      "font-mono",
    );
  });

  it("keeps everything in its control together as one block", () => {
    render(
      <SettingsRow
        name="Planning"
        listItem
        control={
          <>
            <a href="/prompts">1 prompt</a>
            <button type="button">Actions for Planning</button>
          </>
        }
      />,
    );

    const row = screen.getByRole("listitem");
    const block = screen.getByRole("link", { name: "1 prompt" }).parentElement;
    expect(block).not.toBe(row);
    expect(block).toContainElement(
      screen.getByRole("button", { name: "Actions for Planning" }),
    );
  });

  it("keeps a list item's control on the line of its name, however long the name", () => {
    render(
      <SettingsRow name="Planning" listItem control={<Button>Go</Button>} />,
    );

    expect(screen.getByRole("listitem")).toHaveClass("flex-nowrap");
    expect(screen.getByText("Planning")).toHaveClass("wrap-anywhere");
  });
});
