# ADR-0037 — Seven named motions, each tied to a status or the operator's action

- **Status:** Accepted
- **Date:** 2026-12-06 (spec [#2080](https://github.com/fimoklei/maestro/issues/2080); values from the prototype reviewed on 2026-12-04)
- **Amends** ADR-0022 (points 1 and 3) and ADR-0033 (point 8).
- **Amended 2026-12-18** by ADR-0039: an eighth motion, press; scale in
  float-in and press; exits ease out on `cubic-bezier(0.23, 1, 0.32, 1)`.
- **Amended 2026-12-19** by ADR-0040: a ninth motion, dialog-enter, replaces
  point 5; press, float-in and row-arrive reach more places.
- **Amended 2026-12-25** (spec [#2278](https://github.com/fimoklei/maestro/issues/2278)):
  point 7 adds a tenth motion, notice-in, and point 8 an eleventh,
  connect-land.
- **Amended 2026-12-30**: point 6 asks for the token's `purpose` in
  `design.json` in place of a line in the design rules.

## Context

ADR-0022 allowed one entrance motion, the connect gate's, and banned every
loop. ADR-0033 point 8 let only what floats move, by opacity alone. Together
they also ban motion that carries a status: after Update target the row's
status word swaps in place, a running Deploy shows only a small spinner in the
row's ⋮ icon, a pressed Re-read that changed nothing looks like one that did
not happen, and the counts in band 2 jump. The rules lived in four places, so
an agent could not tell which motion was allowed where. The 300 ms floating
fade in `design.json` was never built.

A study of ten developer-tool sites (Linear, Raycast, Warp, Railway, Zed,
Resend, Liveblocks, Inngest, Trigger.dev, Supabase) found the same traits:
motion shows a status, one effect per screen, motion stops once the reader
reads, and reduced motion is honoured.

## Decision

**The cockpit moves only through named motions. Seven are added, each tied to
a status change or to the operator's own action:**

| Motion | Runs when |
| --- | --- |
| row-settle | A write lands and its result stays in view: each touched row glows in its new family's step 3 and fades out, the word cross-fades, the dot shifts colour. Only Good, Attention and Failed glow; a failed write settles no row. |
| write-pulse | A write runs on a row: a ring behind the row's status dot, and behind the band 2 summary dot while any write on the screen runs. |
| row-arrive | Rows replace the skeleton after a pressed Re-read or a screen's first read. Never after a read the operator did not ask for. |
| pane-enter | The detail pane opens (slides in 14px) and closes (8px). |
| count-roll | A band 2 summary count changes while shown. A count that appears or leaves does so at once. |
| float-in | An anchored floating layer opens and closes, and the selection bar appears. Not a dialog. |
| toast-in | A toast appears and leaves. |

Their durations and easings are tokens in `.impeccable/design.json`
(`extensions.motion`), with one enter easing, `cubic-bezier(0.2, 0.8, 0.2, 1)`,
and `ease-in` for every exit.

1. **Amends ADR-0022 point 1.** Entrance motion is no longer the connect gate's
   alone: row-arrive, pane-enter, float-in and toast-in enter too. The gate's
   arrival stands as its own named motion.
2. **Amends ADR-0022 point 3.** Three loops are allowed, and no other: the
   spinner, the skeleton's shimmer, and write-pulse. write-pulse rings three
   times (about 4.2 s) and then stays still while the spinner turns, so no
   motion runs past 5 s (WCAG 2.2.2); it stops at once when the write lands.
3. **Amends ADR-0033 point 8.** Motion is no longer only what floats, by
   opacity alone. A named motion animates opacity and transform; row-settle
   also the dot's colour and the glow's background. Scale only in float-in,
   from 0.97, and never with overshoot. float-in 150 ms and float-out 120 ms
   replace the unbuilt 300 ms and 200 ms. `quick`, `loop`, `spin` and the
   hover-card waits stand.
4. **Reduced motion.** Under `prefers-reduced-motion` every named motion is
   gone and its end state shows at once. Only the spinner keeps turning.
5. **Replaced by ADR-0040 point 4:** dialogs enter with dialog-enter and
   close at once; the Report does not move.
6. **The rule an agent applies: motion only from the named list.** A new
   motion amends this ADR and adds, in the same change, its token in
   `design.json`, with a `purpose` that says when it runs and when it must
   not, and its Storybook story. One
   shared motion module in the ui layer declares every motion, and a contract
   test fails motion declared anywhere else.
7. **notice-in is the tenth named motion.** A warning or error notice that
   answers the operator's own action fades in and moves 4px down into place,
   in 150 ms on `ease-enter`, once. An info notice, a success notice and a
   notice that shows on load do not move, and a notice that leaves goes at
   once. The `Notice` component owns the motion and decides from its level and
   its `trigger`, so no screen marks it:

   | `trigger` | The notice answers | Announced | notice-in |
   | --- | --- | --- | --- |
   | `user-action` | A press that was refused or failed | Assertive | Yes |
   | `reread` | A read the operator's press caused: a failed Re-read, or the release plan a refused publish read again | Polite | Yes |
   | `load` | Nothing: a read nobody pressed, or a standing condition | Polite | No |
   | `silent-answer` | A dialog row's item that failed in the run or press the operator just made | Not at all | Yes |
   | `silent` | Nothing: a dialog row's item that can't run, listed before the press | Not at all | No |

   `reread` is its own value because a failed read is announced politely
   whoever asked for it. A notice that already stands when the operator
   presses stays still; another heading in its place moves in. An
   answer moves in once: a remembered refusal that mounts again, as in a
   reopened detail pane, stays still but is announced as before. The notice
   carries the error or result it answers, and `Notice` remembers which it has
   shown, so the same words after a new press move in again. The Report
   still does not move (ADR-0040 point 4): only the notices in it do.
8. **connect-land is the eleventh named motion.** When the connect gate
   reaches its connected state, for found, joined and scaffolded, two parts
   arrive on `ease-enter`, once:

   | Part | Moves | Duration | Starts at |
   | --- | --- | --- | --- |
   | The success notice | Opacity, and 8px up | 240 ms | 0 ms |
   | The path, the categories checkbox and the continue button, as one block | Opacity, and 4px up | 180 ms | 60 ms |

   Both end at 240 ms. The title and the card stay still. Focus lands on the
   continue button at once and never waits on the motion.

## Consequences

- ADR-0022's "a third motion needs an ADR" is met here; its two "Don't" lines
  with an exception are rewritten as the Named Motion Rule: never move
  anything outside the named motions, never with overshoot, and scale only in
  float-in, from 0.97.
- "One coloured mark per row" is a rule about a row at rest: row-settle's glow
  adds a second coloured surface for its 1.6 s. Neutral and Unknown never
  glow, since gray 3 is the row's hover colour.
- write-pulse is the one motion that runs while the operator looks elsewhere.
  If a screen with several writes at once finds it distracting, the fallback
  is to pulse the band 2 summary dot only.
- A screenshot of a state is taken after the motion's duration, or with
  reduced motion emulated, so a half-faded row is not read as a bug.
- The motions are CSS transitions and keyframes, plus the Web Animations API
  where CSS cannot express one (count-roll). No animation library is added.

## Rejected alternatives

- **Keep the ban.** Calm, but a write's result and a running Deploy stay easy
  to miss, and a fresh read cannot be told from no read.
- **Let each screen judge its own motion.** That is how the 150 ms window
  drifted before (ADR-0022); a fixed list keeps motion checkable.
- **An endless write-pulse.** It would run past 5 s with no way to pause it
  (WCAG 2.2.2); the spinner already carries busy after the third ring.
- **A light streak along a running row in Propose changes** (motion 8 of the
  prototype). It reads as progress that is not real progress.
