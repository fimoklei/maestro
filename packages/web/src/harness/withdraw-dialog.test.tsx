import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WithdrawDialog } from "./withdraw-dialog";

describe("WithdrawDialog", () => {
  it("states the branch and the pull request, and not the name its title gives", () => {
    render(
      <WithdrawDialog
        type="skill"
        name="research"
        branch="maestro/research"
        number={45}
        check={{ kind: "read", files: [], effect: "replaced" }}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        withdrawing={false}
        withdrawError={null}
      />,
    );

    expect(
      screen.getAllByRole("definition").map((fact) => fact.textContent),
    ).toEqual(["maestro/research", "#45"]);
  });
});
