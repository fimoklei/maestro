import Fuse from "fuse.js";

export type Searchable = {
  name: string;
  description: string;
  category?: string | null;
};

export type MatchRanges = {
  text: string;
  ranges: [start: number, end: number][];
};

export type SearchHit<T> = {
  row: T;
  marked: {
    name: MatchRanges | null;
    description: MatchRanges | null;
    category: MatchRanges | null;
  };
};

export type SearchedField = keyof SearchHit<Searchable>["marked"];

const SEARCHED_FIELDS: SearchedField[] = ["name", "description", "category"];

const FIELD_WEIGHT: Record<SearchedField, number> = {
  name: 3,
  category: 2,
  description: 1,
};

const SNIPPET_AFTER = 20;
const WORDS_BEFORE_MATCH = 3;
const ELLIPSIS = "…";

function snippet(marked: MatchRanges): MatchRanges {
  const first = Math.min(...marked.ranges.map(([start]) => start));
  if (first <= SNIPPET_AFTER) return marked;
  const wordStarts = [...marked.text.slice(0, first).matchAll(/\S+/g)].map(
    (word) => word.index,
  );
  const cut = wordStarts.at(-WORDS_BEFORE_MATCH) ?? wordStarts.at(-1) ?? 0;
  if (cut === 0) return marked;
  const shift = ELLIPSIS.length - cut;
  return {
    text: ELLIPSIS + marked.text.slice(cut),
    ranges: marked.ranges.map(([start, end]) => [start + shift, end + shift]),
  };
}

export function searchRows<T extends Searchable>(
  rows: T[],
  query: string,
): SearchHit<T>[] | null {
  const text = query.trim();
  if (text === "") return null;
  const fuse = new Fuse(rows, {
    keys: SEARCHED_FIELDS.map((field) => ({
      name: field,
      weight: FIELD_WEIGHT[field],
    })),
    useTokenSearch: true,
    tokenMatch: "all",
    ignoreLocation: true,
    threshold: 0.2,
    includeMatches: true,
  });
  const hits = fuse.search(text).map(({ item, matches = [] }) => {
    const markedIn = (field: SearchedField): MatchRanges | null => {
      const match = matches.find((found) => found.key === field);
      if (match?.value === undefined) return null;
      return {
        text: match.value,
        ranges: match.indices.map(([start, last]): [number, number] => [
          start,
          last + 1,
        ]),
      };
    };
    const descriptionMarked = markedIn("description");
    return {
      row: item,
      marked: {
        name: markedIn("name"),
        description:
          descriptionMarked === null ? null : snippet(descriptionMarked),
        category: markedIn("category"),
      },
    };
  });
  const words = wordsOf(text);
  const rank = (hit: SearchHit<T>): number[] => {
    const name = wordsOf(hit.row.name).join(" ");
    const exact = SEARCHED_FIELDS.every((field) =>
      matchedExactly(hit.marked[field], words),
    );
    return [
      hit.marked.name === null ? 1 : 0,
      exact ? 0 : 1,
      name.startsWith(words.join(" ")) ? 0 : 1,
    ];
  };
  const ranked = hits.map((hit) => ({ hit, rank: rank(hit) }));
  return ranked
    .sort((a, b) => {
      const step = a.rank.findIndex((value, at) => value !== b.rank[at]);
      return step === -1 ? 0 : (a.rank[step] ?? 0) - (b.rank[step] ?? 0);
    })
    .map(({ hit }) => hit);
}

const matchedExactly = (marked: MatchRanges | null, words: string[]): boolean =>
  marked === null ||
  marked.ranges.every(([start, end]) => {
    const matched = marked.text.slice(start, end).toLowerCase();
    return words.some((word) => matched.includes(word));
  });

export const shownRows = <T>(
  rows: T[],
  search: SearchHit<T>[] | null,
  shown: (row: T) => boolean,
): T[] => (search?.map((hit) => hit.row) ?? rows).filter(shown);

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[\s-]+/)
    .filter((word) => word !== "");
