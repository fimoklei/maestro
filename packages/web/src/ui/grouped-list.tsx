import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useId,
  useState,
} from "react";
import { cn } from "./cn";
import { DialogGroupHeading } from "./dialog-group-heading";
import { DIALOG_LIST, DialogRow } from "./dialog-row";
import { MachineValue } from "./machine-value";
import type { Problem } from "./notice";
import { LIST_TOKENS, STATUS_TOKENS, type StatusFamily } from "./status-family";

type ListedTone = Exclude<StatusFamily, "failed">;

type ListedRow = {
  /** What the checked set holds for this row. */
  key: string;
  name: string;
  /** The name is a path or another machine value, set in mono. */
  machineName?: boolean;
  /** The full text a shortened name stands for, on hover; keeps the name on one line. */
  title?: string;
  /** For a dialog that reads the row out with its question. */
  id?: string;
};

export type GroupedListRow = ListedRow & {
  /** A row the action leaves alone, such as a folder it does not write. */
  muted?: boolean;
  value?: string;
  sentence?: ReactNode;
  problem?: Problem;
  control?: (describedBy: string | undefined) => ReactNode;
  /** A choice the row asks the reader to make, such as a radio group, under the row. */
  choice?: ReactNode;
  /** The row's own reading where it differs from its group's. */
  tone?: ListedTone;
};

type RefusedRow = ListedRow & {
  problem: Problem;
  muted?: never;
  value?: never;
  sentence?: never;
  control?: never;
  choice?: never;
  tone?: never;
};

type GroupBase = {
  /** The group's name with its count; null where the dialog already names it. */
  legend: string | null;
  /** For a dialog that reads the group out with its question. */
  id?: string;
  boxes?: "none";
};

export type GroupedListGroup = GroupBase &
  (
    | { tone: ListedTone; rows: readonly GroupedListRow[] }
    | { tone: "failed"; rows: readonly RefusedRow[] }
  );

type Checklist = {
  checked: ReadonlySet<string>;
  onToggle: (key: string) => void;
  isRunning: boolean;
  /** Takes the first box, for a dialog whose list arrives after it opens. */
  firstBox: RefObject<HTMLInputElement | null> | null;
};

type SlottedRow = {
  key: string;
  name: string;
  /** One cell per slot, in the slots' order. */
  slots: readonly ReactNode[];
  problem: Problem | null;
};

type SlottedGroup = {
  tone: ListedTone;
  legend: string;
  rows: readonly SlottedRow[];
  /** Starts shut, so a group the reader need not read first stays out of view. */
  folded?: boolean;
};

// Slots and folding exist only on a read-only list, so a checklist can never
// hide a checked box inside a folded group.
type ListShape =
  | {
      groups: readonly GroupedListGroup[];
      /** Null for a read-only list. */
      checklist: Checklist | null;
      slots?: never;
    }
  | {
      groups: readonly SlottedGroup[];
      checklist: null;
      /** Each right-hand slot's fixed width, in spacing steps. Its groups fold. */
      slots: readonly number[];
    };

export function GroupedList(
  props: ListShape & {
    /** Names the live region for rows that arrive after the dialog opens; null: none. */
    live: string | null;
  },
) {
  const { live } = props;
  const list =
    props.slots === undefined
      ? props.groups
          .filter((group) => group.rows.length > 0)
          .map((group, index) => (
            <Group
              // biome-ignore lint/suspicious/noArrayIndexKey: groups keep their order and a legend may be null
              key={index}
              group={group}
              checklist={group.boxes === "none" ? null : props.checklist}
              takesFocus={index === 0}
            />
          ))
      : props.groups
          .filter((group) => group.rows.length > 0)
          .map((group) => (
            <FoldingGroup
              key={group.legend}
              group={group}
              slots={props.slots}
            />
          ));
  // Named apart, or a reader hears identical regions.
  const groups = "flex min-w-0 flex-col divide-y divide-divider";
  return live === null ? (
    <div className={groups}>{list}</div>
  ) : (
    <div role="status" aria-label={live} className={groups}>
      {list}
    </div>
  );
}

function FoldingGroup({
  group,
  slots,
}: {
  group: SlottedGroup;
  slots: readonly number[];
}) {
  const [open, setOpen] = useState(!group.folded);
  const listId = useId();
  return (
    <div className="min-w-0">
      <fieldset className="m-0 flex min-w-0 flex-col border-0 p-0">
        <DialogGroupHeading
          as="legend"
          label={group.legend}
          count={null}
          dot={null}
          note={null}
          fold={{ open, controls: listId, onToggle: () => setOpen(!open) }}
        />
        <ul
          id={listId}
          hidden={!open}
          className={cn(DIALOG_LIST, !open && "hidden")}
        >
          {group.rows.map((row) => (
            <DialogRow
              key={row.key}
              lead={null}
              name={<span className="block truncate">{row.name}</span>}
              trailing={slots.map((width, slot) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its position
                  key={slot}
                  className="flex-none truncate font-normal text-gray-11 text-meta"
                  style={{ width: `calc(var(--spacing) * ${width})` }}
                >
                  {row.slots[slot]}
                </span>
              ))}
              problem={
                row.problem === null
                  ? null
                  : {
                      notice: row.problem,
                      trigger: "silent-answer",
                      id: undefined,
                    }
              }
              under={null}
              consent={[]}
              tone={group.tone}
            />
          ))}
        </ul>
      </fieldset>
    </div>
  );
}

