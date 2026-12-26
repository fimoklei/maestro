import type { PullRequestRef } from "@maestro/core";
import { ArrowUpRight } from "lucide-react";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { Button } from "./button";
import { DialogGroupHeading } from "./dialog-group-heading";
import { DialogRow } from "./dialog-row";
import { Icon } from "./icon";
import {
  Notice,
  type NoticeContent,
  type NoticeCopy,
  type Problem,
  problemNotice,
} from "./notice";
import { type Copy, plainText } from "./phrase";
import { PhraseText } from "./phrase-text";
import { PullRequestLinkList } from "./pull-request-link";
import type { StatusFamily } from "./status-family";
import { StepRunList } from "./step-run-list";

type ReportTone = Exclude<StatusFamily, "unknown">;

type ReportItem = {
  name: string;
  /** What the change does, as the Harness's Change column states it, such as `Addition`. */
  change?: string;
  /** The pull request this row opened or updated. */
  pullRequest?: PullRequestRef;
  /** A GitHub page this row's reader opens next, such as a compare page. */
  compare?: { label: string; url: string };
  /** This row's own way out, where the reader has one. */
  action?: ReportRowAction;
};

type ProblemRow = ReportItem & {
  problem: Problem;
  detail?: never;
  notice?: never;
  count?: never;
  step?: never;
};

type PlainRow = ReportItem & {
  problem?: never;
  /** Why this row reads the way it does, in one or two short sentences. */
  detail?: Copy | ReactElement;
  /** A refusal or failure, stated as the same notice a single action shows. */
  notice?: NoticeCopy;
  /** How many primitives the row stands for, where one reason hit several. */
  count?: number;
  step?: string;
};

type ReportRow = ProblemRow | PlainRow;

export type ReportRowAction = {
  label: string;
  onClick: () => void;
  /** `busy`: this action runs; `locked`: another one does. */
  status?: "busy" | "locked";
};

export type ReportGroup = {
  tone: ReportTone;
  label: string;
  /** One sentence for the whole group, such as its next step, after its rows. */
  note?: string;
  landed: boolean;
  rows: readonly ReportRow[];
};

// Worst first: the reader meets what needs them before what went well.
const ORDER: ReportTone[] = ["failed", "attention", "neutral", "good"];

const UNDER: Record<ReportTone, boolean> = {
  failed: true,
  attention: true,
  neutral: false,
  good: false,
};

type Form = {
  bar: NoticeContent | null;
  groups: readonly { group: ReportGroup; rows: readonly DrawnRow[] }[];
};

type DrawnRow = { row: ReportRow; names: readonly string[] };

function reportForm(input: {
  bar: NoticeContent | null;
  groups: readonly ReportGroup[];
  stoppedHalfway: boolean;
}): Form {
  const { bar, groups, stoppedHalfway } = input;
  const cause = bar === null && !stoppedHalfway ? onlyCause(groups) : null;
  return {
    bar: cause === null ? bar : problemNotice(cause),
    groups: groups.map((group) => ({
      group,
      rows: cause === null ? mergedRows(group.rows) : namesOnly(group.rows),
    })),
  };
}

function onlyCause(groups: readonly ReportGroup[]): Problem | null {
  if (groups.some((group) => group.landed && group.rows.length > 0)) {
    return null;
  }
  const tried = groups
    .filter((group) => UNDER[group.tone])
    .flatMap((group) => group.rows);
  const cause = tried[0]?.problem;
  return cause !== undefined &&
    tried.every((row) => !hasOwnWayOut(row) && sameProblem(row.problem, cause))
    ? cause
    : null;
}

const hasOwnWayOut = (row: ReportRow): boolean =>
  row.action !== undefined ||
  row.compare !== undefined ||
  row.pullRequest !== undefined;

const wordsOf = ({ tone, label, message, detail, wholeRun }: Problem) =>
  JSON.stringify([
    tone,
    label,
    plainText(message),
    detail === undefined ? null : plainText(detail),
    wholeRun ?? null,
  ]);

const sameProblem = (one: Problem | undefined, other: Problem): boolean =>
  one !== undefined && wordsOf(one) === wordsOf(other);

const drawnAsIs = (row: ReportRow): DrawnRow => ({ row, names: [row.name] });

const namesOnly = (rows: readonly ReportRow[]): DrawnRow[] =>
  rows.map((row) =>
    drawnAsIs(row.problem === undefined ? row : { name: row.name }),
  );

function mergedRows(rows: readonly ReportRow[]): DrawnRow[] {
  const merged = new Map<string, DrawnRow>();
  rows.forEach((row, index) => {
    const mergeable = row.problem !== undefined && !hasOwnWayOut(row);
    const key = mergeable ? wordsOf(row.problem) : String(index);
    const same = merged.get(key);
    merged.set(
      key,
      same === undefined || row.problem === undefined
        ? drawnAsIs(row)
        : {
            row: { name: same.row.name, problem: row.problem },
            names: [...same.names, row.name],
          },
    );
  });
  return [...merged.values()];
}

