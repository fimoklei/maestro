---
paths:
  - "packages/web/src/ui/motion*"
  - "packages/web/src/styles/style-rules.test.ts"
  - "packages/web/src/ui/data-table-settle.test.tsx"
  - "packages/web/src/ui/table-screen*.test.tsx"
  - "packages/web/src/table-screen-contract.test.tsx"
  - "packages/web/src/ui/band.test.tsx"
  - "packages/web/src/ui/dialog.test.tsx"
  - "packages/web/src/ui/row-menu.test.tsx"
  - "packages/web/src/ui/segmented-control.test.tsx"
  - "packages/web/src/shell/sidebar.test.tsx"
  - "packages/web/src/ui/detail-pane.test.tsx"
  - "packages/web/src/ui/toast.test.tsx"
  - "packages/web/src/ui/anchored-float.test.tsx"
  - "packages/web/src/ui/actions-menu.test.tsx"
  - "packages/web/src/ui/option-menu.test.tsx"
  - "packages/web/src/ui/hover-card.test.tsx"
  - "packages/web/src/ui/tooltip.test.tsx"
  - "packages/web/src/ui/selection-bar.test.tsx"
  - "packages/web/src/ui/status-badge.test.tsx"
  - "packages/web/src/ui/button.test.tsx"
  - "packages/web/src/ui/nav-item.test.tsx"
  - "packages/web/src/ui/notice.test.tsx"
  - "packages/web/src/connect-gate/connect-success-view.test.tsx"
  - "packages/web/src/ui/select.test.tsx"
---

# Motion tests

Prove a motion on three rungs, cheapest first. A motion is done when every rung is green.

1. **Contract.** The style-rules test passes: motion lives only in the motion module, inside the no-preference block, with token durations.
2. **Mark.** A sibling `.test.tsx` drives the component through its props: the element carries `data-motion="<name>"` when its trigger fires and drops it once the token duration passes (fake timers). Assert the mark only. A mark that stays on and runs on `:active` (press): assert the mark is there; rung 3 proves the press.
3. **Filmstrip.** Per motion, run `pnpm motion:filmstrip --url <page> --steps '<json>' --out <dir> --name <motion> --video`; without options it prints its usage. It triggers the motion, freezes it at 0, 25, 50 and 100% of its duration, screenshots each frame, records a 60 fps video for the operator's review of feel, and prints each animation's duration, easing and animated properties.
   - Check the readings against the token: opacity and transform only, with four exceptions: row-settle's glow and dot colour, the connect gate's blur, toast-in's height, and the hover colours (text, background, border) of a control with press. Read the frames as one filmstrip.
   - Hold a press with the step `["hold","<selector>"]`.
   - Rerun with `--reduced`: the readings hold the spinner alone.
   - Take each state screenshot after the duration has passed.
