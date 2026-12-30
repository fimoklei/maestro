import {
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { NoticeContent, ReadTrigger } from "./notice";
import {
  initialStatus,
  nextStatus,
  type ReadSummary,
  type RowsInView,
  regionText,
  type SettledRows,
  type StatusEvent,
} from "./screen-status-model";
import { StatusRegion } from "./status-region";
import { showSuccess } from "./toast";
import { HOLD_MS, SHOW_AFTER_MS } from "./use-read-skeleton";
import type { WriteResult } from "./use-write-action";

const NO_ROWS: RowsInView = { inView: () => false, inTable: () => false };

export type ScreenStatus = {
  /** Skeleton rows stand in for the data. */
  skeleton: boolean;
  /** The reader pressed Re-read: the skeleton at once, an earlier write's sentence dropped. */
  press: () => void;
  /** Into the one status region: a busy label, a done sentence, or "" for silence. */
  report: (write: string) => void;
  settle: (result: WriteResult) => void;
  announcement: string;
  readTrigger: ReadTrigger;
  arrival: number | null;
  settled: SettledRows | null;
};

export type TableRows = {
  readFailed: boolean;
  summary: ReadSummary | null;
  inView: RefObject<(row: string) => boolean>;
  inTable: RefObject<(row: string) => boolean>;
  open: (id: string) => void;
};

export function useScreenStatus({
  name,
  reading,
  notice,
  table,
}: {
  /** The screen name, as the announcements say it. */
  name: string;
  /** A read is running, shown or not. */
  reading: boolean;
  /** The failed read's notice, which speaks for itself. */
  notice: NoticeContent | null;
  table: TableRows | null;
}): ScreenStatus {
  const [status, setStatus] = useState(() =>
    initialStatus({
      screen: name,
      reading,
      summaryKey: table?.summary?.key ?? null,
    }),
  );
  const current = useRef(status);
  const latest = useRef({ notice, table });
  latest.current = { notice, table };
  const shownAt = useRef(0);

  const dispatch = useCallback((event: StatusEvent) => {
    const rows = latest.current.table;
    const next = nextStatus(
      current.current,
      event,
      rows === null
        ? NO_ROWS
        : {
            inView: (row) => rows.inView.current(row),
            inTable: (row) => rows.inTable.current(row),
          },
    );
    current.current = next;
    setStatus(next);
    if (next.opened !== null) rows?.open(next.opened);
    for (const sentence of next.toasts) showSuccess(sentence);
  }, []);

  const showSkeleton = useCallback(
    (event: StatusEvent) => {
      shownAt.current = Date.now();
      dispatch(event);
    },
    [dispatch],
  );

  useEffect(() => {
    if (reading !== current.current.reading) {
      const { notice, table } = latest.current;
      dispatch(
        reading
          ? { type: "read-started" }
          : {
              type: "read-landed",
              notice: notice !== null,
              rowsRead: !(table?.readFailed ?? false),
              summary: table?.summary ?? null,
            },
      );
    } else if (!reading && status.held.length > 0) {
      dispatch({ type: "rows-shown" });
    }
    if (reading && !status.skeleton) {
      const timer = setTimeout(
        () => showSkeleton({ type: "skeleton-shown" }),
        SHOW_AFTER_MS,
      );
      return () => clearTimeout(timer);
    }
    if (!reading && status.skeleton) {
      const hide = () => dispatch({ type: "skeleton-hidden" });
      const remaining = shownAt.current + HOLD_MS - Date.now();
      if (remaining <= 0) {
        hide();
        return;
      }
      const timer = setTimeout(hide, remaining);
      return () => clearTimeout(timer);
    }
  }, [reading, status.skeleton, status.held.length, dispatch, showSkeleton]);

  return {
    skeleton: status.skeleton,
    press: useCallback(
      () => showSkeleton({ type: "reread-pressed" }),
      [showSkeleton],
    ),
    report: useCallback(
      (text: string) => dispatch({ type: "reported", text }),
      [dispatch],
    ),
    settle: useCallback(
      (result: WriteResult) => dispatch({ type: "write-landed", result }),
      [dispatch],
    ),
    announcement: regionText(status),
    readTrigger: status.pressed ? "reread" : "load",
    arrival: status.arrival,
    settled: status.settled,
  };
}

/** The screen's one status region, mounted before its content changes. */
export function ScreenStatusRegion({ status }: { status: ScreenStatus }) {
  return <StatusRegion>{status.announcement}</StatusRegion>;
}
