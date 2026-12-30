# ADR-0040 — dialog-enter, and press, float-in and row-arrive reach four more places

- **Status:** Accepted
- **Date:** 2026-12-19 (spec [#2255](https://github.com/fimoklei/maestro/issues/2255))
- **Amends** ADR-0037 (the named list and point 5) and ADR-0039 (point 2).
- **Amended 2026-12-30** by ADR-0037 point 7: a tenth motion, notice-in, moves
  the notices in a Report; the Report itself still does not move.

## Context

A sweep of `packages/web` for places that should move found four that still
jump beside neighbours that move: a row's ⋮, the Harness menu button, a band 2
count chip and a segment give no sign when pressed, while every `Button`, nav
item and select trigger presses in; a tooltip pops in while every other
anchored float uses float-in; the empty state that replaces the skeleton
appears in one frame while rows arrive with row-arrive; and a dialog and its
backdrop appear in one frame, the only large layer that does not move.

## Decision

1. **press widens.** A row's ⋮, the Harness menu button, a band 2 count chip
   and a segmented control's segments take the press mark. The press rule's
   exclusions (disabled, `aria-disabled`, `aria-busy`) keep a ⋮ still while
   its row's write runs. The ⋮ gains the 150 ms hover colour fade that comes
   with the press rule; its reveal on row hover (opacity) stays instant.
2. **float-in widens to the tooltip.** The tooltip content takes the
   float-in mark, and float-in's enter rule also runs on Radix's
   `delayed-open` and `instant-open`, so a tooltip moves on every open, by
   pointer or by keyboard focus; the exit runs on `closed`. Each tooltip has
   its own provider, so no skip window is shared. The origin and side rules
   apply unchanged.
3. **row-arrive widens to the empty state.** The table screen marks the
   element around its empty state with row-arrive when that state replaces
   the skeleton after a screen's first read or a pressed Re-read. Never for
   the "no match" state a search or Filter produces, and never after a read
   nobody pressed. The empty state itself carries no motion, since it also
   stands in a dialog and on Settings' Categories page.
4. **dialog-enter is the ninth named motion, and replaces ADR-0037 point 5.**
   Dialogs enter with dialog-enter and close at once; the Report inside a
   dialog does not move. The panel fades in and scales from 0.97 at its
   centre, the backdrop fades in, in 200 ms on `ease-enter`, once on mount.
   The panel's fade is the backdrop's opacity, which it sits inside, so the
   panel carries no fade of its own that would double it.
   The dialog module marks it once for every dialog. Focus lands where it
   lands today; the entrance never delays it.
5. Under reduced motion none of these move; only the spinner keeps turning.

## Consequences

- The named list is nine motions: the style-rules contract test, the motion
  module's duration list, `design.json` (`extensions.motion`) and the design
  rules list each one, and say each widened case.
- Scale stays at 0.97 and without overshoot; dialog-enter joins float-in and
  press as a motion that scales.
- Closing a dialog stays instant because every dialog unmounts with its
  owner's state; no exit motion is added.

## Rejected alternatives

- **An exit motion for dialogs.** Close would need the dialog to outlive its
  owner's state, and Cancel and Close should feel immediate.
- **Marking the empty state component itself.** It also stands in places
  that never read a screen, where it must stay still.
