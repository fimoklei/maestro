export function fixturesToCommit(
  result: unknown,
  knownNames: readonly string[],
): string[];

export function marksToWrite(
  result: unknown,
  knownNames: readonly string[],
): Map<string, string>;
