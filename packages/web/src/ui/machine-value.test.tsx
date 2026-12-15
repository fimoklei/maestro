import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MachineValue } from "./machine-value";

describe("MachineValue", () => {
  it("keeps a browser's page translation off the value", () => {
    render(<MachineValue>~/.claude/skills</MachineValue>);

    expect(screen.getByText("~/.claude/skills")).toHaveAttribute(
      "translate",
      "no",
    );
  });
});
