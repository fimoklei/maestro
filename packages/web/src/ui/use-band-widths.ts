import { type RefObject, useLayoutEffect, useState } from "react";
import { BAND_PART, type BandPart } from "./band-parts";
import type { BandWidths } from "./fit-band";
import { useResizeRender } from "./use-resize-render";

const widthOf = (element: Element) => element.getBoundingClientRect().width;

function readBandWidths(row: HTMLElement): BandWidths | null {
  const copy = row.querySelector("[data-band-copy]");
  if (copy === null) return null;
  const gap = parseFloat(getComputedStyle(copy).columnGap) || 0;
  const spaced = (part: BandPart) => {
    const element = row.querySelector(`[data-measure="${part}"]`);
    return element === null ? null : widthOf(element) + gap;
  };
  const dot = spaced(BAND_PART.dot);
  const age = spaced(BAND_PART.age);
  const field = spaced(BAND_PART.searchField);
  const icon = spaced(BAND_PART.searchIcon);
  const measured = (part: BandPart) =>
    Array.from(copy.querySelectorAll(`[data-measure="${part}"]`));
  const bare = new Map(
    measured(BAND_PART.factBare).map((element) => [
      element.getAttribute("data-fact"),
      widthOf(element) + gap,
    ]),
  );
  const facts = measured(BAND_PART.factLabelled).map((labelled) => {
    const rank = labelled.getAttribute("data-rank");
    return {
      labelled: widthOf(labelled) + gap,
      bare: bare.get(labelled.getAttribute("data-fact")) ?? 0,
      rank: rank === null ? null : Number(rank),
    };
  });
  const separator = spaced(BAND_PART.separator) ?? 0;
  const ageRule = age !== null && (dot !== null || facts.length > 0);
  return {
    fixed:
      (dot ?? 0) +
      (age ?? 0) +
      (ageRule ? separator : 0) +
      (spaced(BAND_PART.controls) ?? 0) -
      gap,
    summary: dot === null ? 0 : (spaced(BAND_PART.status) ?? dot) - dot,
    separator: dot === null ? 0 : separator,
    facts,
    search: field === null || icon === null ? null : { field, icon },
  };
}

const measuredCopy = (row: Element) => row.querySelector("[data-band-copy]");

export function useBandWidths(
  row: RefObject<HTMLElement | null>,
  copied: boolean,
): BandWidths | null {
  const [widths, setWidths] = useState<BandWidths | null>(null);
  useLayoutEffect(() => {
    const next = row.current === null ? null : readBandWidths(row.current);
    if (JSON.stringify(next) !== JSON.stringify(widths)) setWidths(next);
  });
  useResizeRender(row, measuredCopy, copied);
  return widths;
}
