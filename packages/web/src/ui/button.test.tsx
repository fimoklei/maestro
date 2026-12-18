import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./button";

describe("Button", () => {
  it("presses in with the press motion", () => {
    render(<Button>go</Button>);
    expect(screen.getByRole("button", { name: "go" })).toHaveAttribute(
      "data-motion",
      "press",
    );
  });

  it("renders a real button carrying its label and a default type of button", () => {
    render(<Button>deploy →</Button>);
    const button = screen.getByRole("button", { name: "deploy →" });
    expect(button).toHaveAttribute("type", "button");
  });

  it("calls onClick when activated", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>go</Button>);
    await userEvent.click(screen.getByRole("button", { name: "go" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("does not fire onClick while disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        go
      </Button>,
    );
    await userEvent.click(screen.getByRole("button", { name: "go" }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("stays focusable but runs nothing while blocked", async () => {
    const onClick = vi.fn();
    render(
      <Button blocked onClick={onClick}>
        go
      </Button>,
    );
    const button = screen.getByRole("button", { name: "go" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("leaves the focus ring to the one rule every control shares", () => {
    // The ring is one :focus-visible rule in theme.css; a per-button outline
    // utility would override it, outline-none would kill it.
    render(<Button>go</Button>);
    const button = screen.getByRole("button", { name: "go" });
    expect(button.className).not.toMatch(/outline/);
  });

  it("keeps the smallest size at the 24px click-target floor", () => {
    // 24px is the WCAG 2.2 SC 2.5.8 floor; it may not shrink below it.
    render(<Button size="sm">+ repo</Button>);
    expect(screen.getByRole("button", { name: "+ repo" })).toHaveClass("h-6");
  });

  it("keeps an icon-sized button square at the 32px control height", () => {
    render(<Button size="icon" aria-label="Re-read Skills" />);
    expect(screen.getByRole("button", { name: "Re-read Skills" })).toHaveClass(
      "h-8",
      "w-8",
    );
  });

  describe("wrapping", () => {
    it("keeps its label on one line by default", () => {
      render(<Button>deploy →</Button>);
      expect(screen.getByRole("button", { name: "deploy →" })).toHaveClass(
        "whitespace-nowrap",
      );
    });

    it("drops that default when the caller names its own wrapping", () => {
      // cn concatenates, so both would ship and the base one would win by
      // stylesheet order — pushing a sentence-long label out of its column.
      render(<Button className="whitespace-normal">a long sentence</Button>);
      expect(
        screen.getByRole("button", { name: "a long sentence" }),
      ).not.toHaveClass("whitespace-nowrap");
    });
  });

  describe("busy state", () => {
    it("shows the spinner beside the busy label it was given", () => {
      render(<Button busy>Deploying…</Button>);
      const button = screen.getByRole("button", { name: "Deploying…" });
      expect(button).toHaveAttribute("aria-busy", "true");
      expect(button.querySelector("[data-spinner]")).not.toBeNull();
    });

    it("does not fire onClick while busy", async () => {
      const onClick = vi.fn();
      render(
        <Button busy onClick={onClick}>
          Deploying…
        </Button>,
      );
      await userEvent.click(screen.getByRole("button", { name: "Deploying…" }));
      expect(onClick).not.toHaveBeenCalled();
    });

    it("carries no spinner when it is not busy", () => {
      render(<Button>Deploy skill</Button>);
      expect(
        screen
          .getByRole("button", { name: "Deploy skill" })
          .querySelector("[data-spinner]"),
      ).toBeNull();
    });
  });

  it.each(["quiet", "dashed"] as const)(
    "draws the %s variant's border on the quiet page edge",
    (variant) => {
      render(<Button variant={variant}>go</Button>);
      const button = screen.getByRole("button", { name: "go" });
      expect(button).toHaveClass("border-edge");
      expect(button).not.toHaveClass("border-gray-7");
    },
  );

  describe("disabled state", () => {
    const variants = [
      "primary",
      "success",
      "ghost",
      "quiet",
      "dashed",
      "danger",
    ] as const;

    it.each(variants)(
      "carries the shared dim treatment for the %s variant, never a signal fill",
      (variant) => {
        render(
          <Button variant={variant} disabled>
            go
          </Button>,
        );
        const button = screen.getByRole("button", { name: "go" });
        expect(button).toHaveClass(
          "disabled:cursor-not-allowed",
          "disabled:border-edge",
          "disabled:bg-gray-3",
          "disabled:text-gray-11",
        );
        expect(button).not.toHaveClass("disabled:bg-amber-11");
        expect(button).not.toHaveClass("disabled:bg-green-11");
      },
    );
  });
});
