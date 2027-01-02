import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { ACTIONS, type ActionKey } from "./busy-copy";
import { Button } from "./button";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import { motionMark, useMotionCue } from "./motion";
import { type Copy, plainText } from "./phrase";
import { PhraseText } from "./phrase-text";
import {
  STATUS_TOKENS,
  type StatusFamily,
  WARNING_GLYPH,
} from "./status-family";

// The one block every warning, error and confirmation is stated in (#465).

export type NoticeLevel = "info" | "success" | "warning" | "error";

export type NoticeAction = {
  label: string;
  onClick: () => void;
  /** Its write is running: picks the busy label from `busy-copy`. */
  busy?: ActionKey;
  /** The pane's one primary action, where its notice names the next step. */
  primary?: boolean;
};

/** A notice's words, without the level its render site picks. */
export type NoticeCopy = {
  label: string;
  message: Copy;
  /** Why this happened, or the alternative recovery; never a second problem. */
  detail?: Copy;
  wholeRun?: string;
  answer?: object;
};

export type NoticeWords = Omit<NoticeCopy, "message"> & {
  message: Copy | null;
};

export type Problem = NoticeCopy & {
  tone: Extract<StatusFamily, "failed" | "attention">;
  items?: never;
  action?: never;
};

type NoticeBase = NoticeCopy & {
  /** One line each, listed under the message, such as the checks a skill failed. */
  items?: readonly Copy[];
};

// A warning may omit its action where the reader can continue without one.
export type NoticeContent = NoticeBase & {
  level: NoticeLevel;
  action?: NoticeAction;
};

export type ShownNotice = Omit<NoticeContent, "message"> &
  Pick<NoticeWords, "message">;

const shownAnswers = new WeakSet<object>();

const EARLIER_ANSWER = {};
shownAnswers.add(EARLIER_ANSWER);

export const answering = <T extends NoticeWords | null>(
  notice: T,
  answer: unknown,
): T =>
  notice !== null && typeof answer === "object" && answer !== null
    ? { ...notice, answer }
    : notice;

export const answeredEarlier = <T extends NoticeWords>(notice: T): T =>
  answering(notice, EARLIER_ANSWER);

const PROBLEM_LEVELS: Record<Problem["tone"], NoticeLevel> = {
  failed: "error",
  attention: "warning",
};

export const problemNotice = ({ tone, ...copy }: Problem): NoticeContent => ({
  level: PROBLEM_LEVELS[tone],
  ...copy,
});

export type ReadTrigger = "load" | "reread";

type NoticeTrigger = ReadTrigger | "user-action";

export type RowTrigger = "silent" | "silent-answer";

const ANSWERS: Record<NoticeTrigger | RowTrigger, boolean> = {
  load: false,
  reread: true,
  "user-action": true,
  silent: false,
  "silent-answer": true,
};

type NoticeBaseProps = {
  notice: ShownNotice | null;
  /** For a form field's aria-describedby. */
  id?: string;
  headingHeardOnly?: boolean;
};

// Only the outcome of the reader's own action, stated in the panel, can be
// dismissed: a notice raised on load states a condition that is still true.
export type NoticeProps = NoticeBaseProps &
  (
    | {
        trigger: NoticeTrigger;
        /** `inline` inside a table row: no panel; a rule on its left carries the level. */
        variant?: "block" | "inline";
        onDismiss?: never;
      }
    | {
        trigger: "user-action";
        variant?: "block";
        /** Renders a close control; the caller clears the outcome it states. */
        onDismiss: () => void;
      }
    | {
        trigger: RowTrigger;
        notice: ShownNotice;
        variant: "inline";
        onDismiss?: never;
      }
  );

const FAMILIES: Record<NoticeLevel, StatusFamily> = {
  info: "neutral",
  success: "good",
  warning: "attention",
  error: "failed",
};

// A notice states its status in words; info needs no mark beside them.
const glyphs: Record<NoticeLevel, string | null> = {
  info: null,
  success: STATUS_TOKENS.good.glyph,
  warning: WARNING_GLYPH,
  error: STATUS_TOKENS.failed.glyph,
};

