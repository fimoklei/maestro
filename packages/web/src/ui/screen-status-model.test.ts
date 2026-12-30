import { describe, expect, it } from "vitest";
import { ACTIONS, doneSentence, loadedText, loadingText } from "./busy-copy";
import { plainText } from "./phrase";
import {
  initialStatus,
  nextStatus,
  type RowsInView,
  regionText,
  type StatusEvent,
} from "./screen-status-model";
import type { WriteResult } from "./use-write-action";

const SCREEN = "Harness";
const everyRow: RowsInView = { inView: () => true, inTable: () => true };
const noRow: RowsInView = { inView: () => false, inTable: () => false };

function run(events: readonly StatusEvent[], rows: RowsInView = everyRow) {
  let state = initialStatus({
    screen: SCREEN,
    reading: false,
    summaryKey: null,
  });
  const toasts: string[] = [];
  const opened: string[] = [];
  for (const event of events) {
    state = nextStatus(state, event, rows);
    toasts.push(...state.toasts.map(plainText));
    if (state.opened !== null) opened.push(state.opened);
  }
  return { text: regionText(state), toasts, opened, state };
}

const proposed = doneSentence("propose", "lint-rules");
const PROPOSED: WriteResult = { sentence: proposed, rows: ["lint-rules"] };
const busy: StatusEvent = { type: "reported", text: ACTIONS.propose.busy };
const landed: StatusEvent = { type: "write-landed", result: PROPOSED };
const started: StatusEvent = { type: "read-started" };
const read: StatusEvent = {
  type: "read-landed",
  notice: false,
  rowsRead: true,
  summary: null,
};
const failed: StatusEvent = { ...read, notice: true, rowsRead: false };
const shown: StatusEvent = { type: "skeleton-shown" };
const hidden: StatusEvent = { type: "skeleton-hidden" };
const shownRows: StatusEvent = { type: "rows-shown" };

