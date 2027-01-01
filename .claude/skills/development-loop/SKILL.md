---
name: development-loop
description: Take a job, spec, ticket, bug, rough idea or interrupted work from its current state to a pull request that is ready to merge.
disable-model-invocation: true
---

# Development loop

This loop supports the operator's judgement and never replaces it: it brings the
facts and an advice, the operator chooses direction and design. It ends at a pull
request ready to merge, or at a stop of section 4. It never merges or releases.

## 1. Find the entry point

Judge from evidence, not claims.

- Read the input, its issue, parent, sub-issues, branch and pull request, and the
  open `learning` issues. Say in one line where the work stands and which step
  comes next.
- Give each earlier step one of three states, on its evidence: a spec issue, an
  approved design, tickets with blockers, a green check, a merged pull request.

  | State | Action |
  | --- | --- |
  | **Proven and valid** | Skip it |
  | **Evidence missing** | Do it |
  | **Proven but invalidated** | Judge again what changed, and only that |

- Before reusing a completed step, verify that the requirements, assumptions and
  dependencies its result relied on still hold. A changed acceptance criterion, a
  changed architecture or another issue in the same user flow can break them.
- Invalidate only the affected decisions and the steps that depend on them.
  Preserve every other approval and its evidence. A decision the operator made
  goes back to the operator, with what changed. Finish that judgement before the
  next step of the route: a gap in a design is settled before the tickets, never
  inside one.
- Resuming: find the branch and its last pushed commit, compare it with the main
  branch, and recheck only what changed since. When a claimed step is missing from
  the branch, look for its commits in other branches and worktrees first; rebuild
  only what is gone. Work without a branch gets one before anything else.

### Routes

| Input | Route |
| --- | --- |
| **Rough idea** | `/empirical-research` > fits one ticket: issue route; larger: `/to-spec` > spec route |
| **Job** | `/jobs` brief, with its expected outcome and validation > `/empirical-research` > `/grill-with-docs` > `/to-spec` > spec route |
| **Large or foggy work** | `/wayfinder` map, its design questions answered with `/design` > `/to-spec` with the approved design linked > spec route |
| **Spec issue** (spec route) | design steps > `/to-tickets` on the spec > `/implement-spec` |
| **Bug or separate issue** (issue route) | `/triage` > open questions > design steps > size of the work |
| **Ticket of a spec or a split issue** | `/implement`: the parent already holds its design |

- A rough idea that fits an existing job continues as that job, on the job route.
- A new capability needs a job issue above its spec or issue (`AGENTS.md` → Hard
  Rules), whichever row it entered by.
- `/to-spec`, `/to-tickets`, `/implement`, `/implement-spec`, `/triage`,
  `/wayfinder` and `/grill-with-docs` are skills of the `mattpocock-skills` plugin.

### Open questions and size

Only for a separate issue. The main session settles the open questions first, each
with the step that answers it:

| Open question | Step |
| --- | --- |
| What to build, for whom, where it stops | `/grill-with-docs` |
| How it looks or flows | the design steps 1 and 2 |
| How it is built | the design steps 3 and 4 |
| Whether an assumption holds | `/empirical-research` |

Then it judges the size and writes the outcome with its reason on the issue:

| The work | Route |
| --- | --- |
| **Clear and small** | `/implement` in the main session |
| **Clear, fits one ticket** | `/implement` in one agent |
| **Clear, too much for one ticket** | `/to-tickets` on the issue itself > `/implement-spec` on that issue |
| **Too many open choices to settle on the issue** | `/grill-with-docs` > `/to-spec` > spec route |

- **Estimate the size as soon as the code is located**, before the technical design.
  Write on the issue how many results can be shown on their own, and how many files
  and packages they touch. When one agent can't read that code and still build and
  prove it in one context window, advise a split at the next question to the
  operator. Judge the size again after the design, and split there.
- **One ticket** is one result that can be shown on its own, which one agent reads,
  builds and proves in one context window.
- **Small** needs all five; a no or a doubt makes it not small:
  1. The cause is proven, or the exact change is known.
  2. No choice is open.
  3. The change stays inside one package.
  4. No data shape changes that another part reads.
  5. Nothing in it can cost work (deploy, remove, push).
- The loop takes the first two routes itself. The operator chooses the last two, on
  the loop's advice.
- Work that turns out bigger while building: write the state on the issue, judge
  the size again, and continue on the route that fits.

