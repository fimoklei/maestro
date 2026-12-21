import { X } from "lucide-react";
import type { BandSummaryReading } from "./band-summary";
import { cn } from "./cn";
import { motionMark, RollingCount, writePulseMark } from "./motion";
import { STATUS_TOKENS } from "./status-family";

export function BandStatus({
  family,
  word,
  counts,
  countsShown,
  writing,
  measured,
}: {
  family: NonNullable<BandSummaryReading["family"]>;
  word: BandSummaryReading["word"];
  counts: BandSummaryReading["counts"];
  countsShown: boolean;
  writing: boolean;
  measured: boolean;
}) {
  const figure = (count: number) =>
    measured ? count : <RollingCount value={count} />;
  return (
    <span className="flex flex-none items-center gap-inline whitespace-nowrap text-row text-gray-11">
      <span
        aria-hidden="true"
        {...writePulseMark(writing)}
        className={cn(
          "size-2 flex-none rounded-full",
          STATUS_TOKENS[family].dot,
        )}
      />
      {word === null ? null : (
        <span data-word className={cn(!countsShown && "sr-only")}>
          {word}
        </span>
      )}
      {counts.map(({ word, count, filter }) =>
        !countsShown || filter === undefined ? (
          <span key={word} data-count className={cn(!countsShown && "sr-only")}>
            {`${word} `}
            {figure(count)}
          </span>
        ) : (
          <button
            {...motionMark("press")}
            key={word}
            data-count
            type="button"
            aria-pressed={filter.pressed}
            onClick={filter.onToggle}
            className={cn(
              "flex items-center gap-tight rounded-chip border px-1.5",
              filter.pressed
                ? "border-gray-7 bg-gray-5"
                : "border-transparent bg-gray-3 hover:bg-gray-4",
            )}
          >
            <span>
              {`${word} `}
              {figure(count)}
            </span>
            {filter.pressed ? (
              <X aria-hidden="true" strokeWidth={1.5} className="size-3" />
            ) : null}
          </button>
        ),
      )}
    </span>
  );
}
