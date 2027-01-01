import * as Radix from "@radix-ui/react-dialog";
import {
  type MouseEvent,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
} from "react";
import { ACTIONS, type ActionKey } from "./busy-copy";
import { Button } from "./button";
import { cn } from "./cn";
import { CANCEL, CLOSE } from "./dialog-copy";
import { placeFocus } from "./focus-origin";
import { GatedButton } from "./gated-button";
import { MachineValue } from "./machine-value";
import { motionMark } from "./motion";
import { Notice, type NoticeContent } from "./notice";
import { ScreenFocusContext } from "./screen-focus";
import { ScrollRegion } from "./scroll-region";

// Radix owns the portal, focus trap, focus return and scroll lock (#997); this
// module owns the frame, and derives the rest from the phase and the action.

// The leave control a destructive dialog opens its focus on.
const CANCEL_MARK = "data-dialog-cancel";

type DialogAction = {
  label: string;
  /** Picks the busy label from `busy-copy`. */
  verb: ActionKey;
  /** `danger` is a destructive dialog: danger button, focus opens on Cancel. */
  tone: "primary" | "danger";
  /** The sentence its tooltip gives for why it cannot run yet; `null` when it can. */
  unavailable: string | null;
  onRun: () => void;
};

type DialogAgain = { label: string; onRun: () => void };

export type DialogRun =
  | { phase: "idle" | "running" | "outcome"; action: DialogAction }
  | {
      phase: "idle" | "outcome";
      /** No footer action, as once an outcome is shown. */
      action: null;
    }
  | { phase: "outcome"; action: null; again: DialogAgain }
  | { phase: "running-in-body"; action: null; busyLabel: string };

/** Builds a dialog's run from where its write starts, whether it runs, and whether an outcome shows. */
export function dialogRun({
  source,
  running,
  outcome,
}: {
  /** The footer action; a body control, by its busy label; or none, when nothing can run. */
  source: DialogAction | { bodyBusyLabel: string } | null;
  running: boolean;
  outcome: boolean | DialogAgain;
}): DialogRun {
  const settled = outcome === false ? "idle" : "outcome";
  if (source !== null && "onRun" in source) {
    return { phase: running ? "running" : settled, action: source };
  }
  if (source !== null && running) {
    return {
      phase: "running-in-body",
      action: null,
      busyLabel: source.bodyBusyLabel,
    };
  }
  if (typeof outcome === "object") {
    return { phase: "outcome", action: null, again: outcome };
  }
  return { phase: settled, action: null };
}

// The cockpit's Select is a combobox button; the native select
// Radix hides beside it for form submits is skipped.
const FIELDS =
  "input:not([disabled]):not([hidden]), textarea:not([disabled]), select:not([disabled]):not([aria-hidden]), [role=combobox]:not([disabled])";

function landFocus(panel: HTMLElement | null, danger: boolean) {
  const landing = panel?.querySelector<HTMLElement>(
    danger ? `[${CANCEL_MARK}]` : FIELDS,
  );
  // Opened by mouse, Cancel would otherwise take focus unseen.
  placeFocus(landing ?? panel, { focusVisible: danger });
}

export type DialogProps = DialogRun & {
  /** Names in the title are set in Geist. */
  title: string;
  /** The one mono part, appended to the title. */
  version: string | null;
  announce: boolean;
  /** Stated directly above the footer. */
  failure: NoticeContent | null;
  description: ReactNode;
  fieldsChanged: boolean;
  onClose: () => void;
  children: ReactNode;
  band: ReactNode;
  below: ReactNode;
};