### Design steps

Run them in this order, on a spec or on a separate issue. Write each result into
the issue body before the next step. Skip a step whose approved result is still
valid.

1. **`/emil:ui-research`**, when the issue asks for a flow or pattern the product
   does not have yet: how do the best products solve this?
2. **`/design`**, when the look or flow changes: a design from the issue, the
   research and the project's own design rules (`.claude/rules/design.md`,
   `.claude/rules/copy.md`), with every state it touches. Improve it in rounds
   until the operator approves it. Link the approved version. State in words, per
   state, its texts, colours and spacing: done when a builder needs no design file.
   A later step opens one only for a detail the words leave out, and adds that
   detail to the issue.
3. **`/mattpocock-skills:codebase-design`**, always: the technical design, on the
   approved screen design. It opens with the answer to the abstraction question of
   `/design-principles`, then names the module, its interface and its seam.
4. **`/statechart`**, when the behaviour has several states.

The operator chooses whether steps 1 and 2 run. Propose each with an advice and
its evidence: what the product already has, which earlier issue or design comes
close, what stays unknown without the step. Ask it together with the direction
stop, or at the start for a separate issue. No screen change: no question.

## 2. Run the steps

**Authority**

- Starting this loop authorises routine work within the approved scope. It grants
  no extra permission and overrides no decision boundary. When instructions
  conflict, the most restrictive approval rule applies, unless a delegation below
  covers it.
- An action with consequences outside the branch, its draft pull request and its
  issues keeps its own approval, also when the skill that contains it was started
  by this loop.
- **Delegated to the loop, and nothing else:** the choice of test seams, the split
  of a spec or an issue into tickets, and skipping the direction stop for a bug,
  separate issue or ticket with settled behaviour. Decide these with
  `/design-principles` and log them on the issue. Every other confirmation in a skill stays with the operator.

**Following a skill**

- Where a skill can only be started by the operator, read its `SKILL.md` and
  follow it, its confirmations included. Never copy a skill's content here.
  Those of `mattpocock-skills` are at
  `~/.claude/plugins/cache/claude-plugins-official/mattpocock-skills/*/skills/engineering/<name>/SKILL.md`.
- `/design` has no `SKILL.md`: create a private Design artifact with the artifact
  tools.
- Load every skill that a followed skill calls for with the Skill tool.
- Open a rule file at the step that applies it; `AGENTS.md` and `CODING_STANDARDS.md`
  name the task for each. Triage settles behaviour, cause and scope. Labels and layout
  wait for the step that writes or draws them, and `CODING_STANDARDS.md` waits for the
  technical design. An issue about a text or a layout brings its rule file forward to
  triage.
- Write the answer to the abstraction question of `/design-principles` on the
  issue before proposing any solution.
- A step this run carries out is done when its evidence is on the issue: its
  result, the skills it loaded, and the outcome of every check it ran, a failed
  one with its cause. Without it the step is **Evidence missing**. Work from
  before this run is judged by section 1 alone.

**Who does what**

- On a route that ends in building, code is located before it is read: by the paths
  on the issue, or else by an Explore agent. Search yourself only when you can name
  the files before searching. Write the paths in a comment on the issue before
  opening a file; later steps reuse them. Read the line ranges they name, and a whole
  file only when the step needs all of it.
- The main session does triage and technical design as one block, since both read
  the same code, and builds small work itself.
- After an approved screen design one agent makes the technical design instead: it
  works from the issue and writes the result there. The main session judges the size
  from the issue, without reading the code or the drawing. When the work fits one
  ticket, small work included, and the technical design needs no stop (section 4),
  the same agent builds on; otherwise it stops there.
- Other building goes to an agent with a fresh context, which starts from the
  design on the issue, writes its result there and reports back in a few lines.
  From then on the main session reads issues and results, no code.
- Review always runs in agents that did not build the work, on the commits. Fix and
  commit its findings first, then open the pull request and wait for CI with
  `~/.claude/skills/workflow-ship/wait-for-checks.sh`. Work whose proof needs a CI
  run opens its draft pull request earlier. This order outranks the one in
  `/implement-spec`.
- Steps that talk with the operator (`/grill-with-docs`, design rounds), build on that
  talk (`/to-spec`) or hand out work themselves (`/implement-spec`) run in the main
  session. So does writing product copy, as `AGENTS.md` says: before writing a text,
  read the whole table or copy module it joins, and the contract test that guards it.
