import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BandFact } from "./band-fact";

const fact = (value: string, machine: boolean) => (
  <BandFact
    label="Release"
    value={value}
    icon={null}
    machine={machine}
    labelHidden={false}
  />
);

describe("BandFact", () => {
  it("keeps a browser's page translation off a machine value only", () => {
    render(
      <dl>
        {fact("v0.3.4", true)}
        {fact("Not released yet", false)}
      </dl>,
    );

    expect(screen.getByText("v0.3.4")).toHaveAttribute("translate", "no");
    expect(screen.getByText("Not released yet")).not.toHaveAttribute(
      "translate",
    );
  });
});
