# ADR-0043 — One Harness is active, and every action keeps the one it started with

- **Status:** Accepted, not built yet (job [#2134](https://github.com/fimoklei/maestro/issues/2134))
- **Date:** 2027-01-02

## Context

A person with a private and a work Harness wants both in Maestro without a skill
landing in the wrong one. Maestro stores one Harness location, and the code
looks it up again at each step of an action. With several Harnesses, a switch
halfway could finish an action in another Harness.

## Decision

1. **One Harness is active at a time**, for all of Maestro and every browser
   tab. Every screen shows that Harness only, save the exceptions in #2134.
2. **An action keeps the Harness it started with.** The Harness is an input of
   the action, resolved once, never looked up again midway. A switch does not
   stop or redirect a running action.
3. **A write names the Harness its screen showed.** When another Harness is
   active by then, Maestro refuses before it writes anything. Retrying an
   **Unfinished operation** is the exception: it uses the Harness in its record.
4. **Which Harness a target follows is read from its lockfile, never stored.**
   Nobody assigns a repository or Global to a Harness. Until an **Unfinished
   operation** is done, its record names the Harness.
5. **The GitHub repository identifies a Harness.** The list contains each
   repository once, whatever folder its clone is in.

## Rejected alternatives

- **Every Harness on screen at once.** Each row and dialog would need its
  Harness named, and the wrong one is then one click away.
- **An active Harness per browser tab.** The reader has to remember which tab
  works in which Harness.
- **No switching while an action runs.** A slow deploy would block other work,
  and a second tab could still switch.
- **A stored link between a repository and a Harness.** A second record beside
  the lockfile, which goes wrong as soon as someone runs apm by hand.
