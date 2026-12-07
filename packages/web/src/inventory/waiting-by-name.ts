import type {
  HarnessPrimitiveType,
  HarnessState,
  WaitingChange,
} from "@maestro/core";

export const waitingByName = (
  state: HarnessState | undefined,
  type: HarnessPrimitiveType,
): ReadonlyMap<string, WaitingChange> =>
  new Map(
    (state?.waiting ?? [])
      .filter((waiting) => waiting.type === type)
      .map((waiting) => [waiting.name, waiting]),
  );
