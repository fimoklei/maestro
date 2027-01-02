import type { PullRequestRef } from "@maestro/core";
import { ArrowUpRight } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { Button } from "./button";
import { DialogGroupHeading } from "./dialog-group-heading";
import { DIALOG_LIST, DialogRow } from "./dialog-row";
import { Icon } from "./icon";
import { MachineValue } from "./machine-value";
import {
  Notice,
  type NoticeContent,
  type Problem,
  problemNotice,
} from "./notice";
import { type Copy, plainText } from "./phrase";
import { PhraseText } from "./phrase-text";
import { PullRequestLinkList } from "./pull-request-link";
import type { StatusFamily } from "./status-family";

type ProblemTone = Problem["tone"];
type CalmTone = Exclude<StatusFamily, "unknown" | ProblemTone>;

type ReportItem = {
  name: Copy;
  machineName?: boolean;
  /** What the change does, as the Harness's Change column states it, such as `Addition`. */
  change?: string;
  /** A GitHub page this row's reader opens next, such as a compare page. */
  compare?: { label: string; url: string };
  /** This row's own way out, where the reader has one. */
  action?: ReportRowAction;
};

type ProblemRow = ReportItem & {
  problem: Problem | "in-bar";
  version?: never;
  pullRequest?: never;
};

type CalmRow = ReportItem & {
  problem?: never;
  version?: string;
  /** The pull request this row opened or updated. */
  pullRequest?: PullRequestRef;
};

export type ReportRowAction = {
  label: string;
  accessibleName?: string;
  onClick: () => void;
  /** `busy`: this action runs; `locked`: another one does. */
  status?: "busy" | "locked";
};

type GroupBase = {
  label: string;
  /** One sentence for the whole group, such as its next step, after its rows. */
  note?: string;
};

type ProblemGroup = GroupBase & {
  tone: ProblemTone;
  landed: false;
  rows: readonly ProblemRow[];
};

type CalmGroup = GroupBase & {
  tone: CalmTone;
  landed: boolean;
  rows: readonly CalmRow[];
};

export type ReportGroup = ProblemGroup | CalmGroup;

// Worst first: the reader meets what needs them before what went well.
const ORDER: ReportGroup["tone"][] = ["failed", "attention", "neutral", "good"];

type RowName = Pick<ReportItem, "name" | "machineName">;

type DrawnRow = Omit<CalmRow, "name" | "machineName" | "problem"> & {
  names: readonly RowName[];
  problem: Problem | null;
};

type Form = {
  bar: NoticeContent | null;
  groups: readonly { group: ReportGroup; rows: readonly DrawnRow[] }[];
};

const isProblemGroup = (group: ReportGroup): group is ProblemGroup =>
  group.tone === "failed" || group.tone === "attention";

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
      rows: !isProblemGroup(group)
        ? group.rows.map(({ name, machineName, ...row }) => ({
            ...row,
            names: [{ name, machineName }],
            problem: null,
          }))
        : cause === null
          ? mergedRows(group.rows)
          : group.rows.map(({ name, machineName }) => ({
              names: [{ name, machineName }],
              problem: null,
            })),
    })),
  };
}

function onlyCause(groups: readonly ReportGroup[]): Problem | null {
  if (groups.some((group) => group.landed && group.rows.length > 0)) {
    return null;
  }
  const tried = groups.filter(isProblemGroup).flatMap((group) => group.rows);
  const cause = tried[0]?.problem;
  return cause !== undefined &&
    cause !== "in-bar" &&
    tried.every((row) => !hasOwnWayOut(row) && sameProblem(row.problem, cause))
    ? cause
    : null;
}

const hasOwnWayOut = (row: ProblemRow): boolean =>
  row.action !== undefined || row.compare !== undefined;

const wordsOf = ({ tone, label, message, detail, wholeRun }: Problem) =>
  JSON.stringify([
    tone,
    label,
    plainText(message),
    detail === undefined ? null : plainText(detail),
    wholeRun ?? null,
  ]);

const sameProblem = (one: ProblemRow["problem"], other: Problem): boolean =>
  one !== "in-bar" && wordsOf(one) === wordsOf(other);

function mergedRows(rows: readonly ProblemRow[]): DrawnRow[] {
  const merged = new Map<string, DrawnRow>();
  rows.forEach((row, index) => {
    const { name, machineName, ...parts } = row;
    const named = { name, machineName };
    const problem = row.problem === "in-bar" ? null : row.problem;
    const key =
      problem === null || hasOwnWayOut(row) ? String(index) : wordsOf(problem);
    const same = merged.get(key);
    merged.set(
      key,
      same === undefined
        ? { ...parts, names: [named], problem }
        : { names: [...same.names, named], problem },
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
      {form.bar === null ? null : (
        <div className="min-w-0 px-dialog pt-cell">
          <Notice trigger="user-action" notice={form.bar} />
        </div>
      )}
      {lead}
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
  const count = group.rows.length;
  const causeOnGroup = rows.every(
    ({ problem }) => problem === null || problem.label === group.label,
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
      <ul className={DIALOG_LIST}>
        {rows.map((row) => (
          <DialogRow
            key={row.names.map(({ name }) => plainText(name)).join()}
            lead={null}
            name={<Names of={row.names} />}
            trailing={
              <>
                {row.version === undefined ? null : (
                  <span className="text-gray-11 text-meta">{row.version}</span>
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
            problem={
              row.problem === null
                ? null
                : {
                    notice: row.problem,
                    trigger: "silent-answer",
                    id: undefined,
                    causeOnGroup,
                  }
            }
            under={null}
            consent={[]}
            tone="neutral"
          />
        ))}
      </ul>
      {group.note === undefined ? null : (
        <p className="m-0 px-dialog py-inline font-ui text-gray-11 text-meta">
          {group.note}
        </p>
      )}
    </section>
  );
}

function Names({ of }: { of: readonly RowName[] }) {
  return of.map(({ name, machineName }, index) => (
    <Fragment key={plainText(name)}>
      {index === 0 ? null : ", "}
      {machineName ? (
        <MachineValue>{plainText(name)}</MachineValue>
      ) : (
        <PhraseText copy={name} />
      )}
    </Fragment>
  ));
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
function CompareLink({ compare }: { compare?: ReportItem["compare"] }) {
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
      aria-label={action.accessibleName}
      busy={action.status === "busy"}
      aria-disabled={action.status !== undefined || undefined}
      onClick={action.status === undefined ? action.onClick : undefined}
    >
      {action.label}
    </Button>
  );
}
