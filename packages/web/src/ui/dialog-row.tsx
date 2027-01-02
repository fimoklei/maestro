import type { ReactNode } from "react";
import { cn } from "./cn";
import { Consent, type ConsentOffer } from "./consent";
import { Notice, type Problem, problemNotice, type RowTrigger } from "./notice";
import { LIST_TOKENS, type StatusFamily } from "./status-family";

export const DIALOG_LIST =
  "m-0 flex min-w-0 list-none flex-col divide-y divide-divider p-0";

export type RowProblem = {
  notice: Problem;
  trigger: RowTrigger;
  id: string | undefined;
  causeOnGroup?: boolean;
};

export function DialogRow({
  id,
  lead,
  name,
  trailing,
  problem,
  under,
  consent,
  tone,
}: {
  id?: string;
  lead: ReactNode;
  name: ReactNode;
  trailing: ReactNode;
  problem: RowProblem | null;
  under: ReactNode;
  consent: readonly ConsentOffer[];
  tone: Exclude<StatusFamily, "failed">;
}) {
  const indent = lead !== null && "pl-control-row";
  return (
    <li
      id={id}
      className={cn(
        "flex min-w-0 flex-col",
        problem?.notice.tone !== tone && LIST_TOKENS[tone].fill,
      )}
    >
      <div
        className={cn(
          "flex min-h-dialog-row min-w-0 flex-col justify-center gap-y-tight px-dialog pt-tight",
          problem === null ? "pb-tight" : "pb-inline",
        )}
      >
        <div className="flex min-w-0 items-center gap-x-inline">
          {lead}
          <span className="min-w-0 flex-1 font-medium font-ui text-gray-12 text-row wrap-break-word">
            {name}
          </span>
          {trailing}
        </div>
        {problem === null ? null : (
          <div className={cn(indent)}>
            <Notice
              id={problem.id}
              trigger={problem.trigger}
              variant="inline"
              notice={problemNotice(problem.notice)}
              headingHeardOnly={problem.causeOnGroup}
            />
          </div>
        )}
        {under === null ? null : <div className={cn(indent)}>{under}</div>}
      </div>
      {consent.map((held, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the consents keep their order
        <Consent key={index} consent={held} frame="row" />
      ))}
    </li>
  );
}
