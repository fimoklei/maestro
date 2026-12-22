import { type ReactNode, useRef } from "react";
import { BandAge } from "./band-age";
import { BandFact, type BandFactProps } from "./band-fact";
import { BandMeasure } from "./band-measure";
import { BAND_PART } from "./band-parts";
import { BandStatus } from "./band-status";
import { type BandSummaryInput, bandSummary } from "./band-summary";
import { cn } from "./cn";
import { fitBand } from "./fit-band";
import { SearchBox } from "./search-box";
import { Separator } from "./separator";
import { useBandWidths } from "./use-band-widths";
import { useNow } from "./use-now";
import { useWidthRem } from "./use-width-rem";

type BandFactItem = Omit<BandFactProps, "labelHidden"> & {
  /** Rank 1 leaves first; null never leaves. */
  rank: 1 | 2 | 3 | null;
};

/** Band 2's search, first on the right. */
type BandSearch = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

/** Band 2: the summary, the facts in order, then the read age; an optional search on the right. */
export type Band = {
  summary: BandSummaryInput;
  facts: readonly BandFactItem[];
  search?: BandSearch;
  writing: boolean;
};

const rootFontPx = () =>
  parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/** Band 2: summary, facts and read age on the left; the search, then the screen's controls, on the right. */
export function BandRow({
  band,
  children,
}: {
  band: Band | undefined;
  /** The controls, after the search. */
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The band's own width, not the window's: the sidebar takes its share.
  const width = useWidthRem(ref, (element) => element);
  const now = useNow();
  const summary = band === undefined ? null : bandSummary(band.summary, now);
  const family = summary?.family ?? null;
  const copied = summary !== null && width !== null;
  const widths = useBandWidths(ref, copied);
  const fit =
    widths === null || width === null
      ? null
      : fitBand(widths, width * rootFontPx());
  const facts = (band?.facts ?? []).filter((_, at) => fit?.facts[at] ?? true);
  return (
    // One tree with or without a band, so Re-read keeps its focus.
    <div
      ref={ref}
      data-band-row
      className="relative flex min-w-0 flex-1 items-center gap-panel"
    >
      {summary === null ? null : (
        <>
          {family === null ? null : (
            <BandStatus
              family={family}
              word={summary.word}
              counts={summary.counts}
              countsShown={fit?.counts ?? true}
              writing={band?.writing ?? false}
              measured={false}
            />
          )}
          {facts.length === 0 ? null : (
            <>
              {family === null ? null : <Separator />}
              <dl className="m-0 flex flex-none items-center gap-panel text-row">
                {facts.map(({ rank: _rank, ...fact }) => (
                  <BandFact
                    key={fact.label}
                    {...fact}
                    labelHidden={!(fit?.labels ?? true)}
                  />
                ))}
              </dl>
            </>
          )}
          {summary.age === null ? null : (
            <>
              {family === null && facts.length === 0 ? null : <Separator />}
              <BandAge age={summary.age} />
            </>
          )}
        </>
      )}
      {band?.search === undefined ? null : (
        <SearchBox
          className="ml-auto"
          label={band.search.label}
          value={band.search.value}
          onChange={band.search.onChange}
          compact={fit?.search === "icon"}
        />
      )}
      <div
        data-measure={BAND_PART.controls}
        className={cn(
          "flex flex-none items-center gap-inline",
          band?.search === undefined && "ml-auto",
        )}
      >
        {children}
      </div>
      {copied ? (
        <BandMeasure
          summary={summary}
          facts={band?.facts ?? []}
          searchLabel={band?.search?.label ?? null}
        />
      ) : null}
    </div>
  );
}
