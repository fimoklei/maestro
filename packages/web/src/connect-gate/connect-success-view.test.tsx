import type { ConnectOutcome } from "@maestro/core";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectSuccessView } from "./connect-success-view";

const PRIVATE_ACCESS =
  "Teammates need their own GitHub and APM access to a private Harness.";

const outcomeCases: Array<{
  outcome: ConnectOutcome;
  expected: string[];
  forbidden: RegExp[];
}> = [
  {
    outcome: "found",
    expected: ["Harness connected", "7 items are ready in the Inventory."],
    forbidden: [/private harness/i, /deploys never write back/i],
  },
  {
    outcome: "joined",
    expected: [
      "Harness connected",
      "7 items are ready in the Inventory.",
      PRIVATE_ACCESS,
    ],
    forbidden: [/deploys never write back/i, /found/i],
  },
  {
    outcome: "scaffolded",
    expected: ["Harness created", "It has no skills yet."],
    forbidden: [/skill checks/i, /7 items/i, /private harness/i],
  },
];

describe("ConnectSuccessView", () => {
  it.each(outcomeCases)(
    "states the honest completion copy for $outcome",
    ({ outcome, expected, forbidden }) => {
      renderSuccess(outcome);

      for (const phrase of expected) {
        expect(screen.getByText(phrase)).toBeInTheDocument();
      }
      for (const phrase of forbidden) {
        expect(screen.queryByText(phrase)).not.toBeInTheDocument();
      }
    },
  );

  // Null is an unread count, never stated as zero (#841).
  it.each([
    ["found", "✓Harness connected"],
    ["joined", `✓Harness connected${PRIVATE_ACCESS}`],
  ] as const)(
    "shows no message, and no empty line for it, when the released count could not be read for %s",
    (outcome, shown) => {
      renderSuccess(outcome, vi.fn(), null);

      const notice = screen.getByRole("status");
      expect(notice.textContent).toBe(shown);
      expect(
        [...notice.querySelectorAll("span")].filter(
          (line) => line.textContent === "",
        ),
      ).toEqual([]);
    },
  );

  it.each(["found", "joined", "scaffolded"] as const)(
    "shows the whole path of the clone as wrapping text for %s",
    (outcome) => {
      renderSuccess(outcome);

      const path = screen.getByText("/home/me/harness");
      expect(path).toHaveClass("break-all");
      expect(path).toHaveAttribute("translate", "no");
      expect(screen.getByText("Local folder")).toBeInTheDocument();
    },
  );

  it.each([
    ["found", "Continue to Skills"],
    ["joined", "Continue to Skills"],
    ["scaffolded", "Continue to Harness"],
  ] as const)("opens with focus on continue for %s", (outcome, label) => {
    renderSuccess(outcome);

    expect(screen.getByRole("button", { name: label })).toHaveFocus();
  });

  it("exposes a keyboard-accessible continue action", async () => {
    const onContinue = vi.fn();
    renderSuccess("joined", onContinue);

    const continueButton = screen.getByRole("button", {
      name: /continue to skills/i,
    });
    continueButton.focus();
    await userEvent.keyboard("{Enter}");

    expect(onContinue).toHaveBeenCalledOnce();
  });

  describe("connect-land", () => {
    const landing = () =>
      document.querySelector('[data-motion="connect-land"]');

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it.each(["found", "joined", "scaffolded"] as const)(
      "marks the arrival for %s, for 240 ms",
      (outcome) => {
        renderSuccess(outcome);

        expect(landing()).toContainElement(screen.getByRole("status"));
        expect(landing()).toContainElement(screen.getByRole("button"));
        act(() => vi.advanceTimersByTime(239));
        expect(landing()).not.toBeNull();
        act(() => vi.advanceTimersByTime(1));
        expect(landing()).toBeNull();
      },
    );

    it("runs once: a new render after it stays still", () => {
      const { rerender } = render(success({ copying: false }));
      act(() => vi.advanceTimersByTime(240));

      rerender(success({ copying: true }));
      expect(landing()).toBeNull();
    });
  });
});

function success({ copying }: { copying: boolean }) {
  return (
    <ConnectSuccessView
      outcome="found"
      primitiveCount={7}
      inventoryPath="/home/me/harness"
      copyOffer={{ checked: true, onCheckedChange: vi.fn() }}
      copying={copying}
      onContinue={vi.fn()}
    />
  );
}

function renderSuccess(
  outcome: ConnectOutcome,
  onContinue = vi.fn(),
  primitiveCount: number | null = 7,
) {
  return render(
    <ConnectSuccessView
      outcome={outcome}
      primitiveCount={primitiveCount}
      inventoryPath="/home/me/harness"
      copyOffer={null}
      copying={false}
      onContinue={onContinue}
    />,
  );
}
