export const BAND_PART = {
  dot: "dot",
  status: "status",
  separator: "separator",
  factLabelled: "fact-labelled",
  factBare: "fact-bare",
  age: "age",
  searchField: "search-field",
  searchIcon: "search-icon",
  controls: "controls",
} as const;

export type BandPart = (typeof BAND_PART)[keyof typeof BAND_PART];
