import type { PullRequestRef } from "@maestro/core";
import { ArrowUpRight } from "lucide-react";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { Button } from "./button";
import { DialogGroupHeading } from "./dialog-group-heading";
import { DIALOG_LIST, DialogRow } from "./dialog-row";
import { Icon } from "./icon";
import type { NoticeCopy } from "./notice";
import type { Copy } from "./phrase";
import { PhraseText } from "./phrase-text";
import { PullRequestLinkList } from "./pull-request-link";
import type { StatusFamily } from "./status-family";

// What one action did to several primitives, worst group first, run in the
// dialog's band. The summary and the run's next step are the dialog's
// description, which the dialog announces once a Report shows.

type ReportTone = Exclude<StatusFamily, "unknown">;

type ReportRow = {
  name: string;
  /** What the change does, as the Harness's Change column states it, such as `Added`. */
  change?: string;
  /** The pull request this row opened or updated. */
  pullRequest?: PullRequestRef;
  /** A GitHub page this row's reader opens next, such as a compare page. */
  compare?: { label: string; url: string };
  /** Why this row reads the way it does, in one or two short sentences. */
  detail?: Copy | ReactElement;
  /** A refusal or failure, stated as the same notice a single action shows. */
  notice?: NoticeCopy;
  /** How many primitives the row stands for, where one reason hit several. */
  count?: number;
  /** This row's own way out, where the reader has one. */
  action?: ReportRowAction;
};

export type ReportRowAction = {
  label: string;
  onClick: () => void;
  /** `busy`: this action runs; `locked`: another one does. */
  status?: "busy" | "locked";
};

export type ReportGroup = {
  tone: ReportTone;
  /** The group's status word. The count and the family's dot are drawn beside it. */
  label: string;
  /** One sentence for the whole group, such as its next step, after its rows. */
  note?: string;
  rows: readonly ReportRow[];
};

// Worst first: the reader meets what needs them before what went well.
const ORDER: ReportTone[] = ["failed", "attention", "neutral", "good"];

// A group that needs the reader states each row's reason under its name.
const UNDER: Record<ReportTone, boolean> = {
  failed: true,
  attention: true,
  neutral: false,
  good: false,
};

export function Report({
  lead,
  groups,
}: {
  /** Drawn before the groups, such as the places written to; null for none. */
  lead: ReactNode;
  groups: readonly ReportGroup[];
}) {
  const drawn = ORDER.flatMap((tone) =>
    groups.filter((group) => group.tone === tone && group.rows.length > 0),
  );

  return (
    <div className="flex min-w-0 flex-col">
      {lead === null ? null : (
        <div className="flex min-w-0 flex-col gap-cell px-dialog pt-cell">
          {lead}
        </div>
      )}
      {drawn.map((group) => (
        <Group key={group.label} group={group} />
      ))}
    </div>
  );
}

function Group({ group }: { group: ReportGroup }) {
  const count = group.rows.reduce((total, row) => total + (row.count ?? 1), 0);
  const under = UNDER[group.tone];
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
      />
      <ul className={DIALOG_LIST}>
        {group.rows.map((row) => (
          <DialogRow
            key={row.name}
            lead={null}
            name={row.name}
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
            under={under ? <Reason row={row} /> : null}
            consent={null}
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

// A failed or attention row's reason, then its notice, under its name.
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