export function Dialog({
  title,
  version,
  announce,
  failure,
  description,
  fieldsChanged,
  onClose,
  children,
  band,
  below,
  ...run
}: DialogProps) {
  const { phase, action } = run;
  const running = phase === "running" || phase === "running-in-body";
  const leave = phase === "outcome" || failure !== null ? CLOSE : CANCEL;
  const lone =
    action === null &&
    failure?.action === undefined &&
    (phase === "outcome" || failure !== null);
  const danger = action?.tone === "danger";
  // One primary per view: a failure's own action takes it.
  const variant = danger
    ? "danger"
    : failure?.action === undefined
      ? "primary"
      : "quiet";
  const failureId = useId();
  const descriptionId = useId();
  const bodyless = children === null && band === null && below === null;
  const bandLast = below === null && failure === null;
  const hasDescription = description !== null && description !== undefined;
  const describedBy =
    bodyless && failure !== null
      ? failureId
      : hasDescription
        ? descriptionId
        : undefined;
  const busyLabel =
    run.phase === "running-in-body"
      ? run.busyLabel
      : run.phase === "running"
        ? ACTIONS[run.action.verb].busy
        : null;

  // Below a long body a new failure would sit out of view; focus stays put.
  const failureRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (failure !== null)
      failureRef.current?.scrollIntoView({ block: "nearest" });
  }, [failure]);

  const panelRef = useRef<HTMLDivElement>(null);
  const again = "again" in run ? run.again : null;
  const goingAgain = useRef(false);
  useEffect(() => {
    if (phase === "outcome" || !goingAgain.current) return;
    goingAgain.current = false;
    landFocus(panelRef.current, danger);
  }, [phase, danger]);
  const screenFocus = useContext(ScreenFocusContext);
  // Radix returns focus to its own Trigger, which these dialogs never use.
  const openerRef = useRef<Element | null>(
    typeof document === "undefined" ? null : document.activeElement,
  );

  return (
    <Radix.Root
      open
      onOpenChange={(open) => {
        if (!open && !running) onClose();
      }}
    >
      <Radix.Portal>
        <Radix.Overlay
          {...motionMark("dialog-enter")}
          className="fixed inset-0 z-50 bg-backdrop"
        >
          <ScrollRegion className="h-full">
            <Radix.Content
              ref={panelRef}
              data-dialog-panel=""
              aria-modal="true"
              aria-label={version === null ? title : `${title} ${version}`}
              aria-describedby={describedBy}
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                landFocus(panelRef.current, danger);
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                // A close that sent the reader on — a pane that took focus — keeps
                // them there; only a lost focus goes back to the opener.
                const active = document.activeElement;
                const lost =
                  active === null ||
                  active === document.body ||
                  panelRef.current?.contains(active) === true;
                if (!lost) return;
                // An opener that left with its row, or never stood (a ⋮ item that
                // opened a pane and this dialog), leaves it to the screen.
                const opener = openerRef.current;
                if (
                  opener instanceof HTMLElement &&
                  opener !== document.body &&
                  opener.isConnected
                ) {
                  placeFocus(opener);
                } else {
                  screenFocus?.();
                }
              }}
              onEscapeKeyDown={(event) => {
                // An open menu in the body, such as the category menu, takes
                // Escape for itself; the dialog stays.
                const target = event.target;
                if (
                  target instanceof Element &&
                  target.closest('[role="combobox"][aria-expanded="true"]')
                ) {
                  event.preventDefault();
                }
              }}
              onInteractOutside={(event) => {
                // A click outside must not discard typed work.
                if (running || fieldsChanged) event.preventDefault();
              }}
              className={cn(
                "mx-auto mt-24 mb-panel flex max-h-[calc(100vh-7rem)] w-[calc(100%-2rem)] max-w-dialog-frame flex-col overflow-hidden rounded-float border border-gray-7 bg-gray-1 shadow-float outline-none",
                "short-window:mt-panel short-window:max-h-none",
              )}
            >
              <div
                className={cn(
                  "flex shrink-0 flex-col gap-inline px-dialog pt-dialog",
                  bodyless && failure === null ? "pb-dialog" : null,
                )}
              >
                <h2 className="m-0 break-words font-semibold font-ui text-gray-12 text-heading">
                  {title}
                  {version === null ? null : (
                    <>
                      {" "}
                      <MachineValue>{version}</MachineValue>
                    </>
                  )}
                </h2>
                {hasDescription ? (
                  <div
                    key={announce ? "report" : "body"}
                    id={descriptionId}
                    role={announce ? "status" : undefined}
                    className="font-ui text-gray-11 text-prose"
                  >
                    {description}
                  </div>
                ) : null}
              </div>
              {/* One form, so Enter in a field runs the action. */}
              <form
                className="flex min-h-0 flex-col"
                onSubmit={(event) => {
                  event.preventDefault();
                  // aria-disabled does not stop Enter from submitting, so the
                  // refusal lives here.
                  if (
                    action !== null &&
                    !running &&
                    action.unavailable === null
                  ) {
                    action.onRun();
                  }
                }}
              >
                {/* Only the footer stays outside the scroll, so a tall failure at
                200% zoom never pushes it off the panel. */}
                <ScrollRegion
                  className={cn(
                    "flex flex-col gap-cell font-ui text-gray-12 text-prose",
                    bodyless && failure === null ? null : "p-dialog",
                  )}
                >
                  {children}
                  {band === null ? null : (
                    <div
                      className={cn(
                        "-mx-dialog flex min-w-0 flex-col border-edge border-y bg-gray-2",
                        bandLast && "-mb-dialog border-b-0",
                      )}
                    >
                      {band}
                    </div>
                  )}
                  {below}
                  <div
                    ref={failureRef}
                    // Out of flow while empty, so it adds no gap under the body.
                    className={failure === null ? "sr-only" : undefined}
                  >
                    <Notice
                      id={failureId}
                      trigger="user-action"
                      notice={failure}
                    />
                  </div>
                </ScrollRegion>
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-inline border-edge border-t bg-gray-2 px-dialog py-cell">
                  {again === null ? null : (
                    <Button
                      variant="quiet"
                      onClick={() => {
                        goingAgain.current = true;
                        again.onRun();
                      }}
                    >
                      {again.label}
                    </Button>
                  )}
                  <LeaveButton
                    label={leave}
                    busyLabel={busyLabel}
                    lone={lone}
                    onClose={onClose}
                  />
                  {action === null ? null : (
                    <ActionButton
                      action={action}
                      variant={variant}
                      running={running}
                    />
                  )}
                </div>
              </form>
            </Radix.Content>
          </ScrollRegion>
        </Radix.Overlay>
      </Radix.Portal>
    </Radix.Root>
  );
}

