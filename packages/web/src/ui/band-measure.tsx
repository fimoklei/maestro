import { BandAge } from "./band-age";
import { BandFact, type BandFactProps } from "./band-fact";
import { BAND_PART } from "./band-parts";
import { BandStatus } from "./band-status";
import type { BandSummaryReading } from "./band-summary";
import { SearchBox } from "./search-box";
import { Separator } from "./separator";

const PART_CLASS = "flex flex-none";

export function BandMeasure({
  summary,
  facts,
  searchLabel,
}: {
  summary: BandSummaryReading;
  facts: readonly (Omit<BandFactProps, "labelHidden"> & {
    rank: number | null;
  })[];
  searchLabel: string | null;
}) {
  const { family, word, counts, age } = summary;
  return (
    <div
      aria-hidden="true"
      inert
      className="invisible absolute top-0 left-0 size-0 overflow-hidden"
    >
      <div data-band-copy className="flex w-max items-center gap-panel">
        {family === null
          ? null
          : [false, true].map((countsShown) => (
              <div
                key={String(countsShown)}
                data-measure={countsShown ? BAND_PART.status : BAND_PART.dot}
                className={PART_CLASS}
              >
                <BandStatus
                  family={family}
                  word={word}
                  counts={counts}
                  countsShown={countsShown}
                  writing={false}
                  measured
                />
              </div>
            ))}
        <div data-measure={BAND_PART.separator} className={PART_CLASS}>
          <Separator />
        </div>
        {facts.map(({ rank, ...fact }) =>
          [false, true].map((labelHidden) => (
            <dl
              key={`${fact.label} ${labelHidden}`}
              data-measure={
                labelHidden ? BAND_PART.factBare : BAND_PART.factLabelled
              }
              data-fact={fact.label}
              data-rank={rank ?? undefined}
              className="m-0 flex flex-none text-row"
            >
              <BandFact {...fact} labelHidden={labelHidden} />
            </dl>
          )),
        )}
        {age === null ? null : (
          <div data-measure={BAND_PART.age} className={PART_CLASS}>
            <BandAge age={age} />
          </div>
        )}
        {searchLabel === null
          ? null
          : [false, true].map((compact) => (
              <div
                key={String(compact)}
                data-measure={
                  compact ? BAND_PART.searchIcon : BAND_PART.searchField
                }
                className={PART_CLASS}
              >
                <SearchBox
                  className=""
                  label={searchLabel}
                  value=""
                  onChange={() => {}}
                  compact={compact}
                />
              </div>
            ))}
      </div>
    </div>
  );
}