describe("the screen status", () => {
  it("says a write's done sentence once a fast read after it lands", () => {
    const after = run([busy, started, landed]);
    expect(after.text).toBe(ACTIONS.propose.busy);

    expect(run([busy, started, landed, read]).text).toBe(plainText(proposed));
  });

  it("says a write's done sentence, not the loaded sentence, after a read slow enough for the skeleton", () => {
    const loading = run([busy, started, landed, shown]);
    expect(loading.text).toBe(loadingText(SCREEN));

    const done = run([busy, started, landed, shown, read, hidden]);
    expect(done.text).toBe(plainText(proposed));
    expect(done.toasts).toEqual([]);
  });

  it("holds a write until the skeleton leaves, even when the read landed", () => {
    expect(run([busy, started, landed, shown, read]).text).toBe(
      loadingText(SCREEN),
    );
  });

  it("raises a toast for a write whose rows are out of view, and leaves the region silent", () => {
    const after = run([busy, started, landed, read], noRow);

    expect(after.toasts).toEqual([plainText(proposed)]);
    expect(after.text).toBe("");
  });

  it("raises a toast for a write whose read failed", () => {
    const after = run([busy, started, landed, failed]);

    expect(after.toasts).toEqual([plainText(proposed)]);
    expect(after.text).toBe("");
  });

  it("holds a write until the screen shows its rows, when no read runs", () => {
    expect(run([busy, landed]).text).toBe(ACTIONS.propose.busy);
    expect(run([busy, landed, shownRows]).text).toBe(plainText(proposed));
  });

  it("keeps holding a write while a read runs, whatever the screen shows", () => {
    expect(run([busy, landed, started, shownRows]).text).toBe(
      ACTIONS.propose.busy,
    );
  });

  it("drops a said write once Re-read is pressed", () => {
    expect(
      run([busy, landed, shownRows, { type: "reread-pressed" }]).text,
    ).toBe(loadingText(SCREEN));
  });

  it("drops a said write once a newer read shows its skeleton", () => {
    expect(run([busy, landed, shownRows, started, shown]).text).toBe(
      loadingText(SCREEN),
    );
  });

  it("says nothing more than its notice for a failed slow read", () => {
    expect(run([started, shown, failed, hidden]).text).toBe("");
  });

  it("says the screen loaded after a slow read", () => {
    expect(run([started, shown, read, hidden]).text).toBe(loadedText(SCREEN));
  });

  it("says a write's busy label over the read", () => {
    expect(run([started, shown, read, hidden, busy]).text).toBe(
      ACTIONS.propose.busy,
    );
  });

  it("stays silent after a write clears, never repeating an old read", () => {
    const cleared = run([
      started,
      shown,
      read,
      hidden,
      busy,
      { type: "reported", text: "" },
    ]);
    expect(cleared.text).toBe("");
  });

  it("opens the last landed write that opens a row still in the table", () => {
    const opening: WriteResult = {
      ...PROPOSED,
      opens: true,
      rows: ["lint-rules"],
    };
    expect(
      run([busy, started, { type: "write-landed", result: opening }, read])
        .opened,
    ).toEqual(["lint-rules"]);
  });

  it("counts an opened row as in view, so its write is said, not toasted", () => {
    const opening: WriteResult = {
      ...PROPOSED,
      opens: true,
      rows: ["lint-rules"],
    };
    const after = run(
      [started, { type: "write-landed", result: opening }, read],
      {
        inView: () => false,
        inTable: () => true,
      },
    );
    expect(after.text).toBe(plainText(proposed));
    expect(after.toasts).toEqual([]);
  });

  it("settles the rows of the writes it says", () => {
    expect(run([started, landed, read]).state.settled).toEqual({
      rows: ["lint-rules"],
      cue: 1,
    });
  });

  it("says the summary after a read that moved it", () => {
    const summarised = (key: string): StatusEvent => ({
      ...read,
      summary: { key, text: `counts ${key}` },
    });
    expect(
      run([started, summarised("1 0"), started, summarised("1 0")]).text,
    ).toBe("");
    expect(
      run([started, summarised("1 0"), started, summarised("0 1")]).text,
    ).toBe("counts 0 1");
  });

  it("says the summary while a pressed read's skeleton stands, then the loaded sentence", () => {
    const summarised = (key: string): StatusEvent => ({
      ...read,
      summary: { key, text: `counts ${key}` },
    });
    const pressed: StatusEvent = { type: "reread-pressed" };
    expect(
      run([started, summarised("1 0"), pressed, started, summarised("0 1")])
        .text,
    ).toBe("counts 0 1");
    expect(
      run([
        started,
        summarised("1 0"),
        pressed,
        started,
        summarised("0 1"),
        hidden,
      ]).text,
    ).toBe(loadedText(SCREEN));
  });

  it("says a write over the summary its read moved", () => {
    const moved: StatusEvent = {
      ...read,
      summary: { key: "0 1", text: "counts" },
    };
    const first: StatusEvent = {
      ...read,
      summary: { key: "1 0", text: "counts" },
    };
    expect(run([started, first, busy, started, landed, moved]).text).toBe(
      plainText(proposed),
    );
  });

  it("counts a pressed re-read's arrival, and a first read's, but not a background read's", () => {
    const first = initialStatus({
      screen: SCREEN,
      reading: true,
      summaryKey: null,
    });
    const arrived = [shown, read, hidden].reduce(
      (state, event) => nextStatus(state, event, everyRow),
      first,
    );
    expect(arrived.arrival).toBe(1);
    const background = [started, shown, read, hidden].reduce(
      (state, event) => nextStatus(state, event, everyRow),
      arrived,
    );
    expect(background.arrival).toBe(1);
    const pressed = [
      { type: "reread-pressed" } as const,
      started,
      read,
      hidden,
    ].reduce(
      (state, event: StatusEvent) => nextStatus(state, event, everyRow),
      background,
    );
    expect(pressed.arrival).toBe(2);
  });

  it("says a read answers a press only from the press until the next read nobody pressed", () => {
    const press: StatusEvent = { type: "reread-pressed" };

    expect(run([started, failed]).state.pressed).toBe(false);
    const pressed = [press, started, failed, hidden];
    expect(run(pressed).state.pressed).toBe(true);
    expect(run([...pressed, started]).state.pressed).toBe(false);
  });
});
