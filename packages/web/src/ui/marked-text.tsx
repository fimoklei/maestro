import type { MatchRanges } from "./search-rows";

const READS_ON_IN_ONE_WORD = { display: "inline" } as const;

export function MarkedText({ text, ranges }: MatchRanges) {
  const parts: { text: string; marked: boolean; start: number }[] = [];
  let at = 0;
  for (const [start, end] of [...ranges].sort(([a], [b]) => a - b)) {
    if (end <= at) continue;
    const from = Math.max(start, at);
    if (from > at)
      parts.push({ text: text.slice(at, from), marked: false, start: at });
    parts.push({ text: text.slice(from, end), marked: true, start: from });
    at = end;
  }
  if (at < text.length)
    parts.push({ text: text.slice(at), marked: false, start: at });
  return (
    <>
      {parts.map((part) =>
        part.marked ? (
          <b
            key={part.start}
            data-search-match
            style={READS_ON_IN_ONE_WORD}
            className="font-medium text-gray-12"
          >
            {part.text}
          </b>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
