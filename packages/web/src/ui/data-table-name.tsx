import { cn } from "./cn";
import { MarkedText } from "./marked-text";
import type { MatchRanges } from "./search-rows";
import { ShortenedText } from "./shortened-text";
import { STATUS_TOKENS } from "./status-family";
import type { StatusReading } from "./status-reading";

/** A row's name on one line, after a finding's glyph; the tooltip shows it whole once it is shortened. */
export function DataTableName({
  name,
  mark,
  marked,
}: {
  name: string;
  /** Null: no finding. */
  mark: StatusReading | null;
  marked: MatchRanges | null;
}) {
  const shown = (
    <ShortenedText
      text={name}
      className={marked === null ? "font-medium text-gray-12" : "text-gray-11"}
    >
      {marked === null ? null : <MarkedText {...marked} />}
    </ShortenedText>
  );
  if (mark === null) return shown;
  return (
    <span className="flex min-w-0 items-center gap-tight">
      <span
        role="img"
        aria-label={mark.word}
        className={cn("flex-none", STATUS_TOKENS[mark.family].mark)}
      >
        {mark.glyph}
      </span>
      {shown}
    </span>
  );
}
