import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Trees } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubBandWidths } from "../test-utils";
import { type Band, BandRow } from "./band";
import type { BandCount } from "./band-summary";
import type { Freshness } from "./freshness";
import { Icon } from "./icon";

const width = vi.hoisted(() => ({ rem: null as number | null }));
vi.mock("./use-width-rem", () => ({ useWidthRem: () => width.rem }));

const minutesAgo = (minutes: number) => Date.now() - minutes * 60_000;
const READ: Freshness = { readAt: [minutesAgo(4)], outcome: "fetched" };
const UNKNOWN: BandCount = { word: "Unknown", count: 2, family: "failed" };
const BEHIND: BandCount = { word: "Behind", count: 4, family: "attention" };
const LOCAL_EDITS: BandCount = {
  word: "Local edits",
  count: 0,
  family: "attention",
};

const band = (
  freshness: Freshness,
  counts: readonly BandCount[] = [],
): Band => ({
  facts: [
    {
      label: "Trees",
      value: "12",
      icon: <Icon of={Trees} />,
      machine: false,
      rank: null,
    },
  ],
  summary: { freshness, healthy: "In sync", counts },
  writing: false,
});

const renderBand = (value: Band) =>
  render(
    <BandRow band={value}>
      <button type="button">Re-read</button>
    </BandRow>,
  );

