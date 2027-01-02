export type ScopeReading = {
  label: string;
  state: "reading" | "unknown" | "read";
  names: readonly string[];
};

export type DuplicateCopy = { key: string; name: string; places: string[] };

export type DuplicateCheck = {
  duplicates: DuplicateCopy[];
  unchecked: string[];
};

export function scopeReading(
  label: string,
  read: {
    data?: { primitives: readonly { name: string }[] } | undefined;
    isError: boolean;
    isFetching: boolean;
  },
): ScopeReading {
  const settled = read.data !== undefined && !read.isError;
  return {
    label,
    state: settled
      ? "read"
      : read.isError && !read.isFetching
        ? "unknown"
        : "reading",
    names: settled ? (read.data?.primitives ?? []).map(({ name }) => name) : [],
  };
}

export function duplicateCheck({
  names,
  onTarget,
  otherScope,
}: {
  names: readonly string[];
  onTarget: readonly string[];
  otherScope: readonly ScopeReading[];
}): DuplicateCheck {
  const newOnTarget = names.filter((name) => !onTarget.includes(name));
  if (newOnTarget.length === 0) return { duplicates: [], unchecked: [] };
  return {
    duplicates: newOnTarget.flatMap((name) => {
      const places = otherScope
        .filter((place) => place.names.includes(name))
        .map((place) => place.label);
      return places.length === 0
        ? []
        : [{ key: JSON.stringify([name, ...places]), name, places }];
    }),
    unchecked: otherScope
      .filter((place) => place.state === "unknown")
      .map((place) => place.label),
  };
}

export function splitByDuplicate(
  toDeploy: readonly string[],
  duplicates: readonly DuplicateCopy[],
  kept: ReadonlySet<string>,
): { plain: string[]; sent: string[]; leftOut: string[] } {
  const keyOf = new Map(duplicates.map(({ name, key }) => [name, key]));
  const isLeftOut = (name: string) => {
    const key = keyOf.get(name);
    return key !== undefined && !kept.has(key);
  };
  return {
    plain: toDeploy.filter((name) => !keyOf.has(name)),
    sent: toDeploy.filter((name) => !isLeftOut(name)),
    leftOut: toDeploy.filter(isLeftOut),
  };
}