- In the design rounds the main session talks with the operator, writes the texts and
  checks each drawing against the issue before showing it. One agent does the UI
  research, writes its result with the sources on the issue, then draws the design, and
  continues through every round.
- Tell every agent to load the standing skills its step needs, and give one that
  works in its own worktree the block of `docs/agents/worktree-brief.md`. It asks
  the operator nothing: its question goes through the main session.
- When a text or design on the issue breaks an existing contract test, the builder
  leaves that test as it is, builds the rest and reports the conflict. The main
  session changes the text to fit the pattern, or asks the operator when the pattern
  itself should change.
- Start fewer agents at once when other agents or test runs already load the
  computer.

**Handing over**

- Close each step on the issue before the next one starts: beside its evidence, the
  operator's decisions with their date, what is open and the next step. Leave out an
  instruction that held for this session only. Read the issue back: a session
  without this conversation can continue from it.
- At the design approval, ask in the same question whether to go on here or in a
  fresh session. For a fresh one, close the step, then give the operator `/clear` and
  `/development-loop <number>`.
- When the main session runs full, a new session continues from the issue.

## 3. Use the three standing skills

- **`/design-principles`** decides each choice inside a step. When the work meets a
  trigger of its principle review, hold the work that depends on that principle,
  run the review, and bring the recommendation to the operator. After the
  decision, judge again only what depended on it, then resume.
- **`/empirical-research`** tests an idea before the spec, and an assumption that
  meets its trigger. Its skip list holds for both. Adopt and Adapt continue,
  Reject stops with the reason, Escalate asks the operator its one question.
- **`/project-goals`** grades the result before a step is called done.

## 4. Stop only here

- **Direction:** once, on the spec: scope, visible behaviour, and what stays out.
  A bug, separate issue or ticket with settled behaviour skips this stop.
- **Route:** a separate issue that needs `/to-tickets` or `/to-spec`, with an advice
  and its reason. Ask it together with another open question where there is one.
- **Design:** which UI steps run, asked together with the direction, then the
  design itself until it is approved, with the choice to go on in a fresh session.
- **Technical design:** before building, only when it changes an earlier decision of
  the operator or an ADR, or when `/design-principles` leaves more than one good
  solution. Show the options in plain words, with an advice.
- **Reserved confirmations:** an approval that was invalidated, a proposed change to
  a principle, or a confirmation in a followed skill that is not delegated. Ask it
  together with the next stop when it can wait.
- **Irreversible actions:** as `/design-principles` lists them.
- **Merge:** once, with one numbered list of all choices, changed texts, proof and
  improvements. Above it, one line per step of the route, taken from the evidence on
  the issue: the skills it loaded, what it produced and a link. A skipped step gives
  its reason, and missing evidence is named as missing.
- **Stuck:** after three failed attempts on the same problem, each testing a
  different cause, or when the work outgrows the spec. Write on the issue what was
  tried, what is known now, and an advice.

At every stop, put the question in the session and on the issue, do the work that
does not depend on the answer, then wait. Silence is never an answer.

Everything else: decide, log it on the issue, keep building.

## 5. Pause and learn

On a pause, push the branch and write on the issue what is done, what is next and
what is undecided.

At the merge stop, in the same list:

- **Improvements:** at most three to the way of working, each with its root cause
  and the place that owns it. Build none before the operator's yes.

  | Finding | Goes to |
  | --- | --- |
  | Unexpected technical behaviour | `LEARNINGS.md` |
  | Missing architecture decision | an ADR |
  | Repeated implementation mistake | a test or lint rule |
  | Wrong decision by an agent | a rule in `/design-principles` |
  | Proof that fell short | a bar in `/project-goals` |
  | Slow or clumsy way of working | this skill |
  | Problem that returns over several sessions | an analysis with `/skill-doctor` where it is installed, else a proposal to run it |

  Each approved improvement gets one issue with the label `learning`: the problem
  and its cause, the change, the behaviour expected afterwards, and when to judge
  it.
- **Open `learning` issues:** say per issue this run could have affected what it
  showed, propose **keep**, **adjust** or **revert**, and write that on the issue
  itself, so the runs can be counted. Too little evidence is an answer: say so,
  and claim no success. After three runs it could have affected without a visible
  effect, propose to revert it. A check that prevents a real fault stays.

What goes wrong after the merge is input for the next run.
