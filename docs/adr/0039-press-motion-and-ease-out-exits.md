# ADR-0039 — A press motion, and exits that ease out

- **Status:** Accepted
- **Date:** 2026-12-18 (issue [#2250](https://github.com/fimoklei/maestro/issues/2250))
- **Amends** ADR-0037 (the named list, the exit easing, and point 3's scale).
- **Amended 2026-12-19** by ADR-0040: press also covers a row's ⋮, the
  Harness menu button, a band 2 count chip and a segment.

## Context

A design-engineering review of the Settings frame found three gaps. The
Interface theme select appeared at once while every other anchored float
moved with float-in. A pressed button, nav item or select trigger gave no
sign under the pointer beyond its hover colour. And every exit eased in, so a
closing menu, pane or toast held still for its first frames before it moved:
a slow start where the operator expects the layer to get out of the way.

## Decision

1. **The select is an anchored float.** Its list opens and closes with
   float-in, like the actions menu.
2. **press is the eighth named motion.** A button, a sidebar nav item and a
   select trigger scale to 0.97 while held down (`:active`) and spring back on
   release, in 160 ms on the enter easing. Never while disabled,
   `aria-disabled` or busy. press is the operator's own action, so it meets
   ADR-0037's test. Its rule restates the hover colour fade, since one
   `transition` declaration replaces the other; a contract test keeps the two
   alike.
3. **Amends ADR-0037 point 3.** Scale is allowed in float-in and press, both
   at 0.97, never with overshoot.
4. **Every exit eases out.** `ease-exit` becomes
   `cubic-bezier(0.23, 1, 0.32, 1)`, replacing `ease-in` for float-in,
   pane-enter and toast-in: the layer starts leaving at once and slows as it
   goes.
5. Under reduced motion nothing scales, as for every named motion.

## Consequences

- The named list is eight motions; the style-rules contract test lists them.
- `quick-ease` (`ease-out`) becomes a theme token, so the motion module takes
  the hover fade's easing from a token. A test fails when the press rule's
  properties, or the hover helper's duration and easing, drift from the
  `quick` token.
- Press is proven in the browser filmstrip: `:active` is its trigger, and a
  component test can only see the permanent mark.

## Rejected alternatives

- **Scale on press through a Tailwind `active:` utility per component.** It
  would put motion outside the one motion module (ADR-0037 point 6).
- **Keep `ease-in` exits.** They read as a hesitation on every close.
