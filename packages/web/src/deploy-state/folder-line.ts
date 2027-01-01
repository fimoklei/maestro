import { UP_TO_DATE } from "../inventory/skill-status";
import type { StatusReading } from "../ui/status-reading";
import { copiesDifferNote, folderCountsLine } from "./deploy-state-copy";
import type { FolderCounts } from "./global-skill-readings";
import { NOT_UPDATED } from "./target-status";

export type FolderLine =
  | { kind: "no-row" }
  | { kind: "reading" }
  | { kind: "text"; text: string; muted: boolean };

type FolderFacts =
  | { written: true; word: StatusReading | null; counts: FolderCounts }
  | { written: false; tool: string; differing: number };

export function folderLine(
  folder: FolderFacts,
  global: StatusReading | null,
): FolderLine {
  if (!folder.written) {
    return folder.differing > 0 && global?.word === NOT_UPDATED.word
      ? {
          kind: "text",
          text: copiesDifferNote(folder.tool, folder.differing),
          muted: false,
        }
      : { kind: "no-row" };
  }
  const counts = folderCountsLine(folder.counts);
  if (counts !== null) return { kind: "text", text: counts, muted: false };
  if (folder.word === null) return { kind: "reading" };
  return {
    kind: "text",
    text: folder.word.word,
    muted: folder.word.word === UP_TO_DATE.word,
  };
}
