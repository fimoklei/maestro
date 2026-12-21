import { type RefObject, useLayoutEffect, useState } from "react";
import type { BandWidths } from "./fit-band";

const widthOf = (element: Element) => element.getBoundingClientRect().width;

function readBandWidths(row: HTMLElement): BandWidths | null {
  const copy = row.querySelector("[data-band-copy]");
  if (copy === null) return null;
  const gap = parseFloat(getComputedStyle(copy).columnGap) || 0;
  const find = (part: string) =>
    row.querySelector(`[data-measure="${part}"]`) ?? null;
  const spaced = (part: string) => {
    const element = find(part);
    return element === null ? null : widthOf(element) + gap;
  };
  const dot = spaced("dot");
  const age = spaced("age");
  const field = spaced("search-field");
  const icon = spaced("search-icon");
  const bare = copy.querySelectorAll('[data-measure="fact-bare"]');
  const facts = Array.from(
    copy.querySelectorAll('[data-measure="fact-labelled"]'),
    (labelled, at) => {
      const rank = labelled.getAttribute("data-rank");
      const without = bare[at];
      return {
        labelled: widthOf(labelled) + gap,
        bare: without === undefined ? 0 : widthOf(without) + gap,
        rank: rank === null ? null : Number(rank),
      };
    },
  );
  const separator = spaced("separator") ?? 0;
  const ageRule = age !== null && (dot !== null || facts.length > 0);
  return {
    fixed:
      (dot ?? 0) +
      (age ?? 0) +
      (ageRule ? separator : 0) +
      (spaced("controls") ?? 0) -
      gap,
    summary: dot === null ? 0 : (spaced("status") ?? dot) - dot,
    separator: dot === null ? 0 : separator,
    facts,
    search: field === null || icon === null ? null : { field, icon },
  };
}

export function useBandWidths(
  row: RefObject<HTMLElement | null>,
  copied: boolean,
): BandWidths | null {
  const [widths, setWidths] = useState<BandWidths | null>(null);
  const [, setResizes] = useState(0);
  useLayoutEffect(() => {
    const next = row.current === null ? null : readBandWidths(row.current);
    if (JSON.stringify(next) !== JSON.stringify(widths)) setWidths(next);
  });
  useLayoutEffect(() => {
    const copy = copied
      ? row.current?.querySelector("[data-band-copy]")
      : undefined;
    if (!copy || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setResizes((count) => count + 1));
    observer.observe(copy);
    return () => observer.disconnect();
  }, [row, copied]);
  return widths;
}
