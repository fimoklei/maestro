import Fuse from "fuse.js";

export type Searchable = {
  name: string;
  description: string;
  category?: string | null;
};

type MarkedText = {
  text: string;
  ranges: [start: number, end: number][];
};

export type SearchHit<T> = {
  row: T;
  marked: {
    name: MarkedText | null;
    description: MarkedText | null;
    category: MarkedText | null;
  };
};

type SearchedField = keyof SearchHit<Searchable>["marked"];

const SEARCHED_FIELDS: SearchedField[] = ["name", "description", "category"];

const FIELD_WEIGHT: Record<SearchedField, number> = {
  name: 3,
  category: 2,
  description: 1,
};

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
    const markedIn = (field: SearchedField): MarkedText | null => {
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
    return {
      row: item,
      marked: {
        name: markedIn("name"),
        description: markedIn("description"),
        category: markedIn("category"),
      },
    };
  });
  const words = wordsOf(text);
  const rank = (hit: SearchHit<T>): number[] => {
    const name = wordsOf(hit.row.name).join(" ");
    const fields = SEARCHED_FIELDS.map((field) =>
      wordsOf(hit.row[field] ?? "").join(" "),
    );
    return [
      hit.marked.name === null ? 1 : 0,
      words.every((word) => fields.some((field) => field.includes(word)))
        ? 0
        : 1,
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

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[\s-]+/)
    .filter((word) => word !== "");
