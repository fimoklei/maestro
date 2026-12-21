export type BandWidths = {
  fixed: number;
  summary: number;
  separator: number;
  facts: readonly {
    labelled: number;
    bare: number;
    rank: number | null;
  }[];
  search: { field: number; icon: number } | null;
};

export type BandFit = {
  labels: boolean;
  facts: boolean[];
  search: "field" | "icon";
  counts: boolean;
};

export function fitBand(parts: BandWidths, available: number | null): BandFit {
  const fit: BandFit = {
    labels: true,
    facts: parts.facts.map(() => true),
    search: "field",
    counts: true,
  };
  const needed = () => {
    const facts = parts.facts.reduce(
      (sum, fact, at) =>
        fit.facts[at] ? sum + (fit.labels ? fact.labelled : fact.bare) : sum,
      0,
    );
    return (
      parts.fixed +
      (fit.counts ? parts.summary : 0) +
      (fit.facts.includes(true) ? parts.separator + facts : 0) +
      (parts.search?.[fit.search] ?? 0)
    );
  };
  const ranks = parts.facts
    .flatMap(({ rank }) => (rank === null ? [] : [rank]))
    .sort((a, b) => a - b);
  const steps = [
    () => {
      fit.labels = false;
    },
    ...[...new Set(ranks)].map((rank) => () => {
      fit.facts = fit.facts.map(
        (shown, at) => shown && parts.facts[at]?.rank !== rank,
      );
    }),
    () => {
      fit.search = "icon";
    },
    () => {
      fit.counts = false;
    },
  ];
  for (const step of steps) {
    if (available === null || needed() <= available) break;
    step();
  }
  return fit;
}
