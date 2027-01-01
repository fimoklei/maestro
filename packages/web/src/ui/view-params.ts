export const ALL_VALUE = "all";

const STATUS = "status";
const GROUP = "group";
const HIDE = "hide";

export type ViewDefaults = {
  oneOf: readonly {
    param: string;
    options: readonly string[];
    initial: string;
  }[];
  statuses: readonly string[];
  groupings: readonly string[];
  grouping: string;
  columns: readonly string[];
  hidden: readonly string[];
};

export type ViewState = {
  picks: ReadonlyMap<string, string>;
  statuses: ReadonlySet<string>;
  grouping: string;
  hidden: ReadonlySet<string>;
};

const LIST = ",";

const listOf = (value: string, known: readonly string[]) =>
  new Set(value.split(LIST).filter((each) => known.includes(each)));

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  a.size === b.size && [...a].every((each) => b.has(each));

const pickOf = (
  value: string | null,
  { options, initial }: ViewDefaults["oneOf"][number],
) => {
  const picked = value ?? initial;
  return picked === ALL_VALUE || options.includes(picked) ? picked : ALL_VALUE;
};

export function readView(
  params: URLSearchParams,
  defaults: ViewDefaults,
): ViewState {
  const grouping = params.get(GROUP);
  const hidden = params.get(HIDE);
  return {
    picks: new Map(
      defaults.oneOf.map((filter) => [
        filter.param,
        pickOf(params.get(filter.param), filter),
      ]),
    ),
    statuses: listOf(params.get(STATUS) ?? "", defaults.statuses),
    grouping:
      grouping !== null && defaults.groupings.includes(grouping)
        ? grouping
        : defaults.grouping,
    hidden:
      hidden === null
        ? new Set(defaults.hidden)
        : listOf(hidden, defaults.columns),
  };
}

export function writeView(
  params: URLSearchParams,
  next: ViewState,
  defaults: ViewDefaults,
): URLSearchParams {
  const written = new URLSearchParams(params);
  const put = (key: string, value: string | null) => {
    if (value === null) written.delete(key);
    else written.set(key, value);
  };
  for (const filter of defaults.oneOf) {
    if (filter.options.length === 0) continue;
    const value = pickOf(next.picks.get(filter.param) ?? null, filter);
    put(filter.param, value === pickOf(null, filter) ? null : value);
  }
  const statuses = [...next.statuses].filter((word) =>
    defaults.statuses.includes(word),
  );
  put(STATUS, statuses.length === 0 ? null : statuses.join(LIST));
  put(
    GROUP,
    next.grouping === defaults.grouping ||
      !defaults.groupings.includes(next.grouping)
      ? null
      : next.grouping,
  );
  const hidden = new Set(
    [...next.hidden].filter((column) => defaults.columns.includes(column)),
  );
  put(
    HIDE,
    sameSet(hidden, new Set(defaults.hidden)) ? null : [...hidden].join(LIST),
  );
  return written;
}
