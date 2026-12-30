import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GitBranch, Tag, Trees } from "lucide-react";
import { useState } from "react";
import { Link, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  htmlElement,
  renderAtUrl,
  stubBandWidths,
  stubResizeObserver,
} from "../test-utils";
import type { Band } from "./band";
import { createDataTableColumns } from "./data-table";
import { DetailPane } from "./detail-pane";
import { Dialog } from "./dialog";
import { GitHubMark } from "./github-mark-link";
import { Icon } from "./icon";
import type { SearchHit } from "./search-rows";
import { TableScreen, type TableScreenProps } from "./table-screen";
import { type TableScreenState, useTableScreen } from "./use-table-screen";
import { useViewOptions } from "./use-view-options";

type Fruit = { name: string; colour: string };

const FRUIT: Fruit[] = [
  { name: "pear", colour: "green" },
  { name: "apple", colour: "red" },
  { name: "cherry", colour: "red" },
];

const COLUMNS = createDataTableColumns<Fruit>((helper) => [
  helper.accessor("name", { header: "Name" }),
  helper.accessor("colour", { header: "Colour" }),
]);

const NOT_READ = {
  level: "error",
  label: "Fruit not read",
  message: "Select Re-read Fruit to read the fruit again.",
} as const;

type ScreenProps = {
  reading?: boolean;
  settled?: boolean;
  failed?: boolean;
  rows?: Fruit[];
  onReread?: () => void;
  withPane?: boolean;
  onState?: (state: TableScreenState) => void;
} & Partial<
  Pick<
    TableScreenProps<Fruit>,
    | "search"
    | "notice"
    | "groups"
    | "band"
    | "rereading"
    | "firstReadRows"
    | "selection"
    | "selectionBar"
    | "subRows"
    | "columns"
    | "children"
    | "outcome"
    | "noMatch"
  >
>;

function FruitScreen({
  reading = false,
  settled = true,
  failed = false,
  rows = FRUIT,
  onReread = () => {},
  withPane = false,
  onState,
  ...rest
}: ScreenProps) {
  const state = useTableScreen({
    name: "Fruit",
    reading,
    settled,
    failure: failed ? NOT_READ : null,
    readFailed: failed,
    summary: null,
    onReread,
  });
  onState?.(state);
  return (
    <TableScreen
      search={null}
      state={state}
      action={<button type="button">Plant fruit</button>}
      rows={rows}
      columns={COLUMNS}
      rowId={(row) => row.name}
      rereading={false}
      firstReadRows={8}
      empty={{
        title: "No fruit yet",
        description: "The fruit you plant appears here.",
        action: <button type="button">Plant fruit</button>,
      }}
      pane={
        withPane
          ? (row, frame) => (
              <DetailPane
                title={row.name}
                activeKey={row.name}
                paragraph={[row.colour]}
                {...frame}
              />
            )
          : undefined
      }
      {...rest}
    />
  );
}

// The screen's own region; a notice carries a role of its own.
const region = () =>
  screen
    .getAllByRole("status")
    .find((each) => each.classList.contains("sr-only"));
const grid = () => screen.getByRole("grid", { name: "Fruit table" });
const reread = () => screen.getByRole("button", { name: "Re-read Fruit" });