function LeaveButton({
  label,
  busyLabel,
  lone,
  onClose,
}: {
  label: string;
  busyLabel: string | null;
  lone: boolean;
  onClose: () => void;
}) {
  const props = {
    variant: lone ? "primary" : "quiet",
    className: lone ? "ml-auto" : undefined,
    [CANCEL_MARK]: "",
    onClick: (press: MouseEvent) => {
      const startedElsewhere = press.detail > 1;
      if (!startedElsewhere) onClose();
    },
  } as const;
  if (busyLabel === null) return <Button {...props}>{label}</Button>;
  return <GatedButton {...props} label={label} unavailable={busyLabel} />;
}

// Submits the form, which owns the refusals; it never runs the action itself.
function ActionButton({
  action,
  variant,
  running,
}: {
  action: DialogAction;
  variant: "primary" | "danger" | "quiet";
  running: boolean;
}) {
  const props = {
    type: "submit",
    variant,
    size: "multiline",
    className: "ml-auto",
  } as const;
  if (running) {
    return (
      <Button {...props} busy>
        {ACTIONS[action.verb].busy}
      </Button>
    );
  }
  if (action.unavailable === null) {
    return <Button {...props}>{action.label}</Button>;
  }
  return (
    <GatedButton
      {...props}
      label={action.label}
      unavailable={action.unavailable}
    />
  );
}
