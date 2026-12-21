import type { ReactNode } from "react";
import { BandAge } from "./band-age";
import { BandFact, type BandFactProps } from "./band-fact";
import { BandStatus } from "./band-status";
import type { BandSummaryReading } from "./band-summary";
import { SearchBox } from "./search-box";
import { Separator } from "./separator";

const Part = ({ name, children }: { name: string; children: ReactNode }) => (
  <div data-measure={name} className="flex flex-none">
    {children}
  </div>
);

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
              <Part
                key={String(countsShown)}
                name={countsShown ? "status" : "dot"}
              >
                <BandStatus
                  family={family}
                  word={word}
                  counts={counts}
                  countsShown={countsShown}
                  writing={false}
                  measured
                />
              </Part>
            ))}
        <Part name="separator">
          <Separator />
        </Part>
        {facts.map(({ rank, ...fact }) =>
          [false, true].map((labelHidden) => (
            <dl
              key={`${fact.label} ${labelHidden}`}
              data-measure={labelHidden ? "fact-bare" : "fact-labelled"}
              data-fact={fact.label}
              data-rank={rank ?? undefined}
              className="m-0 flex flex-none text-row"
            >
              <BandFact {...fact} labelHidden={labelHidden} />
            </dl>
          )),
        )}
        {age === null ? null : (
          <Part name="age">
            <BandAge age={age} />
          </Part>
        )}
        {searchLabel === null
          ? null
          : [false, true].map((compact) => (
              <Part
                key={String(compact)}
                name={compact ? "search-icon" : "search-field"}
              >
                <SearchBox
                  className=""
                  label={searchLabel}
                  value=""
                  onChange={() => {}}
                  compact={compact}
                />
              </Part>
            ))}
      </div>
    </div>
  );
}