export function Report({
  bar,
  lead,
  groups,
  stoppedHalfway,
}: {
  bar: NoticeContent | null;
  lead: ReactNode;
  groups: readonly ReportGroup[];
  stoppedHalfway: boolean;
}) {
  const form = reportForm({ bar, groups, stoppedHalfway });
  const drawn = ORDER.flatMap((tone) =>
    form.groups.filter(
      ({ group, rows }) => group.tone === tone && rows.length > 0,
    ),
  );

  return (
    <div className="flex min-w-0 flex-col">
      {form.bar === null && lead === null ? null : (
        <div className="flex min-w-0 flex-col gap-cell px-dialog pt-cell">
          {form.bar === null ? null : (
            <Notice trigger="user-action" notice={form.bar} />
          )}
          {lead}
        </div>
      )}
      {drawn.map(({ group, rows }) => (
        <Group key={group.label} group={group} rows={rows} />
      ))}
    </div>
  );
}

function Group({
  group,
  rows,
}: {
  group: ReportGroup;
  rows: readonly DrawnRow[];
}) {
  const count = group.rows.reduce((total, row) => total + (row.count ?? 1), 0);
  const under = UNDER[group.tone];
  const renderRow = ({ row, names }: DrawnRow) => (
    <DialogRow
      key={names.join()}
      lead={null}
      name={names.join(", ")}
      trailing={
        <>
          {under || row.detail === undefined ? null : (
            <span className="text-gray-11 text-meta">
              <Detail detail={row.detail} />
            </span>
          )}
          <Change change={row.change} />
          <CompareLink compare={row.compare} />
          {row.pullRequest === undefined ? null : (
            <span className="flex w-16 flex-none justify-end text-row">
              <PullRequestLinkList
                requests={[row.pullRequest]}
                focusable={true}
              />
            </span>
          )}
          <RowAction action={row.action} />
        </>
      }
      problem={row.problem ?? null}
      under={under ? <Reason row={row} /> : null}
      consent={[]}
      tone="neutral"
    />
  );
  return (
    <section
      aria-label={`${group.label} · ${count}`}
      className="flex min-w-0 flex-col"
    >
      <DialogGroupHeading
        as="h3"
        label={group.label}
        count={count}
        dot={group.tone}
        note={null}
        fold={null}
      />
      <StepRunList
        rows={rows.map((drawn) => ({ ...drawn, step: drawn.row.step }))}
        tone="neutral"
        renderRow={renderRow}
      />
      {group.note === undefined ? null : (
        <p className="m-0 px-dialog py-inline font-ui text-gray-11 text-meta">
          {group.note}
        </p>
      )}
    </section>
  );
}

function Reason({ row }: { row: ReportRow }) {
  if (row.detail === undefined && row.notice === undefined) return null;
  return (
    <span className="flex min-w-0 flex-col gap-tight font-normal font-ui text-gray-11 text-meta wrap-anywhere">
      {row.detail === undefined ? null : <Detail detail={row.detail} />}
      {row.notice === undefined ? null : (
        <>
          <span className="font-medium text-gray-12">{row.notice.label}</span>
          <span>
            <PhraseText copy={row.notice.message} />
          </span>
          {row.notice.detail === undefined ? null : (
            <span>
              <PhraseText copy={row.notice.detail} />
            </span>
          )}
        </>
      )}
    </span>
  );
}

function Detail({ detail }: { detail: Copy | ReactElement }) {
  return isValidElement(detail) ? detail : <PhraseText copy={detail} />;
}

function Change({ change }: { change?: string }) {
  return change === undefined ? null : (
    <span className="w-18 flex-none font-normal text-gray-11 text-meta">
      {change}
    </span>
  );
}

// The GitHub page a row's reader opens next, in a new tab. Slate, as the
// pull-request links are: blue 11 on a hovered row falls under 4.5:1.
function CompareLink({ compare }: { compare?: ReportRow["compare"] }) {
  return compare === undefined ? null : (
    <a
      href={compare.url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-w-0 max-w-1/2 items-center gap-tight rounded-control text-gray-12 text-meta no-underline hover:underline focus-visible:outline-2 focus-visible:outline-blue-9 focus-visible:outline-offset-2"
    >
      <span className="min-w-0">{compare.label}</span>
      <Icon of={ArrowUpRight} small />
    </a>
  );
}

function RowAction({ action }: { action?: ReportRowAction }) {
  return action === undefined ? null : (
    <Button
      variant="quiet"
      size="sm"
      className="shrink-0"
      busy={action.status === "busy"}
      aria-disabled={action.status !== undefined || undefined}
      onClick={action.status === undefined ? action.onClick : undefined}
    >
      {action.label}
    </Button>
  );
}