function Group({
  group,
  checklist,
  takesFocus,
}: {
  group: GroupedListGroup;
  checklist: Checklist | null;
  takesFocus: boolean;
}) {
  const id = useId();
  // Refused, not disabled: the box stays focusable so its reason is heard.
  const refused = group.tone === "failed";
  const listedTone = group.tone === "failed" ? "neutral" : group.tone;
  const renderRow = (row: GroupedListRow | RefusedRow, index: number) => {
    const tone = row.tone ?? listedTone;
    const marked = row.tone !== undefined && row.tone !== group.tone;
    const boxId = `${id}-box-${index}`;
    const sentenceId = `${id}-sentence-${index}`;
    const problemId = `${id}-problem-${index}`;
    const describedBy = [
      ...(row.sentence === undefined ? [] : [sentenceId]),
      ...(row.problem === undefined ? [] : [problemId]),
    ].join(" ");
    const lead =
      checklist !== null ? (
        <input
          ref={takesFocus && index === 0 ? checklist.firstBox : undefined}
          id={boxId}
          type="checkbox"
          aria-describedby={describedBy === "" ? undefined : describedBy}
          {...(refused
            ? {
                "aria-disabled": "true" as const,
                className: "size-4 cursor-not-allowed opacity-50",
                checked: false,
                readOnly: true,
                onClick: (event: MouseEvent) => event.preventDefault(),
              }
            : {
                className: "size-4 shrink-0 cursor-pointer accent-gray-12",
                checked: checklist.checked.has(row.key),
                disabled: checklist.isRunning,
                onChange: () => checklist.onToggle(row.key),
              })}
        />
      ) : marked && row.problem === undefined ? (
        <span
          aria-hidden="true"
          className={cn("font-mono text-meta", STATUS_TOKENS[tone].mark)}
        >
          {LIST_TOKENS[tone].glyph}
        </span>
      ) : null;
    // A name with its full text on hover stays on one line; any other
    // wraps, since a sentence beside it keeps at least 40% of the row.
    const nameClass = cn(
      "block min-w-0 text-row",
      row.title === undefined ? "wrap-break-word" : "truncate",
      row.muted ? "text-gray-11" : "text-gray-12",
    );
    const name = row.machineName ? (
      <MachineValue>{row.name}</MachineValue>
    ) : (
      row.name
    );
    const control =
      row.control === undefined ? null : (
        <span className="ml-auto flex h-6 flex-none items-center">
          {row.control(row.problem === undefined ? undefined : problemId)}
        </span>
      );
    const trailing =
      row.sentence === undefined &&
      row.value === undefined &&
      control === null ? null : (
        <>
          {row.sentence === undefined ? null : (
            <p
              id={sentenceId}
              className={cn(
                // A path in the sentence has no break point of its own.
                "m-0 min-w-2/5 flex-1 text-right font-ui text-meta wrap-anywhere",
                LIST_TOKENS[tone].sentence,
              )}
            >
              {row.sentence}
            </p>
          )}
          {row.value === undefined ? null : (
            <span className="ml-auto break-all text-right text-gray-11 text-meta">
              <MachineValue>{row.value}</MachineValue>
            </span>
          )}
          {control}
        </>
      );
    return (
      <DialogRow
        key={row.key}
        id={row.id}
        lead={lead}
        name={
          checklist !== null ? (
            <label
              htmlFor={boxId}
              className={cn(nameClass, !refused && "cursor-pointer")}
              title={row.title}
            >
              {name}
            </label>
          ) : (
            <span className={nameClass} title={row.title}>
              {name}
            </span>
          )
        }
        trailing={trailing}
        problem={
          row.problem === undefined
            ? null
            : {
                notice: row.problem,
                trigger: refused ? "silent" : "silent-answer",
                id: problemId,
              }
        }
        under={row.choice ?? null}
        consent={[]}
        tone={tone}
      />
    );
  };
  return (
    <div className="min-w-0">
      <fieldset
        id={group.id}
        className="m-0 flex min-w-0 flex-col border-0 p-0"
      >
        {group.legend === null ? null : (
          <DialogGroupHeading
            as="legend"
            label={group.legend}
            count={null}
            dot={null}
            note={null}
            fold={null}
          />
        )}
        <ul className={DIALOG_LIST}>{group.rows.map(renderRow)}</ul>
      </fieldset>
    </div>
  );
}
