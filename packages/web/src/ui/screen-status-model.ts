import { loadedText, loadingText } from "./busy-copy";
import { type Phrase, plainText } from "./phrase";
import type { WriteResult } from "./use-write-action";

export type ReadSummary = { key: string; text: string };

export type SettledRows = { rows: readonly string[]; cue: number };

export type StatusEvent =
  | { type: "read-started" }
  | {
      type: "read-landed";
      notice: boolean;
      rowsRead: boolean;
      summary: ReadSummary | null;
    }
  | { type: "skeleton-shown" }
  | { type: "skeleton-hidden" }
  | { type: "reread-pressed" }
  | { type: "reported"; text: string }
  | { type: "write-landed"; result: WriteResult }
  | { type: "rows-shown" };

export type RowsInView = {
  inView: (row: string) => boolean;
  inTable: (row: string) => boolean;
};

export type ScreenStatusState = {
  screen: string;
  reading: boolean;
  skeleton: boolean;
  asked: boolean;
  pressed: boolean;
  notice: boolean;
  rowsRead: boolean;
  summaryKey: string | null;
  readText: string;
  writeText: string | null;
  held: readonly WriteResult[];
  arrival: number | null;
  settled: SettledRows | null;
  toasts: readonly Phrase[];
  opened: string | null;
};

export const regionText = (state: ScreenStatusState): string =>
  state.writeText ?? state.readText;

export function initialStatus({
  screen,
  reading,
  summaryKey,
}: {
  screen: string;
  reading: boolean;
  summaryKey: string | null;
}): ScreenStatusState {
  return {
    screen,
    reading,
    skeleton: false,
    asked: reading,
    pressed: false,
    notice: false,
    rowsRead: true,
    summaryKey,
    readText: "",
    writeText: null,
    held: [],
    arrival: null,
    settled: null,
    toasts: [],
    opened: null,
  };
}

export function nextStatus(
  previous: ScreenStatusState,
  event: StatusEvent,
  rows: RowsInView,
): ScreenStatusState {
  const state = { ...previous, toasts: [], opened: null };
  switch (event.type) {
    case "read-started":
      return {
        ...state,
        reading: true,
        pressed: state.pressed && state.asked,
      };
    case "read-landed": {
      const landed = {
        ...state,
        reading: false,
        notice: event.notice,
        rowsRead: event.rowsRead,
        summaryKey: event.summary?.key ?? state.summaryKey,
      };
      const moved =
        event.summary !== null &&
        state.summaryKey !== null &&
        state.summaryKey !== event.summary.key;
      const said =
        moved && landed.held.length === 0
          ? { ...landed, writeText: event.summary?.text ?? null }
          : landed;
      if (said.skeleton) return said;
      const quiet = { ...said, asked: false };
      return quiet.held.length > 0 ? sayHeldWrites(quiet, rows) : quiet;
    }
    case "skeleton-shown":
      return showSkeleton(state);
    case "skeleton-hidden": {
      const hidden = {
        ...state,
        skeleton: false,
        asked: false,
        arrival: state.asked ? (state.arrival ?? 0) + 1 : state.arrival,
        readText: state.notice ? "" : loadedText(state.screen),
        writeText: null,
      };
      return hidden.held.length > 0 && !hidden.reading
        ? sayHeldWrites(hidden, rows)
        : hidden;
    }
    case "reread-pressed":
      return { ...showSkeleton(state), asked: true, pressed: true };
    case "reported":
      return { ...state, writeText: event.text };
    case "write-landed":
      return { ...state, held: [...state.held, event.result] };
    case "rows-shown":
      return state.reading || state.skeleton || state.held.length === 0
        ? state
        : sayHeldWrites(state, rows);
  }
}

function showSkeleton(state: ScreenStatusState): ScreenStatusState {
  return {
    ...state,
    skeleton: true,
    readText: loadingText(state.screen),
    writeText: null,
  };
}

function sayHeldWrites(
  state: ScreenStatusState,
  { inView, inTable }: RowsInView,
): ScreenStatusState {
  const opened = state.rowsRead
    ? state.held.filter(opens).findLast(({ rows }) => inTable(rows[0]))
    : undefined;
  const shown = state.held.filter(
    (result) =>
      state.rowsRead &&
      "rows" in result &&
      result.rows.length > 0 &&
      result.rows.every((row) => inView(row) || result === opened),
  );
  const rows = shown.flatMap((result) => ("rows" in result ? result.rows : []));
  return {
    ...state,
    held: [],
    writeText: shown.map((result) => plainText(result.sentence)).join(" "),
    toasts: state.held
      .filter((result) => !shown.includes(result))
      .map((result) => result.sentence),
    opened: opened?.rows[0] ?? null,
    settled:
      rows.length > 0
        ? { rows, cue: (state.settled?.cue ?? 0) + 1 }
        : state.settled,
  };
}

const opens = (
  result: WriteResult,
): result is Extract<WriteResult, { opens: true }> => "opens" in result;