function Outcome() {
  const [shown, setShown] = useState(true);
  return (
    <FruitScreen
      outcome={
        shown
          ? {
              notice: {
                level: "error",
                label: "Fruit not planted",
                message: "Select Plant fruit to try again.",
              },
              onDismiss: () => setShown(false),
            }
          : null
      }
    />
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Branch leaves first, then Origin, then Release; Trees never leaves.
const ORCHARD: Band = {
  facts: [
    {
      label: "Origin",
      value: "orchard/fruit",
      icon: <GitHubMark />,
      machine: true,
      rank: 2,
    },
    {
      label: "Release",
      value: "v1.4.0",
      icon: <Icon of={Tag} />,
      machine: true,
      rank: 3,
    },
    {
      label: "Branch",
      value: "main",
      icon: <Icon of={GitBranch} />,
      machine: true,
      rank: 1,
    },
    {
      label: "Trees",
      value: "12",
      icon: <Icon of={Trees} />,
      machine: false,
      rank: null,
    },
  ],
  summary: {
    freshness: { readAt: [Date.now() - 4 * 60_000], outcome: "fetched" },
    healthy: "Ripe",
    counts: [],
  },
  writing: false,
};

const SEARCH = "Search the fruit";

const hitsOf = (rows: Fruit[]): SearchHit<Fruit>[] =>
  rows.map((row) => ({
    row,
    marked: { name: null, description: null, category: null },
  }));

const BAND_WIDTHS = {
  dot: 10,
  status: 60,
  separator: 1,
  age: 60,
  controls: 30,
  "fact-labelled": 100,
  "fact-bare": 80,
  "search-field": 240,
  "search-icon": 32,
};

const inBand = (selector: string) =>
  Array.from(document.querySelectorAll(`[data-band='2'] ${selector}`)).filter(
    (each) => !each.closest("[inert]"),
  );

function SearchedFruit() {
  const [value, setValue] = useState("");
  return (
    <FruitScreen
      band={{
        ...ORCHARD,
        search: {
          label: SEARCH,
          value,
          onChange: setValue,
        },
      }}
      search={
        value === ""
          ? null
          : hitsOf(FRUIT.filter((row) => row.name.includes(value)))
      }
    />
  );
}

describe("TableScreen", () => {
  it("heads the panel with the screen name and its primary action, Re-read in band 2", async () => {
    const onReread = vi.fn();
    renderAtUrl(<FruitScreen onReread={onReread} />, "/");

    const band1 = screen
      .getByRole("heading", { level: 1, name: "Fruit" })
      .closest("[data-band='1']") as HTMLElement;
    expect(
      within(band1).getByRole("button", { name: "Plant fruit" }),
    ).toBeInTheDocument();
    expect(reread().closest("[data-band='2']")).not.toBeNull();

    await userEvent.click(reread());

    expect(onReread).toHaveBeenCalledOnce();
    // A pressed re-read shows its skeleton at once, not after 1.3 s.
    expect(grid()).toHaveAttribute("aria-busy", "true");
    expect(within(grid()).queryByText("pear")).not.toBeInTheDocument();
  });

  describe("band 2", () => {
    const band2 = () => htmlElement(reread().closest("[data-band='2']"));
    // The label of each fact shown, in reading order, then Read where it
    // follows them.
    const shown = () => {
      const labels = inBand("dt").map((each) => each.textContent);
      const read = inBand("[aria-label='Read']")[0]?.parentElement;
      const last = inBand("dl")[0];
      return read &&
        (last === undefined ||
          last.compareDocumentPosition(read) & Node.DOCUMENT_POSITION_FOLLOWING)
        ? [...labels, read.textContent]
        : labels;
    };

    const measuredBand = (widths: Record<string, number> = {}) => {
      stubBandWidths({ ...BAND_WIDTHS, ...widths });
      const reportWidth = stubResizeObserver();
      return (px: number) => act(() => reportWidth(px));
    };

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("states the facts in order, then the read age, before Re-read", () => {
      renderAtUrl(<FruitScreen band={ORCHARD} />, "/");

      expect(shown()).toEqual([
        "Origin",
        "Release",
        "Branch",
        "Trees",
        "4 min ago",
      ]);
      expect(within(band2()).getByText("orchard/fruit")).toBeInTheDocument();
      const read = within(band2()).getByText("4 min ago");
      expect(
        read.compareDocumentPosition(reread()) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("shows each fact's label and value, its icon adding nothing to the name", () => {
      renderAtUrl(<FruitScreen band={ORCHARD} />, "/");

      const terms = within(band2()).getAllByRole("term");
      expect(terms.map((term) => term.textContent)).toEqual([
        "Origin",
        "Release",
        "Branch",
        "Trees",
      ]);
      for (const term of terms) {
        expect(term.querySelector("svg")).toHaveAttribute(
          "aria-hidden",
          "true",
        );
      }
      expect(
        within(band2())
          .getAllByRole("definition")
          .map((value) => value.textContent),
      ).toEqual(["orchard/fruit", "v1.4.0", "main", "12"]);
    });

    it("drops whole facts in rank order as the band narrows, the read age and unranked facts kept", () => {
      const setWidth = measuredBand();
      renderAtUrl(<FruitScreen band={ORCHARD} />, "/");

      setWidth(800);
      expect(shown()).toEqual([
        "Origin",
        "Release",
        "Branch",
        "Trees",
        "4 min ago",
      ]);
      setWidth(400);
      expect(shown()).toEqual(["Origin", "Release", "Trees", "4 min ago"]);
      setWidth(320);
      expect(shown()).toEqual(["Release", "Trees", "4 min ago"]);
      setWidth(240);
      expect(shown()).toEqual(["Trees", "4 min ago"]);
      expect(inBand("dd").map((each) => each.textContent)).toEqual(["12"]);
    });

    it("never drops a fact before one of a lower rank", () => {
      const setWidth = measuredBand({
        "fact-labelled:Pears": 10,
        "fact-bare:Pears": 10,
        "fact-labelled:Apples": 200,
        "fact-bare:Apples": 200,
      });
      renderAtUrl(
        <FruitScreen
          band={{
            facts: [
              {
                label: "Pears",
                value: "3",
                icon: <Icon of={Trees} />,
                machine: false,
                rank: 1,
              },
              {
                label: "Apples",
                value: "5",
                icon: <Icon of={Trees} />,
                machine: false,
                rank: 2,
              },
            ],
            summary: ORCHARD.summary,
            writing: false,
          }}
        />,
        "/",
      );

      setWidth(300);

      expect(shown()).toEqual(["4 min ago"]);
    });

    describe("search", () => {
      // Hidden fields too, so `toBeVisible` can say which.
      const field = () =>
        htmlElement(
          screen
            .getAllByRole("searchbox", { name: SEARCH, hidden: true })
            .find((each) => !each.closest("[inert]")),
        );
      const icon = () => screen.queryByRole("button", { name: SEARCH });

      it("sits after the read age, before Re-read, and narrows the rows", async () => {
        renderAtUrl(<SearchedFruit />, "/");

        const box = field();
        const read = within(band2()).getByText("4 min ago");
        expect(
          read.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(
          box.compareDocumentPosition(reread()) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        await userEvent.type(box, "pe");
        expect(within(grid()).getByText("pear")).toBeInTheDocument();
        expect(within(grid()).queryByText("apple")).toBeNull();
      });

      it("stays a field while facts drop, then becomes an icon last", () => {
        const setWidth = measuredBand();
        renderAtUrl(<SearchedFruit />, "/");

        setWidth(480);
        expect(shown()).toEqual(["Trees", "4 min ago"]);
        expect(field()).toBeVisible();
        expect(icon()).toBeNull();

        setWidth(300);
        expect(shown()).toEqual(["Trees", "4 min ago"]);
        expect(field()).not.toBeVisible();
        expect(icon()).toBeVisible();
      });

      it("opens the field from the icon by keyboard, and Esc returns to the icon", async () => {
        const setWidth = measuredBand();
        renderAtUrl(<SearchedFruit />, "/");
        setWidth(300);

        htmlElement(icon()).focus();
        await userEvent.keyboard("{Enter}");
        expect(field()).toHaveFocus();
        await userEvent.keyboard("ch");
        expect(within(grid()).getByText("cherry")).toBeInTheDocument();
        expect(within(grid()).queryByText("pear")).toBeNull();

        await userEvent.keyboard("{Escape}");
        expect(icon()).toHaveFocus();
        expect(field()).not.toBeVisible();
      });
    });
  });

  it("spins Re-read while the screen re-reads", () => {
    const { rerender } = renderAtUrl(<FruitScreen rereading />, "/");

    expect(reread()).toHaveAttribute("aria-busy", "true");
    rerender(<FruitScreen />);
    expect(reread()).not.toHaveAttribute("aria-busy");
  });

  it("lets a dismissed notice hand focus back to Re-read", () => {
    let state: TableScreenState | undefined;
    renderAtUrl(<FruitScreen onState={(each) => (state = each)} />, "/");

    act(() => state?.rereadRef.current?.focus());

    expect(reread()).toHaveFocus();
  });

  it("hands focus to Re-read without its tooltip when the reader closes an outcome notice", async () => {
    renderAtUrl(<Outcome />, "/");

    await userEvent.click(
      screen.getByRole("button", { name: "Close Fruit not planted" }),
    );

    expect(reread()).toHaveFocus();
    expect(screen.queryByRole("tooltip", { hidden: true })).toBeNull();
  });

  it("hands rows a checkbox and floats the screen's selection bar under the table", async () => {
    const onToggle = vi.fn();
    renderAtUrl(
      <FruitScreen
        selection={{
          label: "Select fruit",
          allLabel: "Select all fruit",
          rowLabel: (row) => `Select ${row.name}`,
          selected: new Set(["pear"]),
          onToggle,
        }}
        selectionBar={<div role="toolbar" aria-label="1 fruit chosen" />}
      />,
      "/",
    );

    await userEvent.click(
      within(grid()).getByRole("checkbox", { name: "Select apple" }),
    );

    expect(onToggle).toHaveBeenCalledWith(FRUIT[1]);
    expect(
      screen.getByRole("toolbar", { name: "1 fruit chosen" }),
    ).toBeInTheDocument();
  });

  describe("reads", () => {
    it("shows no skeleton for a read under 1.3 s, and says nothing of it", () => {
      vi.useFakeTimers();
      const { rerender } = renderAtUrl(<FruitScreen reading />, "/");

      act(() => vi.advanceTimersByTime(1200));
      rerender(<FruitScreen />);
      act(() => vi.advanceTimersByTime(1000));

      expect(within(grid()).getByText("pear")).toBeInTheDocument();
      expect(region()).toBeEmptyDOMElement();
    });

    it("shows the skeleton past 1.3 s for at least 0.5 s, announcing both ends", () => {
      vi.useFakeTimers();
      const { rerender } = renderAtUrl(<FruitScreen reading />, "/");

      act(() => vi.advanceTimersByTime(1300));
      expect(grid()).toHaveAttribute("aria-busy", "true");
      expect(region()).toHaveTextContent("Loading the Fruit…");

      rerender(<FruitScreen />);
      act(() => vi.advanceTimersByTime(499));
      expect(within(grid()).queryByText("pear")).not.toBeInTheDocument();
      act(() => vi.advanceTimersByTime(1));
      expect(within(grid()).getByText("pear")).toBeInTheDocument();
      expect(region()).toHaveTextContent("Fruit loaded.");
    });

    describe("row arrival", () => {
      const pearRow = () => within(grid()).getByText("pear").closest("tr");

      it("marks the rows that replace a first read's skeleton, until the sequence ends", () => {
        vi.useFakeTimers();
        const { rerender } = renderAtUrl(<FruitScreen reading />, "/");
        act(() => vi.advanceTimersByTime(1300));

        rerender(<FruitScreen />);
        act(() => vi.advanceTimersByTime(500));
        expect(pearRow()).toHaveAttribute("data-motion", "row-arrive");

        act(() => vi.advanceTimersByTime(400));
        expect(pearRow()).not.toHaveAttribute("data-motion");
      });

      it("marks the rows that replace the skeleton of a pressed Re-read", () => {
        vi.useFakeTimers();
        const { rerender } = renderAtUrl(<FruitScreen />, "/");

        act(() => reread().click());
        rerender(<FruitScreen reading />);
        rerender(<FruitScreen />);
        act(() => vi.advanceTimersByTime(500));

        expect(pearRow()).toHaveAttribute("data-motion", "row-arrive");
      });

      it("shows the rows at once after a read nobody pressed, its skeleton shown", () => {
        vi.useFakeTimers();
        const { rerender } = renderAtUrl(<FruitScreen />, "/");

        rerender(<FruitScreen reading />);
        act(() => vi.advanceTimersByTime(1300));
        expect(grid()).toHaveAttribute("aria-busy", "true");
        rerender(<FruitScreen />);
        act(() => vi.advanceTimersByTime(500));

        expect(pearRow()).not.toHaveAttribute("data-motion");
      });

      it("marks a row's sub-rows with the row", () => {
        vi.useFakeTimers();
        const { rerender } = renderAtUrl(<FruitScreen reading />, "/");
        act(() => vi.advanceTimersByTime(1300));

        rerender(
          <FruitScreen
            subRows={(row) =>
              row.name === "pear"
                ? [{ id: "seed", cells: { name: "pear seed" } }]
                : []
            }
          />,
        );
        act(() => vi.advanceTimersByTime(500));

        expect(
          within(grid()).getByText("pear seed").closest("tr"),
        ).toHaveAttribute("data-motion", "row-arrive");
      });

      it("shows the rows at once when the table returns after the sequence", () => {
        vi.useFakeTimers();
        const { rerender } = renderAtUrl(<FruitScreen reading />, "/");
        act(() => vi.advanceTimersByTime(1300));
        rerender(<FruitScreen />);
        act(() => vi.advanceTimersByTime(500));
        act(() => vi.advanceTimersByTime(400));

        rerender(<FruitScreen search={[]} />);
        rerender(<FruitScreen />);

        expect(pearRow()).not.toHaveAttribute("data-motion");
      });

      it("shows a first read's rows at once once a later read shows the skeleton", () => {
        vi.useFakeTimers();
        const { rerender } = renderAtUrl(<FruitScreen reading />, "/");
        rerender(<FruitScreen />);

        rerender(<FruitScreen reading />);
        act(() => vi.advanceTimersByTime(1300));
        rerender(<FruitScreen />);
        act(() => vi.advanceTimersByTime(500));

        expect(pearRow()).not.toHaveAttribute("data-motion");
      });

      describe("of the empty state", () => {
        const arrivingAround = (heading: string) =>
          screen
            .getByRole("heading", { name: heading })
            .closest('[data-motion="row-arrive"]');

        it("marks the empty state that replaces a first read's skeleton, until the sequence ends", () => {
          vi.useFakeTimers();
          const { rerender } = renderAtUrl(
            <FruitScreen reading settled={false} rows={[]} />,
            "/",
          );
          act(() => vi.advanceTimersByTime(1300));

          rerender(<FruitScreen rows={[]} />);
          act(() => vi.advanceTimersByTime(500));
          expect(arrivingAround("No fruit yet")).not.toBeNull();

          act(() => vi.advanceTimersByTime(400));
          expect(arrivingAround("No fruit yet")).toBeNull();
        });

        it("marks the empty state that replaces the skeleton of a pressed Re-read", () => {
          vi.useFakeTimers();
          const { rerender } = renderAtUrl(<FruitScreen rows={[]} />, "/");

          act(() => reread().click());
          rerender(<FruitScreen reading rows={[]} />);
          rerender(<FruitScreen rows={[]} />);
          act(() => vi.advanceTimersByTime(500));

          expect(arrivingAround("No fruit yet")).not.toBeNull();
        });

        it("shows the empty state at once after a read nobody pressed", () => {
          vi.useFakeTimers();
          const { rerender } = renderAtUrl(<FruitScreen rows={[]} />, "/");

          rerender(<FruitScreen reading rows={[]} />);
          act(() => vi.advanceTimersByTime(1300));
          rerender(<FruitScreen rows={[]} />);
          act(() => vi.advanceTimersByTime(500));

          expect(arrivingAround("No fruit yet")).toBeNull();
        });

        it("shows the no-match state at once, even while rows arrive", () => {
          vi.useFakeTimers();
          const noMatch = {
            title: "No fruit matches",
            description: "Change the search to see fruit.",
          };
          const { rerender } = renderAtUrl(
            <FruitScreen reading noMatch={noMatch} />,
            "/",
          );
          act(() => vi.advanceTimersByTime(1300));

          rerender(<FruitScreen noMatch={noMatch} />);
          act(() => vi.advanceTimersByTime(500));
          rerender(<FruitScreen noMatch={noMatch} search={[]} />);

          expect(arrivingAround("No fruit matches")).toBeNull();
        });
      });
    });

    it("draws the screen's own skeleton count on a first read, a known count after", () => {
      vi.useFakeTimers();
      const { rerender } = renderAtUrl(
        <FruitScreen reading settled={false} rows={[]} firstReadRows={8} />,
        "/",
      );

      act(() => vi.advanceTimersByTime(1300));
      // The header row plus the skeleton rows.
      expect(within(grid()).getAllByRole("row")).toHaveLength(9);

      rerender(<FruitScreen reading firstReadRows={8} />);
      expect(within(grid()).getAllByRole("row")).toHaveLength(4);
    });

    it("marks the table region busy while it reads, shown or not", () => {
      const { rerender } = renderAtUrl(<FruitScreen reading />, "/");

      expect(grid().parentElement).toHaveAttribute("aria-busy", "true");
      rerender(<FruitScreen />);
      expect(grid().parentElement).not.toHaveAttribute("aria-busy");
    });

    it("states a failed read in one notice that re-reads, the rows kept, announced only by the notice", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const onReread = vi.fn();
      const { rerender } = renderAtUrl(<FruitScreen reading />, "/");
      act(() => vi.advanceTimersByTime(1300));

      rerender(<FruitScreen failed settled={false} onReread={onReread} />);
      act(() => vi.advanceTimersByTime(500));

      expect(screen.getByText("Fruit not read")).toBeInTheDocument();
      expect(within(grid()).getByText("pear")).toBeInTheDocument();
      expect(region()).toBeEmptyDOMElement();
      const [, noticeAction] = screen.getAllByRole("button", {
        name: "Re-read Fruit",
      });
      await userEvent.click(noticeAction as HTMLElement);
      expect(onReread).toHaveBeenCalledOnce();
    });

    const failedRead = () =>
      screen.getByText("Fruit not read").closest('[role="status"]');

    it("moves a failed read's notice in after a pressed Re-read", () => {
      vi.useFakeTimers();
      const { rerender } = renderAtUrl(<FruitScreen />, "/");

      act(() => reread().click());
      rerender(<FruitScreen reading />);
      rerender(<FruitScreen failed />);

      expect(failedRead()).toHaveAttribute("data-motion", "notice-in");
    });

    it("shows a failed read's notice at once after a read nobody pressed", () => {
      vi.useFakeTimers();
      const { rerender } = renderAtUrl(<FruitScreen reading />, "/");

      rerender(<FruitScreen failed />);

      expect(failedRead()).not.toHaveAttribute("data-motion");
    });

    it("puts a screen-specific notice in place of the screen-wide one", () => {
      renderAtUrl(<FruitScreen failed notice={<p>Harness notices</p>} />, "/");

      expect(screen.getByText("Harness notices")).toBeInTheDocument();
      expect(screen.queryByText("Fruit not read")).not.toBeInTheDocument();
    });

    it("states a read that answered with no rows as its empty state, with its action", () => {
      renderAtUrl(<FruitScreen rows={[]} />, "/");

      expect(
        screen.getByRole("heading", { level: 2, name: "No fruit yet" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText("The fruit you plant appears here."),
      ).toBeInTheDocument();
      expect(
        screen.getAllByRole("button", { name: "Plant fruit" }),
      ).toHaveLength(2);
      expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    });

    // An unread group is never drawn as empty.
    it("draws a group that has something to say in place of the empty state", () => {
      renderAtUrl(
        <FruitScreen
          rows={[]}
          groups={{
            key: (row) => row.colour,
            order: ["red"],
            message: () => "Red fruit wasn't read.",
            messageText: () => "Red fruit wasn't read.",
          }}
        />,
        "/",
      );

      expect(
        within(grid()).getByText("Red fruit wasn't read."),
      ).toBeInTheDocument();
      expect(screen.queryByText("No fruit yet")).not.toBeInTheDocument();
    });

    // One notice per band: the failure blocks most, so it stands alone.
    it("shows a failed read in place of the empty state", () => {
      renderAtUrl(<FruitScreen rows={[]} failed />, "/");

      expect(screen.getByText("Fruit not read")).toBeInTheDocument();
      expect(screen.queryByText("No fruit yet")).not.toBeInTheDocument();
    });

    it("shows no empty state before a read answers", () => {
      renderAtUrl(<FruitScreen rows={[]} settled={false} reading />, "/");

      expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    });
  });

  describe("writes", () => {
    it("says a reported write in the region until a newer read replaces it", () => {
      vi.useFakeTimers();
      let state: TableScreenState | undefined;
      const { rerender } = renderAtUrl(
        <FruitScreen onState={(each) => (state = each)} />,
        "/",
      );

      act(() => state?.report("Planting…"));
      expect(region()).toHaveTextContent("Planting…");
      act(() => state?.report("Planted pear."));
      expect(region()).toHaveTextContent("Planted pear.");

      rerender(<FruitScreen reading onState={(each) => (state = each)} />);
      act(() => vi.advanceTimersByTime(1300));
      expect(region()).toHaveTextContent("Loading the Fruit…");
    });

    it("stays silent on a write reported as silence", () => {
      let state: TableScreenState | undefined;
      renderAtUrl(<FruitScreen onState={(each) => (state = each)} />, "/");

      act(() => state?.report("Planting…"));
      act(() => state?.report(""));

      expect(region()).toBeEmptyDOMElement();
    });
  });

  describe("groups", () => {
    const byColour = {
      key: (row: Fruit) => row.colour,
      order: ["red", "green"],
    };

    it("holds which groups are collapsed, as the reader folds them", async () => {
      let state: TableScreenState | undefined;
      renderAtUrl(
        <FruitScreen groups={byColour} onState={(each) => (state = each)} />,
        "/",
      );

      await userEvent.click(
        screen.getByRole("button", { name: "Collapse red" }),
      );

      expect(screen.queryByText("apple")).not.toBeInTheDocument();
      expect(state?.collapsed.has("red")).toBe(true);
      expect(state?.collapsed.has("green")).toBe(false);

      await userEvent.click(screen.getByRole("button", { name: "Expand red" }));

      expect(screen.getByText("apple")).toBeInTheDocument();
      expect(state?.collapsed.has("red")).toBe(false);
    });
  });

  describe("detail pane", () => {
    const pane = (name: string) =>
      screen.queryByRole("complementary", { name: `${name} detail` });

    it("opens the active row's pane on Enter", async () => {
      renderAtUrl(<FruitScreen withPane />, "/");

      grid().focus();
      await userEvent.keyboard("{Enter}");

      expect(pane("pear")).toBeInTheDocument();
      expect(pane("pear")).toHaveTextContent("1 of 3");
    });

    it("opens the row the URL names", () => {
      renderAtUrl(<FruitScreen withPane />, "/?open=cherry");

      expect(pane("cherry")).toBeInTheDocument();
    });

    it("keeps the open row in the URL in place, and drops it on close", async () => {
      const { url } = renderAtUrl(<FruitScreen withPane />, "/?keep=1");
      grid().focus();
      await userEvent.keyboard("{Enter}");
      expect(url.search()).toBe("?keep=1&open=pear");
      expect(url.navigation()).toBe("REPLACE");

      await userEvent.keyboard("{Escape}");
      expect(url.search()).toBe("?keep=1");
    });

    it("leaves for a link pressed outside the open pane", async () => {
      const { url } = renderAtUrl(
        <Routes>
          <Route
            path="/"
            element={
              <>
                <FruitScreen withPane />
                <Link to="/away">Away</Link>
              </>
            }
          />
          <Route path="/away" element={<p>Away screen</p>} />
        </Routes>,
        "/?open=pear",
      );

      await userEvent.click(screen.getByRole("link", { name: "Away" }));

      expect(url.pathname()).toBe("/away");
      expect(screen.getByText("Away screen")).toBeInTheDocument();
    });

    it("drops an open row that names no row once the rows are read", () => {
      const { rerender, url } = renderAtUrl(
        <FruitScreen withPane reading settled={false} />,
        "/?open=quince",
      );
      expect(url.search()).toBe("?open=quince");

      rerender(<FruitScreen withPane />);

      expect(pane("quince")).not.toBeInTheDocument();
      expect(url.search()).toBe("");
    });

    it("pages in the table's order, not the rows' order", async () => {
      const groups = {
        key: (row: Fruit) => row.colour,
        order: ["red", "green"],
      };
      renderAtUrl(<FruitScreen withPane groups={groups} />, "/?open=cherry");

      // Grouped: apple, cherry, then pear.
      expect(pane("cherry")).toHaveTextContent("2 of 3");
      await userEvent.keyboard("{ArrowDown}");
      expect(pane("pear")).toHaveTextContent("3 of 3");
      await userEvent.keyboard("{ArrowUp}{ArrowUp}");
      expect(pane("apple")).toHaveTextContent("1 of 3");
    });

    it("keeps the pane open when the screen's narrowing hides its row", () => {
      const { rerender } = renderAtUrl(
        <FruitScreen withPane />,
        "/?open=apple",
      );

      rerender(
        <FruitScreen
          withPane
          search={hitsOf(FRUIT.filter((row) => row.name !== "apple"))}
        />,
      );

      expect(pane("apple")).toBeInTheDocument();
      expect(within(grid()).queryByText("apple")).not.toBeInTheDocument();
    });

    it("closes on Esc and returns focus to the table", async () => {
      renderAtUrl(<FruitScreen withPane />, "/");
      grid().focus();
      await userEvent.keyboard("{Enter}");

      await userEvent.keyboard("{Escape}");

      expect(pane("pear")).not.toBeInTheDocument();
      expect(grid()).toHaveFocus();
    });

    it("closes on its ✕", async () => {
      renderAtUrl(<FruitScreen withPane />, "/?open=pear");

      await userEvent.click(
        screen.getByRole("button", { name: "Close pear detail" }),
      );

      expect(pane("pear")).not.toBeInTheDocument();
    });
  });

  describe("focus after a row leaves", () => {
    const PEELS = createDataTableColumns<Fruit>((helper) => [
      helper.accessor("name", { header: "Name" }),
      helper.display({
        id: "peel",
        header: "Peel",
        cell: ({ row }) => (
          <button type="button">Peel {row.original.name}</button>
        ),
      }),
    ]);
    const peel = (name: string) =>
      screen.getByRole("button", { name: `Peel ${name}` });
    const activeRow = () =>
      document.getElementById(
        grid().getAttribute("aria-activedescendant") ?? "",
      );

    it("lands on the next row", async () => {
      const { rerender } = renderAtUrl(<FruitScreen columns={PEELS} />, "/");
      await userEvent.click(peel("pear"));

      rerender(<FruitScreen columns={PEELS} rows={FRUIT.slice(1)} />);

      expect(grid()).toHaveFocus();
      expect(activeRow()).toHaveTextContent("apple");
    });

    it("lands on the previous row when the last one leaves", async () => {
      const { rerender } = renderAtUrl(<FruitScreen columns={PEELS} />, "/");
      await userEvent.click(peel("cherry"));

      rerender(<FruitScreen columns={PEELS} rows={FRUIT.slice(0, 2)} />);

      expect(grid()).toHaveFocus();
      expect(activeRow()).toHaveTextContent("apple");
    });

    it("lands on Re-read when no row is left", async () => {
      const { rerender } = renderAtUrl(
        <FruitScreen columns={PEELS} rows={FRUIT.slice(0, 1)} />,
        "/",
      );
      await userEvent.click(peel("pear"));

      rerender(<FruitScreen columns={PEELS} rows={[]} />);

      expect(reread()).toHaveFocus();
    });

    it("leaves focus that stands elsewhere", async () => {
      const { rerender } = renderAtUrl(<FruitScreen columns={PEELS} />, "/");
      await userEvent.click(peel("pear"));
      await userEvent.click(
        htmlElement(
          screen.getAllByRole("button", {
            name: "Plant fruit",
          })[0],
        ),
      );

      rerender(<FruitScreen columns={PEELS} rows={FRUIT.slice(1)} />);

      expect(
        screen.getAllByRole("button", { name: "Plant fruit" })[0],
      ).toHaveFocus();
    });

    it("lands on the next row when a dialog's opener left with its row", async () => {
      const dialog = (open: boolean) =>
        open ? (
          <Dialog
            title="Peel pear"
            version={null}
            announce={false}
            description={null}
            phase="idle"
            action={null}
            failure={null}
            fieldsChanged={false}
            band={null}
            below={null}
            onClose={() => {}}
          >
            {null}
          </Dialog>
        ) : null;
      const { rerender } = renderAtUrl(<FruitScreen columns={PEELS} />, "/");
      await userEvent.click(peel("pear"));
      rerender(<FruitScreen columns={PEELS}>{dialog(true)}</FruitScreen>);
      await screen.findByRole("dialog");

      rerender(
        <FruitScreen columns={PEELS} rows={FRUIT.slice(1)}>
          {dialog(true)}
        </FruitScreen>,
      );
      rerender(
        <FruitScreen columns={PEELS} rows={FRUIT.slice(1)}>
          {dialog(false)}
        </FruitScreen>,
      );

      await waitFor(() => expect(grid()).toHaveFocus());
      expect(activeRow()).toHaveTextContent("apple");
    });
  });
});

type Plant = { name: string; kind: string; status: string | null };

const PLANTS: Plant[] = [
  { name: "oak", kind: "Tree", status: "Healthy" },
  { name: "ash", kind: "Tree", status: "Wilting" },
  { name: "box", kind: "Shrub", status: null },
];

const PLANT_COLUMNS = createDataTableColumns<Plant>((helper) => [
  helper.accessor("name", { header: "Name" }),
  helper.accessor("kind", { id: "kind", header: "Kind" }),
]);

function PlantScreen({ withPane = false }: { withPane?: boolean }) {
  const state = useTableScreen({
    name: "Garden",
    reading: false,
    settled: true,
    failure: null,
    readFailed: false,
    summary: null,
    onReread: () => {},
  });
  const view = useViewOptions(PLANTS, {
    oneOf: [
      {
        label: "Kind",
        param: "kind",
        options: [
          { value: "Tree", label: "Trees" },
          { value: "Shrub", label: "Shrubs" },
        ],
        of: (row) => row.kind,
        initial: "all",
      },
    ],
    status: {
      words: ["Wilting", "Healthy"],
      of: (row) => row.status,
    },
    groupings: [
      { value: "kind", label: "Kind", groups: { key: (row) => row.kind } },
    ],
    defaultGrouping: "none",
    columns: [{ value: "kind", label: "Kind" }],
  });
  return (
    <TableScreen
      search={null}
      state={state}
      rows={PLANTS}
      columns={PLANT_COLUMNS}
      rereading={false}
      firstReadRows={8}
      rowId={(row) => row.name}
      view={view}
      noMatch={{
        title: "No plants match the filters",
        description: "Select Clear filters to see every plant.",
      }}
      pane={
        withPane
          ? (row, frame) => (
              <DetailPane
                title={row.name}
                activeKey={row.name}
                paragraph={[row.kind]}
                {...frame}
              />
            )
          : undefined
      }
    />
  );
}

const garden = () => screen.getByRole("grid", { name: "Garden table" });
const lines = () =>
  within(garden())
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.textContent);

async function choose(menu: RegExp, role: string, name: string) {
  await userEvent.click(screen.getByRole("button", { name: menu }));
  await userEvent.click(await screen.findByRole(role, { name }));
  await userEvent.keyboard("{Escape}");
}

describe("TableScreen view options", () => {
  it("puts Filter and Display beside Re-read in band 2", () => {
    renderAtUrl(<PlantScreen />, "/");

    for (const name of ["Re-read Garden", "Filter", "Display"]) {
      expect(
        screen.getByRole("button", { name }).closest("[data-band='2']"),
      ).not.toBeNull();
    }
  });

  it("narrows the rows by status and counts the active filters on Filter", async () => {
    renderAtUrl(<PlantScreen />, "/");

    await choose(/^Filter/, "menuitemcheckbox", "Wilting");

    expect(lines()).toEqual(["ashTree"]);
    expect(
      screen.getByRole("button", { name: "Filter, 1 active" }),
    ).toBeInTheDocument();
  });

  it("narrows the rows by kind, and says so when nothing matches", async () => {
    renderAtUrl(<PlantScreen />, "/");

    await choose(/^Filter/, "menuitemradio", "Shrubs");
    expect(lines()).toEqual(["boxShrub"]);

    await choose(/^Filter/, "menuitemcheckbox", "Healthy");
    expect(
      screen.getByRole("button", { name: "Filter, 2 active" }),
    ).toBeInTheDocument();
    // The shared empty state, in place of the table.
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "No plants match the filters",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Select Clear filters to see every plant."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();

    // #1436: the empty state carries the way back to every row.
    await userEvent.click(
      screen.getByRole("button", { name: "Clear filters" }),
    );
    expect(lines()).toHaveLength(PLANTS.length);
    expect(screen.getByRole("button", { name: "Filter" })).toBeInTheDocument();
  });

  it("groups by status worst first, an unread row last", async () => {
    renderAtUrl(<PlantScreen />, "/");

    await choose(/^Display/, "menuitemradio", "Status");

    expect(lines()).toEqual([
      "Wilting 1",
      "ashTree",
      "Healthy 1",
      "oakTree",
      "Not read yet 1",
      "boxShrub",
    ]);
  });

  it("groups by the screen's own grouping", async () => {
    renderAtUrl(<PlantScreen />, "/");

    await choose(/^Display/, "menuitemradio", "Kind");

    expect(lines()).toEqual([
      "Tree 2",
      "oakTree",
      "ashTree",
      "Shrub 1",
      "boxShrub",
    ]);
  });

  it("keeps a collapsed group collapsed while a filter leaves no row", async () => {
    renderAtUrl(<PlantScreen />, "/");
    await choose(/^Display/, "menuitemradio", "Kind");
    await userEvent.click(
      screen.getByRole("button", { name: "Collapse Tree" }),
    );

    await choose(/^Filter/, "menuitemradio", "Shrubs");
    await choose(/^Filter/, "menuitemcheckbox", "Healthy");
    await userEvent.click(
      screen.getByRole("button", { name: "Clear filters" }),
    );

    expect(lines()).toEqual(["Tree 2", "Shrub 1", "boxShrub"]);
  });

  it("switches a column off and on from Display", async () => {
    renderAtUrl(<PlantScreen />, "/");

    await choose(/^Display/, "menuitemcheckbox", "Kind");
    expect(
      within(garden()).queryByRole("columnheader", { name: /Kind/ }),
    ).not.toBeInTheDocument();

    await choose(/^Display/, "menuitemcheckbox", "Kind");
    expect(
      within(garden()).getByRole("columnheader", { name: /Kind/ }),
    ).toBeInTheDocument();
  });

  it("keeps the open pane when a filter hides its row", async () => {
    renderAtUrl(<PlantScreen withPane />, "/?open=box");

    // By keyboard: a press outside the pane would close it.
    screen.getByRole("button", { name: "Filter" }).focus();
    await userEvent.keyboard("{Enter}{ArrowDown}{Enter}");

    expect(lines()).toEqual(["oakTree", "ashTree"]);

    expect(
      screen.getByRole("complementary", { name: "box detail" }),
    ).toBeInTheDocument();
  });
});
