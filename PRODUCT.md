# Product

<!-- impeccable:product-schema 1 -->

Strategic design context for Maestro. The full product thesis lives in
`docs/brief.md`; this file carries the design-relevant distillation and the
decisions that only exist here (platform, anti-references, accessibility). On
any conflict about product scope or the MVP1 bet, `docs/brief.md` wins.

## Platform

web

## Users

One power-user running many repositories and more than one agent tool, working
locally on their own machine. Maestro is solo-first by design (`docs/brief.md`).

Their context is a working session, not a browsing session. They arrive with a
concrete errand: a new project needs a bundle, a skill just changed, something
somewhere is running an old version. The cockpit is opened, read, acted on, and
closed. It sits beside an editor and a terminal, never in front of them.

The job to be done: know what capabilities exist centrally and what is deployed
where at which version, then change that state without editing pins by hand in
each repository.

Teammates who connect to the same Harness are the second audience. They deploy
and update its skills, copy its prompts, and propose changes back. Roles,
approval rules and adoption dashboards stay out of scope (`docs/jobs.md`).

## Product Purpose

Maestro is the cockpit above APM. APM owns distribution — install, sync,
pinning, lockfiles, multi-tool targeting — and Maestro never reimplements it
(ADR-0001). What APM leaves scattered across per-repo lockfiles and tool
configs, Maestro gathers into one view and makes actionable.

Three views carry the product: the central inventory, the deploy-state across
targets, and compose-and-deploy. **Drift** — a target running an older version
than the inventory — is the core signal and the loudest thing on screen.

The Harness also holds the prompts the user reuses. Maestro finds and copies a
prompt; it never deploys one (ADR-0019 §8).

Success is behavioural, not a metric: the user reaches for Maestro instead of
hand-editing their setup, because it is faster and clearer. If they still open
a lockfile to learn the truth, or dig through notes for a prompt they reuse, the
product has failed.

## Positioning

One place to see and steer the whole agent setup. Every screen answers *what do
I have centrally* and *what is deployed where, at which version* — and lets the
user act on that answer without leaving. Seeing without steering is a report,
not a cockpit.

## Brand Personality

Gereedschappelijk, onopvallend, snel — a tool, self-effacing, fast. Maestro has
no ambition to be noticed. Everything is subordinate to how quickly state can be
read, and how directly it can be changed. Character comes from restraint:
neutral surfaces in a light and a dark theme, and colour kept for status, focus,
selection and links (ADR-0033).

The words the cockpit shows follow `.claude/rules/copy.md`, and their terms
follow `GLOSSARY.md`.

## Anti-references

- **The generic SaaS dashboard.** Hero metric tiles, gradient accents, pill
  shapes, cards nested in cards. Maestro's density and 1px-border structure exist
  precisely to avoid this. Vercel, Linear and Circle are references, not
  anti-references (ADR-0033).
- **The friendly consumer app.** Illustrations, emoji, soft rounded surfaces,
  reassuring copy. The cockpit shows state; it does not comfort.
- **The bare CLI dump.** Hierarchy, grouping, and alignment make state readable
  at a glance. Mono type marks a machine value, such as a version, tag or path;
  it is not the voice of the interface.
- **Heavily animated interfaces.** Decorative motion, hover scaling, overshoot.
  The cockpit moves only through its named motions, each tied to a status or the
  operator's action (ADR-0037).

## Design Principles

1. **Inspectable, not magical.** The user can always see what is deployed and
   where it came from. Nothing important happens off-screen or without a trace.
   A trace is not a confirmation step, and the two proposal paths differ on
   purpose. An edit pushes as soon as `Propose change` is pressed: pressing it
   again updates the same proposal, and the one unsafe case — a teammate's newer
   change on the default branch — is recomputed after a fresh fetch and refused
   there. A deletion asks the team to remove something, so it confirms first,
   against the exact default-branch copy it was shown.
2. **Read speed beats everything.** Density, alignment, and a fixed vocabulary
   serve one goal: state understood in a glance. Decoration that costs read
   speed is removed.
3. **One signal at a time.** Amber means attention, green means good, red means
   failed or destructive. The primary action is neutral, and each area shows at
   most one. When everything is urgent, nothing is.
4. **Steering is never a detour.** The action lives next to the state that
   demands it. Going to GitHub for an act Maestro does not own — merging,
   marking a draft ready, closing a duplicate request — is accepted on one
   condition: never a detour without a link. Sending the user back to the CLI
   has failed, with one named exception: `gh auth login`, because `gh` owns its
   credentials and Maestro never stores or forwards a token (ADR-0029).
5. **Never rebuild the engine.** The interface exposes APM's truth; it does not
   invent a second one (ADR-0001).

## Accessibility & Inclusion

WCAG 2.2 AA. Body text meets 4.5:1 against its surface in both themes; the muted
text ramp is checked against the surface it actually sits on, not against the
darkest background. Every control is keyboard-reachable with a visible focus
state, and forms use real labels tied to their fields.

Motion respects `prefers-reduced-motion`: every state change is then instant, and
only the spinner still moves.

Colour is never the only carrier of meaning: a status badge always pairs its
colour with a word, and a mark without a word carries a glyph, so the signal
survives without colour perception.