// Each shown word or count, in reading order.
const shown = (...texts: string[]) => {
  const nodes = texts.map((text) => screen.getByText(text));
  nodes.reduce((before, after) => {
    expect(
      before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    return after;
  });
};

describe("BandRow", () => {
  it("reads the healthy word when nothing needs action", () => {
    renderBand(band(READ, [{ ...BEHIND, count: 0 }]));

    shown("In sync");
  });

  it("reads the counts above 0, worst first, and no count at 0", () => {
    renderBand(band(READ, [UNKNOWN, LOCAL_EDITS, BEHIND]));

    shown("Unknown 2", "Behind 4");
    expect(screen.queryByText(/Local edits/)).toBeNull();
  });

  it("shows a gate count at 0", () => {
    renderBand(band(READ, [BEHIND, { ...LOCAL_EDITS, gate: true }]));

    shown("Behind 4", "Local edits 0");
  });

  it("reads the attention counts alone", () => {
    renderBand(band(READ, [{ ...UNKNOWN, count: 0 }, BEHIND]));

    shown("Behind 4");
    expect(screen.queryByText(/Unknown/)).toBeNull();
  });

  it.each([
    [{ readAt: [null], outcome: null }, "Not read yet"],
    [{ readAt: [minutesAgo(120)], outcome: "fetch-failed" }, "Read failed"],
    [{ readAt: [minutesAgo(120)], outcome: "offline" }, "Offline"],
  ] satisfies [Freshness, string][])(
    "reads the summary word for a reading that gives no counts",
    (freshness, word) => {
      renderBand(band(freshness, [BEHIND]));

      shown(word);
      expect(screen.queryByText("Behind 4")).toBeNull();
    },
  );

  it("ends the left side with the read age, heard as Read and the age", () => {
    renderBand(band(READ));

    const age = screen.getByRole("img", { name: "Read" }).parentElement;
    expect(age?.textContent).toBe("4 min ago");
    const fact = screen.getByText("Trees");
    expect(
      fact.compareDocumentPosition(age as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("dates a failed read as the last read", () => {
    renderBand(band({ readAt: [minutesAgo(120)], outcome: "offline" }));

    expect(screen.getByText("last read 2 h ago")).toBeInTheDocument();
  });

  it("shows no age before the first read", () => {
    renderBand(band({ readAt: [null], outcome: null }));

    expect(screen.queryByRole("img", { name: "Read" })).toBeNull();
  });

  describe("on a narrow band", () => {
    const NARROW: Band = {
      ...band(READ, [
        { ...BEHIND, filter: { pressed: false, onToggle: () => {} } },
      ]),
      facts: [
        {
          label: "Origin",
          value: "orchard/fruit",
          icon: <Icon of={Trees} />,
          machine: true,
          rank: 1,
        },
        {
          label: "Trees",
          value: "12",
          icon: <Icon of={Trees} />,
          machine: false,
          rank: 2,
        },
      ],
    };
    const PARTS = {
      dot: 10,
      status: 90,
      separator: 1,
      age: 60,
      controls: 30,
      "fact-labelled:Origin": 100,
      "fact-bare:Origin": 80,
      "fact-labelled:Trees": 60,
      "fact-bare:Trees": 40,
    };
    const narrow = (px: number, value = NARROW) => {
      stubBandWidths(PARTS);
      width.rem = px / 16;
      return renderBand(value);
    };
    // Visible labels, values, words and counts, in reading order.
    const visible = () =>
      Array.from(document.querySelectorAll("dt, dd, [data-word], [data-count]"))
        .filter((each) => !each.closest("[aria-hidden], .sr-only"))
        .map((each) => (each.querySelector(".sr-only") ? "" : each.textContent))
        .filter((text) => text !== "");

    afterEach(() => {
      width.rem = null;
      vi.restoreAllMocks();
    });

    it.each([
      [360, ["Behind 4", "Origin", "orchard/fruit", "Trees", "12"]],
      [320, ["Behind 4", "orchard/fruit", "12"]],
      [250, ["Behind 4", "12"]],
      [200, ["Behind 4"]],
      [150, []],
    ])("at %s px shows %j", (px, texts) => {
      narrow(px);

      expect(visible()).toEqual(texts);
    });

    it("keeps a hidden label and count for screen readers", () => {
      narrow(320);

      expect(
        screen.getAllByRole("term").map((term) => term.textContent),
      ).toEqual(["Origin", "Trees"]);
    });

    it("hides the summary word with the counts, still read out", () => {
      narrow(80, {
        ...band({ readAt: [minutesAgo(120)], outcome: "offline" }),
        facts: [],
      });

      expect(visible()).toEqual([]);
      expect(
        screen
          .getAllByText("Offline")
          .filter((each) => !each.closest("[aria-hidden]")),
      ).toHaveLength(1);
    });

    it("keeps the dot and the read age at the narrowest", () => {
      const { container } = narrow(1);

      expect(container.querySelector(".rounded-full")).not.toBeNull();
      expect(
        screen.getByRole("img", { name: "Read" }).parentElement,
      ).toHaveTextContent("4 min ago");
    });

    it("hides its measured copy from screen readers and keeps focus out of it", () => {
      narrow(360);

      const copy = document.querySelector("[data-band-copy]");
      expect(copy?.closest("[aria-hidden='true'][inert]")).not.toBeNull();
      expect(copy?.querySelector("button")).not.toBeNull();
      expect(screen.getAllByRole("button", { name: "Behind 4" })).toHaveLength(
        1,
      );
    });

    it("draws no measured copy before the band has a width", () => {
      renderBand(NARROW);

      expect(document.querySelector("[data-band-copy]")).toBeNull();
    });
  });

  it("makes a filtering count a button that toggles its filter", async () => {
    const onToggle = vi.fn();
    renderBand(
      band(READ, [{ ...BEHIND, filter: { pressed: false, onToggle } }]),
    );

    const chip = screen.getByRole("button", { name: "Behind 4" });
    expect(chip).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(chip);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("presses a count chip in with the press motion", () => {
    renderBand(
      band(READ, [
        { ...BEHIND, filter: { pressed: false, onToggle: () => {} } },
      ]),
    );

    expect(screen.getByRole("button", { name: "Behind 4" })).toHaveAttribute(
      "data-motion",
      "press",
    );
  });

  it("marks an active chip pressed, with a ×", () => {
    renderBand(
      band(READ, [
        { ...BEHIND, filter: { pressed: true, onToggle: () => {} } },
      ]),
    );

    const chip = screen.getByRole("button", { name: "Behind 4" });
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(chip.querySelector("svg")).not.toBeNull();
  });

  describe("count roll", () => {
    const rolling = () =>
      document.querySelectorAll('[data-motion="count-roll"]');
    const rerenderBand = (
      rerender: ReturnType<typeof renderBand>["rerender"],
      value: Band,
    ) =>
      rerender(
        <BandRow band={value}>
          <button type="button">Re-read</button>
        </BandRow>,
      );

    it("rolls a count whose value changes while shown, until the roll ends", () => {
      vi.useFakeTimers();
      const { rerender } = renderBand(band(READ, [UNKNOWN, BEHIND]));

      rerenderBand(rerender, band(READ, [UNKNOWN, { ...BEHIND, count: 3 }]));

      expect(rolling()).toHaveLength(1);
      expect(rolling()[0]?.closest("[data-count]")?.textContent).toContain(
        "Behind",
      );
      act(() => {
        vi.advanceTimersByTime(260);
      });
      expect(rolling()).toHaveLength(0);
      shown("Unknown 2", "Behind 3");
      vi.useRealTimers();
    });

    it("rolls no count on the first render", () => {
      renderBand(band(READ, [UNKNOWN, BEHIND]));

      expect(rolling()).toHaveLength(0);
    });

    it("rolls no count that appears or leaves", () => {
      const { rerender } = renderBand(
        band(READ, [UNKNOWN, { ...BEHIND, count: 0 }]),
      );

      rerenderBand(rerender, band(READ, [UNKNOWN, BEHIND]));
      expect(rolling()).toHaveLength(0);
      rerenderBand(rerender, band(READ, [{ ...UNKNOWN, count: 0 }, BEHIND]));
      expect(rolling()).toHaveLength(0);
      shown("Behind 4");
    });

    it("names a rolling count by its new figure alone", () => {
      const filter = { pressed: false, onToggle: () => {} };
      const { rerender } = renderBand(band(READ, [{ ...BEHIND, filter }]));

      rerenderBand(rerender, band(READ, [{ ...BEHIND, count: 3, filter }]));

      expect(rolling()).toHaveLength(1);
      expect(
        screen.getByRole("button", { name: "Behind 3" }),
      ).toBeInTheDocument();
    });
  });

  it("keeps a count without a filter as plain text", () => {
    renderBand(band(READ, [BEHIND]));

    expect(screen.queryByRole("button", { name: "Behind 4" })).toBeNull();
  });
});