function useNoticeIn(
  label: string | null,
  answers: boolean,
  answer: object | undefined,
): boolean {
  const [standing, setStanding] = useState<string | null>(null);
  const [cue, setCue] = useState<number | null>(null);
  const [moving, setMoving] = useState(false);
  if (label !== standing) {
    setStanding(label);
    const seen = answer !== undefined && shownAnswers.has(answer);
    const moves = label !== null && answers && !seen;
    setMoving(moves);
    if (moves) setCue((cue ?? 0) + 1);
  }
  useEffect(() => {
    if (answers && answer !== undefined) shownAnswers.add(answer);
  }, [answers, answer]);
  return useMotionCue("notice-in", cue) && moving && answers;
}

export function Notice({
  trigger,
  notice,
  variant = "block",
  id,
  headingHeardOnly = false,
  onDismiss,
}: NoticeProps) {
  const refusal = notice?.level === "warning" || notice?.level === "error";
  const entering = useNoticeIn(
    notice?.label ?? null,
    refusal && ANSWERS[trigger],
    notice?.answer,
  );
  if (notice === null) {
    // The region outlives its content: one that appears together with its own
    // text is announced unreliably. sr-only takes it out of flow, so an empty
    // region costs its column no flex gap; aria-live keeps it announceable.
    return <div id={id} aria-live="polite" className="sr-only" />;
  }

  const { level, label, message, detail, wholeRun, items, action } = notice;
  const silent = trigger === "silent" || trigger === "silent-answer";
  const assertive = refusal && trigger === "user-action";
  const glyph = glyphs[level];
  const tokens = STATUS_TOKENS[FAMILIES[level]];
  const shownWholeRun = variant === "inline" ? undefined : wholeRun;

  return (
    <div
      id={id}
      // The only place the "alert" role may be written (#465).
      role={silent ? undefined : assertive ? "alert" : "status"}
      {...(entering ? motionMark("notice-in") : {})}
      className={
        variant === "inline"
          ? `flex gap-inline border-l pl-cell ${tokens.edge}`
          : `flex gap-inline rounded-control border p-cell ${tokens.edge} ${tokens.fill}`
      }
    >
      {glyph === null ? null : (
        <span
          aria-hidden="true"
          className={`font-mono text-meta ${tokens.mark}`}
        >
          {glyph}
        </span>
      )}
      {/* A path or command in the copy has no break point of its own. */}
      <div className="flex min-w-0 flex-col gap-tight wrap-anywhere">
        <span
          className={
            headingHeardOnly
              ? "sr-only"
              : `font-semibold font-ui text-meta ${tokens.ink}`
          }
        >
          {label}
        </span>
        {message === null && shownWholeRun === undefined ? null : (
          <span className="font-ui text-gray-12 text-meta">
            {shownWholeRun}
            {message === null || shownWholeRun === undefined ? null : " "}
            {message === null ? null : <PhraseText copy={message} />}
          </span>
        )}
        {items === undefined || items.length === 0 ? null : (
          <ul className="m-0 flex list-none flex-col gap-tight p-0">
            {items.map((item) => (
              <li
                key={plainText(item)}
                className="font-ui text-gray-12 text-meta"
              >
                <PhraseText copy={item} />
              </li>
            ))}
          </ul>
        )}
        {detail === undefined ? null : (
          <span className="font-ui text-meta text-gray-11">
            <PhraseText copy={detail} />
          </span>
        )}
        {action === undefined ? null : (
          <Button
            variant={action.primary ? "primary" : "quiet"}
            size="sm"
            // Button is whitespace-nowrap; a warning's action label states the
            // cost in a sentence, and that pushed the notice 12px out of the
            // 291px detail pane (#615).
            className="self-start whitespace-normal text-left"
            busy={action.busy !== undefined}
            onClick={action.onClick}
          >
            {action.busy === undefined
              ? action.label
              : ACTIONS[action.busy].busy}
          </Button>
        )}
      </div>
      {onDismiss === undefined ? null : (
        <IconButton
          label={`Close ${label}`}
          variant="ghost"
          className="ml-auto flex-none"
          data-notice-close=""
          onClick={onDismiss}
        >
          <Icon of={X} />
        </IconButton>
      )}
    </div>
  );
}
