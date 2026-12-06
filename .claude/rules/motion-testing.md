---
paths:
  - "packages/web/src/ui/motion*"
---

# Motion tests

Prove a motion on three rungs, cheapest first. A motion is done when every rung is green.

1. **Contract.** The style-rules test passes: motion lives only in the motion module, inside the no-preference block, with token durations.
2. **Mark.** A sibling `.test.tsx` drives the component through its props: the element carries `data-motion="<name>"` when its trigger fires and drops it once the token duration passes (fake timers). Assert the mark only.
3. **Filmstrip.** In agent-browser, per motion:
   - Trigger it, then freeze it: `document.getAnimations().forEach(a => { a.pause(); a.currentTime = t })` at 0, 25, 50 and 100% of its duration. Screenshot each frame; read the frames as one filmstrip.
   - Read the measured values from the same animations: `effect.getComputedTiming()` gives the token's duration and easing; `effect.getKeyframes()` animates opacity, transform and the glow's background colour only.
   - Run `agent-browser set media light reduced-motion`, trigger again: `getAnimations()` holds the spinner alone.
   - Take each state screenshot after the duration has passed.
   - Where `eval` is refused (a worktree agent): record at 60 fps, keep the changed frames with `ffmpeg -i <file>.webm -vf mpdecimate,showinfo -fps_mode vfr <dir>/f%03d.png`, and read the duration, easing and animation name with `agent-browser get styles <selector>` while the motion runs.

Record `agent-browser record start <file>.webm --fps 60` for the operator's review of feel.
