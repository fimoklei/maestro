import { nameOf } from "../filesystem/path-form";

export type UnreadableEntry = { virtualPath: string | null };

export function unreadableCovers(
  unreadable: readonly UnreadableEntry[],
  name: string,
): boolean {
  return unreadable.some(
    (entry) => entry.virtualPath === null || nameOf(entry.virtualPath) === name,
  );
}
