import { ChevronDown, ChevronRight } from "lucide-react";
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
import { FOCUS_RING } from "./focus-ring";
import { Icon } from "./icon";
import { MachineValue } from "./machine-value";
import { LIST_TOKENS, STATUS_TOKENS, type StatusFamily } from "./status-family";

// A dialog's rows grouped by status family: a checklist, or a read-only
// preflight in the same heading and row style. A failed group holds what
// cannot run. A read-only list may add fixed right-hand slots; its groups fold.

type GroupedListRow = {
  /** What the checked set holds for this row. */
  key: string;
  name: string;
  /** The name is a path or another machine value, set in mono. */
  machineName?: boolean;
  /** A row the action leaves alone, such as a folder it does not write. */
  muted?: boolean;
  /** The full text a shortened name stands for, on hover; keeps the name on one line. */
  title?: string;
  value?: string;
  /** Its cost or reason, after the name. */
  sentence?: ReactNode;
  /** One 24px control that sets a value of this row only, at the row's end; never drawn in a refused group. */
  control?: ReactNode;
  /** A choice the row asks the reader to make, such as a radio group, under the row. */
  choice?: ReactNode;
  /** The row's own reading where it differs from its group's. */
  tone?: StatusFamily;
  /** For a dialog that reads the row out with its question. */
  id?: string;
};

export type GroupedListGroup = {
  tone: StatusFamily;
  /** The group's name with its count; null where the dialog already names it. */
  legend: string | null;
  rows: readonly GroupedListRow[];
  /** One sentence for the whole group, such as its next step. */
  note?: string;
  /** For a dialog that reads the group out with its question. */
  id?: string;
};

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
};

type SlottedGroup = {
  tone: StatusFamily;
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
              checklist={props.checklist}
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
        <legend className="flex h-row w-full items-end px-dialog pb-tight">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen(!open)}
            className={cn(
              "-ml-tight inline-flex min-h-6 cursor-pointer items-center gap-tight rounded-control pr-tight font-medium font-ui text-gray-11 text-meta hover:bg-gray-4",
              FOCUS_RING,
            )}
          >
            <Icon of={open ? ChevronDown : ChevronRight} />
            {group.legend}
          </button>
        </legend>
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
              under={null}
              consent={null}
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
          />
        )}
        {group.note === undefined ? null : (
          <p className="m-0 px-dialog pb-tight font-ui text-gray-11 text-meta">
            {group.note}
          </p>
        )}
        <ul className={DIALOG_LIST}>
          {group.rows.map((row, index) => {
            const tone = row.tone ?? group.tone;
            const marked = row.tone !== undefined && row.tone !== group.tone;
            const boxId = `${id}-box-${index}`;
            const sentenceId = `${id}-sentence-${index}`;
            const lead =
              checklist !== null ? (
                <input
                  ref={
                    takesFocus && index === 0 ? checklist.firstBox : undefined
                  }
                  id={boxId}
                  type="checkbox"
                  aria-describedby={
                    row.sentence === undefined ? undefined : sentenceId
                  }
                  {...(refused
                    ? {
                        "aria-disabled": "true" as const,
                        className: "size-4 cursor-not-allowed opacity-50",
                        checked: false,
                        readOnly: true,
                        onClick: (event: MouseEvent) => event.preventDefault(),
                      }
                    : {
                        className:
                          "size-4 shrink-0 cursor-pointer accent-gray-12",
                        checked: checklist.checked.has(row.key),
                        disabled: checklist.isRunning,
                        onChange: () => checklist.onToggle(row.key),
                      })}
                />
              ) : marked ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "font-mono text-meta",
                    STATUS_TOKENS[tone].mark,
                  )}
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
              row.control === undefined || refused ? null : (
                <span className="ml-auto flex h-6 flex-none items-center">
                  {row.control}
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
                        "m-0 min-w-[40%] flex-1 text-right font-ui text-meta wrap-anywhere",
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
                under={row.choice ?? null}
                consent={null}
                tone={tone}
              />
            );
          })}
        </ul>
      </fieldset>
    </div>
  );
}
