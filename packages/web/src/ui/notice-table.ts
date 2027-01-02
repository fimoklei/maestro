import { HttpError } from "../api/http";
import type {
  NoticeAction,
  NoticeContent,
  NoticeCopy,
  NoticeLevel,
} from "./notice";
import type { Copy } from "./phrase";

// A row carries its own sentence: the server sends only the code and status.
// A warning is written at its call site, never in a table.
type TableRow<TMessage extends Copy | null> = {
  level: Exclude<NoticeLevel, "warning">;
  label: string;
  message: TMessage;
  // A call site that knows more replaces it; the two are never both shown.
  detail?: Copy;
};

export type NoticeTable<
  TCode extends string,
  TMessage extends Copy | null = Copy,
> = Record<TCode, TableRow<TMessage>>;

export type NoticeExtras = { action?: NoticeAction; detail?: Copy };

/** The server's own notice for a request that never matched the route's shape. */
export function requestShapeNotice(error: unknown): NoticeContent | null {
  if (!(error instanceof HttpError) || error.code !== "invalid-body") {
    return null;
  }
  // Never show the body's `detail`: it is for developers (#1749).
  return {
    level: "error",
    label: "Maestro couldn't start the action",
    message: error.message,
  };
}

export function noticeFromTable<
  TCode extends string,
  TMessage extends Copy | null = Copy,
>(
  table: NoticeTable<TCode, TMessage>,
  error: unknown,
  /** The caller's own words for a failure no row in its table covers. */
  fallback: NoticeCopy,
  extras: NoticeExtras = {},
): (Omit<NoticeContent, "message"> & { message: TMessage | Copy }) | null {
  if (!error) {
    return null;
  }
  const requestShape = requestShapeNotice(error);
  if (requestShape) {
    return requestShape;
  }
  const row =
    error instanceof HttpError
      ? // Indexed by any code; an unknown one reads undefined.
        (table as Record<string, TableRow<TMessage> | undefined>)[
          error.code ?? ""
        ]
      : undefined;
  // The error's own text never reaches the screen, so neither does apm prose.
  const chosen = row ?? { level: "error" as const, ...fallback };
  return {
    level: chosen.level,
    label: chosen.label,
    message: chosen.message,
    ...extras,
    // Explicit rather than spread: a call site passing `detail: undefined`
    // would otherwise erase the row's own.
    detail: extras.detail ?? chosen.detail,
  };
}
