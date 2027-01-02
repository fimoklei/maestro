# Maestro

Glossary for Maestro's domain language. The canonical reference when other docs talk about primitives, deployment, and the cockpit. One sentence per term. Implementation details belong in specs, not here. When a doc disagrees with this file on a term, this file wins.

## Language

**Maestro**:
The product — a visual cockpit to see and steer your AI agent setup across repositories and tools. Maestro sits on top of [APM](https://microsoft.github.io/apm/) and does not replace it.
_Avoid_: harness (that is the inventory repo, not the product), package manager, prompt library (prompts are one primitive it holds, not the product).

**Cockpit**:
Maestro's core surface: the place where you see what you have, see what is deployed where, and deploy or update from one location. The thing APM lacks.
_Avoid_: dashboard (acceptable casually, but "cockpit" implies steering, not just viewing), UI, console.

**APM**:
The Agent Package Manager (`microsoft/apm`) — the engine underneath Maestro. Owns retrieval, install, sync/update, version pinning, the lockfile, multi-tool targeting, and install-time policy. Maestro drives APM; it never reimplements it (see ADR-0001).
_Avoid_: installer (too narrow), backend.

**Primitive**:
An umbrella term for the reusable agent-capability units Maestro manages: **Skill**, **Prompt**, **MCP server** and **Hook**. The unit you see in the inventory; every one but a prompt deploys.
_Avoid_: artifact (too generic), capability (too abstract), asset.

**Skill**:
A directory containing a `SKILL.md` file (YAML frontmatter + Markdown body) that teaches an AI coding assistant how to perform a specific task according to your standards. Conforms to the open skill surface.
_Avoid_: prompt (a different primitive), rule, instruction.

**Maestro skill**:
A skill Maestro writes into the Harness at each release, which nobody edits by hand; APM delivers it like any other skill.
_Avoid_: system skill (*system* names the operating system), add-on, built-in skill.

**Prompt**:
A reusable text you copy from Prompts and paste into an AI coding assistant. The Harness keeps each prompt as one `<name>.md` file in `.maestro/prompts/`. APM never delivers a prompt on its own, so a prompt has no targets; its text travels only inside the **Maestro skill** `maestro-suggest-prompt` (ADR-0019 §8).
_Avoid_: snippet, template, command, prompt in APM's sense (a `.prompt.md` file APM delivers to every prompt-capable tool of a target).

**Example**:
A filled-in version of a prompt that shows how the prompt is meant to be used, and that you can paste into an AI coding assistant like the prompt itself. A prompt has one example or none, kept in the prompt's own file.
_Avoid_: sample, template, demo.

**Category**:
A named label in the operator's own list for one Harness that sorts skills and prompts. A skill or prompt has one category or none. A category exists until it is deleted, even when nothing carries it. The list stays on the operator's computer (ADR-0034); the team shares one through the **Harness categories** (ADR-0036).
_Avoid_: tag, folder, group (that is how Display shows a category).

**Hook**:
A primitive that runs a script at a defined point in the assistant's lifecycle (e.g. a code-quality check). Packaged with its config and scripts.
_Avoid_: trigger, plugin (a hook is one packaged thing, not the whole plugin concept).

**MCP server**:
A Model Context Protocol server declared as a primitive so it can be deployed into a target's tool config.
_Avoid_: integration, connector.

**Central inventory**:
The collection of primitives in the latest published release of the **Active Harness**. It holds every primitive type; each **Inventory view** shows one type of it.
_Avoid_: skills repo, library, catalog (a catalog is passive; the inventory is the governed source).

**Inventory view**:
A screen that shows one primitive type of the **Central inventory** — Skills, then Prompts; MCP servers and Hooks follow. A view, not a collection of its own: every view reads the same inventory.
_Avoid_: sub-inventory, skills inventory.

**Harness**:
The Git repository the team writes primitives into — the same repository the **Central inventory** names, seen from the author's side instead of the consumer's. Skills live at `.apm/skills/<name>` and prompts at `.maestro/prompts/<name>.md`, and a repository counts as a harness when `apm.yml` sits in its root (ADR-0021).
_Avoid_: harness in APM's sense (there it means the agent platform — Claude, Copilot, Cursor — the end primitives *arrive* at, not depart from), skills repo.

**Connected Harness**:
A **Harness** in the list Maestro keeps, identified by its GitHub repository, whichever folder its clone is in. Several can be connected at once (ADR-0043).
_Avoid_: configured Harness, added Harness; "the connected Harness" for the one in use (that is the **Active Harness**).

**Active Harness**:
The one **Connected Harness** the operator works in now. Every screen shows it, and a new action runs in it (ADR-0043).
_Avoid_: current Harness, selected Harness, default Harness.

**Working harness**:
The harness as it stands right now, uncommitted edits included. The only state Maestro writes into, and the one that carries no quality promise (ADR-0021).
_Avoid_: draft, scratchpad, local inventory.

**Own change**:
A skill or prompt in the **Working harness** that differs from the next release and from the commit the clone started at, with no open proposal holding the same content: work that exists nowhere but the operator's clone. The only Harness work Maestro guards against loss; on screen it is **Pending proposal**. A file merged on GitHub but never pulled is not an own change, however the clone's git reports it (ADR-0021).
_Avoid_: uncommitted change, local change, dirty.

**Released harness**:
The harness at its latest published tag. The only state consumers deploy or copy from, and the only one the **Curated / Production-ready** bar applies to (ADR-0021, ADR-0003).
_Avoid_: published inventory, catalogue, main (a merge is not a release).

**Inventory source**:
The connection that points Maestro at the Central inventory: an existing local Harness clone, a GitHub repository to clone into Maestro's own folder (ADR-0042), or an empty GitHub repository to scaffold; a parseable git origin and resolvable default branch are required before the connection is accepted (#553–#556). Found and joined sources land on Skills; a scaffolded source lands in Harness. Deploys never write back to the source, while joining and scaffolding write (ADR-0015).
_Avoid_: inventory path (too narrow — names only today's local-path form), connection.

**Connect gate**:
The single mandatory first-run moment — a welcome and the connect form — where the **Inventory source** is set; found and joined sources land on Skills, while a scaffolded source lands in Harness, and the gate is unreachable once configured (ADR-0015, #557). Registering targets and deploying are cockpit work, not part of the gate.
_Avoid_: wizard (the retired multi-step shape), onboarding flow, setup flow.

**Curated / Production-ready**:
The quality bar for anything in the **Released harness**: structurally valid, not repo-specific, and admitted through the loop at the moment it was needed — one primitive per promote, checked by the curator at **promote** (#623). The **Working harness** carries no such promise — a tag is where the promise is made (ADR-0021). In MVP1 the curator is one person (the owner) and the bar is written in the harness's own `CONTRIBUTING.md`. The path from contribution to curated is the future governed lifecycle.
_Avoid_: published, approved (those name the future lifecycle step, not the state).

**Curator**:
The person who keeps the Harness: reviews every **Proposal** on GitHub, merges it, and creates releases. In MVP1 the curator is one person (#1336).
_Avoid_: owner, admin, maintainer.

**Contributor**:
A person who uses the Harness's skills and proposes changes to it, deletions included. A contributor starts a change; only the **Curator**'s review lands it (#1336). Several contributors may propose the same skill; they share its one proposal branch (#1370). While one contributor's pull request on it is open, only that contributor proposes to it; the others wait until it is merged or closed (#1373).
_Avoid_: author (the Harness screen's role label, not a person), consumer (that names a repository).

**Bundle**:
A named set of primitives composed from the central inventory for scoped deployment (e.g. `frontend`, `engineering-stack`). The convenient unit to deploy together.
_Avoid_: skill group, category (that is the label that sorts skills and prompts), tag, profile, bundle in APM's sense (there it names the whole selectable package a target depends on — that is the **Harness**, ADR-0031).

**Deploy**:
The act of adding a primitive to a target's **Selection** so APM reproduces it from the central inventory at the **Target release** (ADR-0031). A deployed copy is also where an improvement may start: an edited copy of a skill this Harness deployed travels back through **Import skills** (**Already in the Harness**), or from its target on **Deploy-state** through **Import local edits**, then **Pending proposal** → **Propose change** → **Release** (ADR-0026).
_Avoid_: install (that is APM's verb for the mechanism), copy, sync.

**Unsupported deployment**:
A deployed APM lockfile entry whose package type Maestro cannot manage as the requested **Primitive**, even though APM materialized files in the **Target**.
_Avoid_: skipped entry (reader mechanics), failed deploy, successful deploy.

**Remove**:
The act of undoing a **Deploy**: the primitive disappears from each target and from that target's lockfile bookkeeping, via APM. Scoped to one or more targets — one action can retire a primitive from every target it is deployed to, walking them one at a time and reporting per target what happened. Scoped to targets either way: removing a deploy never touches the central inventory copy. A remove from Global takes the skill out of every **Global folder**.
_Avoid_: undeploy (constructed jargon), uninstall (APM's verb for the mechanism), delete (ambiguous with deleting from the central inventory).

**Skill restoration**:
Recovery of a locally deleted skill folder or prompt file in the Working Harness from the last local commit, without changing its proposal.
_Avoid_: undo deletion, which implies recovering the exact pre-deletion state; restore for returning a folder or file to the default branch, which is **Discard change**.

**Proposal**:
One skill's or prompt's change, or the operator's whole category list, offered for review: the branch **Propose change** or **Create pull request** on Categories in Settings pushed, and the pull request opened over it. A proposal ends when its pull request is merged; the branch itself may outlive it, and a later change to it on the default branch never revives it. Without a pull-request check, Maestro cannot see the end and reads the branch as before (#890).
_Avoid_: promotion (the mechanism), branch (the carrier, not the offer).

**Skill content**:
Everything inside a skill folder that the team means to share. Repository internals (`.git`) and files the operating system drops into a folder (`.DS_Store`, `._*`, `Thumbs.db`, `desktop.ini`) are not skill content: Import leaves them behind and the Harness ignores them (#890).
_Avoid_: files, tree (the mechanism that measures it).

**Target**:
Where a deploy lands. Two kinds: **local** (a consuming repo) or **Global**, the one user-level target. Global is one target on every machine, whatever its tools: one **Target release** and one **Selection** in the skills folder of every detected tool (ADR-0011).
_Avoid_: destination, environment; "a target per tool" (a detected tool is a folder Global writes to, not a target).

**Target release**:
The one Harness release every skill in a target's **Selection** is deployed from; a target has exactly one, except while a stopped Update leaves it **Update incomplete** (ADR-0031).
_Avoid_: pin (APM's mechanism), adopted release (a second name for the same thing), version (that is the tag's number, not the release).

**Selection**:
The skills a target follows from its **Target release**. Only **Deploy skill** and **Remove skill** change it; **Update target** moves it to a newer release and never changes it (ADR-0031). On screen: *deployed skills*.
_Avoid_: subset (APM's word for the mechanism), bundle, skill list.

**Chosen release**:
The release a target chose for an **Update target** that the deployment record does not show yet. Maestro remembers it from the moment the Update starts until the record names that release, so **Update incomplete** and **Retry update** survive a restart (ADR-0031).
_Avoid_: pending release in ADR-0031's sense (its first name for this release; **Pending release** now names only the Harness stage), in-flight release.

**Empty target**:
A target with nothing deployed to it yet — its deploy-state read cleanly and found zero primitives. Its own state, distinct from **Drift**'s "unknown" (a check that could not run) and from "in sync" (deployed primitives that all match the central inventory): an empty target has nothing to be behind, so a confirmed-empty deploy-state overrides the drift check. The first reading a freshly-registered consuming repo shows.
_Avoid_: unknown, uninitialized.

**Local deploy**:
A deploy scoped to one **consuming repo** — the primitive becomes available only inside that project.
_Avoid_: repo install, project-level.

**Global deploy**:
A deploy scoped to the user-level config of the AI coding tools the user actually has — the primitive becomes available across all of that user's work in those tools. The tools are **detected live** (ADR-0011): a machine with both Claude Code and Codex gets both tools' **Global folders**; a Claude-only machine gets only `~/.claude/skills`, and no `.agents` copy is written. The user does not choose the tools or folders. Every deploy, update and remove acts on all of them at once.
_Avoid_: system-wide, machine install, "always both tools" (the reversed pre-ADR-0011 rule).

**Global folder**:
The skills folder of a detected tool, which Global writes to. Several tools may read one folder. It is not a target: it has no release, Selection or action of its own (#1771).
_Avoid_: global target, tool target, tool row, tool config.

**Former Claude Code folder**:
A Claude Code skills folder the global lockfile still records copies in, after `CLAUDE_CONFIG_DIR` changed. Global no longer writes it; removing Global's last skill deletes its copies (ADR-0019 §9, #1973).
_Avoid_: old folder, leftover folder.

**Linked tool folder**:
The skills folder of a tool (`~/.claude/skills`, `~/.agents/skills`, or `.claude/skills` / `.agents/skills` in a consuming repo) when that folder itself is a link. apm refuses every Deploy, Update and Remove through it, so Maestro refuses first and asks for a real folder that contains the same skills (#1972).
_Avoid_: linked skills folder, linked Global folder, coding agent (for "tool").

**Linked skill folder**:
One skill's folder inside a tool's skills folder when that folder is a link. Maestro refuses a write through it and names the link to delete.
_Avoid_: symlinked destination.

**Hand-made skill folder**:
A folder in a tool's skills folder whose name is a selected skill but whose files the deployment record does not hold, usually one the user made. apm refuses every install that selects that name, so Maestro refuses first, with no consent, and asks to rename or move the folder, never to delete it (#1975). A folder Maestro set aside and put back for an Unfinished operation is not one: Retry takes it as **Unverified**, on consent. Otherwise it is not **Unverified**: that word belongs to a copy apm deployed._Avoid_: unmanaged folder, own skill, foreign copy.

**Consuming repo**:
A project that receives locally-deployed primitives from the central inventory.
_Avoid_: target repo (ambiguous with "target"), client repo.

**Consuming-repo registry**:
The explicit list of consuming-repo paths Maestro tracks to build the per-repo deploy-state view. User-maintained — Maestro adds nothing by scanning the disk. Resolves the "registry vs directory scan" question in favour of an explicit list.
_Avoid_: scan list, project index, workspace.

**Deploy-state**:
The answer to "what is deployed where, and at which version" — across consuming repos and across global tool configs. The view that restores the mental model APM scatters across lockfiles.
_Avoid_: status, adoption (adoption is the future team-scale framing of the same idea).

**Drift**:
The umbrella term for a deployed primitive that no longer matches the **Released harness**. Has two facets, surfaced by the deploy-state view: **Version drift** and **Content drift**. When unqualified, "drift" means the union; in a feature that only covers one facet, qualify it. Drift never measures against the **Working harness**: work that is merged but not tagged is not drift, it is the *Pending release* table on the Harness view (ADR-0021). The **Working harness** only names a drifted copy it already holds: **Edits in your clone** (#1786).
_Avoid_: staleness, out-of-sync.

**Version drift**:
A target whose **Target release** lags the latest tag on the **Released harness**. Detectable via `apm outdated`; the cockpit shows it as the **deployed → latest version pair** (e.g. `2.1.0 → 2.3.1`), read straight from `apm outdated`'s output — not a binary flag, and not a "versions behind" distance (ADR-0007). A release moves the tag for the whole Harness, so each selected skill has its own reading: a **changed skill**, whose tree differs between the two releases, and an **unchanged skill**, whose tree is identical at both. Only changed skills count in the target's Status hover card (ADR-0027, amended by ADR-0031).
_Avoid_: outdated (that is APM's word for the mechanism), behind skill (a skill has no release of its own; the target does).

**Content drift**:
A deployed primitive whose materialized files have diverged from the pinned tag's tree (edited or added locally). `apm outdated` does **not** detect it; deploy-time and remove-time refusal do (tree-diff, ADR-0003; a removal refuses it because apm 0.29.0 aborts part-way on such a copy, #775). A copy whose folder equals the skill at the **Chosen release** exactly is not content drift for an Update, whatever the old record says (#931).
_Avoid_: local edit, dirty.

**Shadow skill** _(future-relevance)_:
Any AI-instruction artifact in use outside the central inventory — personal dotfiles, ad-hoc rules, prompts kept in notes or chat history. The anti-pattern the team/org-scale version of Maestro exists to eliminate. Not an MVP1 concern (solo has no shadow problem yet).
_Avoid_: unofficial skill, rogue rule.

**Required / Optional primitive** _(future)_:
A required primitive deploys to everyone in scope without opt-in; an optional one is opted into by repo, role, or context. A governance concept that activates when Maestro serves a team, not a solo user.
_Avoid_: mandatory, default, extra.

## Screen names

The domain language above remains canonical in code and documentation. The
cockpit uses the fixed screen names below; one concept never gains different
names on different surfaces. Grammatical variants are allowed, and technical
details may name the exact APM mechanism or file.

| Domain term | Screen name | Rule |
|---|---|---|
| Harness | **Harness** | Use **Working Harness** or **Released Harness** when the state matters. |
| Central inventory | **Inventory** | Reserve **Inventory** for the whole collection and its sidebar heading. A sentence about the collection says **Inventory** (*Skill not in the Inventory*). |
| Inventory view | **Skills**, **Prompts** (later **MCP servers**, **Hooks**) | Each view is named by its type and listed under the **Inventory** heading. A sentence about the screen names the view (*Select Deploy skill on Skills*). |
| Inventory source | **Harness location** | Do not use *source* for the configured Harness location. The controls on that screen are **Re-read Inventory**, **Change Harness location** and **Set Harness location**. |
| Drift | **Behind** | A target's reading, stated in its **Status** column. On a skill's row it means one of the skill's targets is behind and the skill changed in the newer release; a skill has no release of its own. Use *an update is available* as explanation, not as a second status name. The `?` marker reads **Update check did not run**; *drift* never reaches the screen. **Behind** claims a newer release exists and nothing more (ADR-0027); where a worse reading takes a target's **Status**, its **Release** column and Status hover card still say it (#1811); the changed count beside it carries the content fact. *Older tag* is retired (ADR-0031). |
| Changed / unchanged skill | **Changed** / **Unchanged** | The two sections of the **Update target** preview, and the count in a target's Status hover card (`2 of 5 deployed skills changed`). Explain *unchanged* as *identical at both releases*; never *same content*, which is **Content drift**'s territory. |
| Version drift, skill absent | **No longer released** | The row reading for a selected skill whose name is absent from the latest release; the **Update target** preview lists it under **Removed by this release**. Never use *Deprecated*, which claims an intent the Harness does not record. |
| Target | **Target** | Prefer the concrete repository or tool name after the concept is established. |
| Deploy | **Deploy** / **Deployed** | *Deploy* is the action and *deployed* is the state; *install* is APM's mechanism. |
| Skill | **Skill** | Use `SKILL.md` only when the file itself matters. |
| Primitive | — | Name **skills, prompts, MCP servers and hooks**; use **items** only for a generic count. |
| Source (generic) | — | Name the concrete thing: **Harness location**, **original folder**, or **latest release**. |
| APM lockfile | **Deployment record** | Show `apm.lock.yaml` only in technical details. |
| Pinned version | **Deployed version** | Do not introduce *pin* as a user action or state. |
| Promote | **Propose change** / **proposed change** | *Propose change* is the action, the first item of its row's menu and the first button in the row's detail pane; the noun is a **proposed change**. Pushing alone does not mean a pull request exists or review has started. |
| Proposal recovery actions | **Update proposal** / **Create pull request** / **Reopen proposal** / **Withdraw proposal** | The row menu's four presses beside *Propose change* and *Open pull request*. *Update proposal* sends new content to the existing proposal; *Create pull request* opens the request a prepared branch has none of; *Withdraw proposal* closes the open request, if any, deletes the branch, and replaces the skill or prompt in the Working Harness with its copy in the next release; an added one disappears. Without an open request, only a branch whose every commit carries the author's git email can be withdrawn. Deployed copies remain unchanged. |
| Withdraw a merged change before release | **Withdraw from release** | In **Pending release**, pushes one commit to the default branch, without review, that makes the skill or prompt equal to the latest release: an added one leaves, an edit reverts, a deleted one returns, and a renamed one returns under its old name (ADR-0035). The Working Harness stays as it is: where the clone holds the change, as the merged commit or as the author's local copy, the item then sits under **Pending proposal** as *Not yet proposed*; a clone without it has nothing to propose. A clone that holds the merged change but is not on the default-branch tip is refused until the operator checks out the default branch and pulls (#2065). Deployed copies remain unchanged. On the `Categories` row it sets the whole categories file back to the latest release, or removes it where that release has none, so every categories change merged since then goes; the operator's own list stays, and the clone's file follows when it equals the withdrawn one (ADR-0036). Blocked while a categories pull request is open or GitHub could not be read. Use it instead of **Delete skill** or **Delete prompt** for a merged change not yet released. Never **Withdraw proposal**, which closes an open pull request. |
| Harness row | **Name** / **Status** / **Type** / **Change** / **Pull request** / **Also in** | The columns of the **Harness** table, one group per stage; band 2 states **Origin** and **Release** (#1731). The pull request number links to GitHub, and its hover card reads the request's state as **Open**, **Draft**, **Merged** or **Closed** (#994). |
| Effect of a Harness change | **Change** | The column and fact stating what merging does to the Harness: **Addition**, **Edit**, **Rename** or **Deletion**, the same four nouns on every screen; a group legend shows its count beside the same word. **Rename** appears only in **Pending release**; before merge a rename reads as one Addition and one Deletion. The row's **Status** hover card says it in one sentence: *This change adds {name} to {owner/repo}.*, *… edits {name} in …*, *… deletes {name} from …*, *… renames {old} to {name} in …*. The **Change** cell has a hover card only for a deletion, a replaced categories list and a rename whose old name is known. **Status** states only where the change stands. A pull request title opens with the matching verb and the type: *Add skill:*, *Edit prompt:*, *Delete skill:*. Never *Update* (taken by **Update proposal**, **Update target**) or *reason*: the column states what the change does, not why. |
| Local work awaiting proposal | **Pending proposal** | Local skill or prompt content differs from the current open or prepared proposal, otherwise from both the fetched Harness default branch and the commit the checkout shares with it (ADR-0021). |
| Open proposal | **Pending review** | A matching open pull request into the Harness default branch exists. Its status is **Draft**, **Waiting for review**, **Changes requested**, or **Approved, awaiting merge**, according to the verified facts. |
| Reviewer asked for changes | **Changes requested** | GitHub's review verdict on an open proposal. It survives an update to the proposal; only GitHub clears it. **Draft** outranks it when both apply. |
| Unreleased change | **Pending release** | This skill or prompt differs between the Harness default branch and the latest release. Explain as *Merged, not yet released*; approval alone is not a merge. A changed categories file is one change, the row `Categories`; a release with only that change proposes a patch, after which targets read **Behind** with a changed count of zero. |
| Harness default branch, to the author | **the next release** | What **Create a release** would publish now. Author-facing copy names it, never `main` or the default branch; only a notice that asks the author to repair git or GitHub names the default branch (#1731). |
| Harness skill deletion | **Delete** / **Deletion** / **Deleted** | *Delete* is the verb, *deletion* is the noun and the Change word, and *deleted* is the state. Use these forms throughout the Harness journey, including proposed deletions; never *remove* for this concept. The confirmation reads *Delete {skill}* and confirms with **Delete skill**. *Delete skill* always removes the folder from the Working Harness; when the skill is on the Harness default branch, **Propose change** then offers the deletion for review (#1335). |
| Harness prompt deletion | **Delete prompt** | The same words and journey as **Delete skill**, except that it removes the prompt's file, not a folder, and names no targets. **Prompts** keeps listing the prompt until the next release (#1590). |
| Discard an unproposed Harness edit | **Discard change** | After a confirmation, replaces a **Not yet proposed** skill folder or prompt file in the Working Harness with its copy in the next release. Deployed copies remain unchanged. Say *replace*, never *restore*: *restore* belongs to **Restore skill** and **Restore prompt** (Skill restoration). Never **Discard local edits**, which acts on a deployed copy (#1375). |
| Skill restoration | **Restore skill** / **Restore prompt** / **Restore {name}** | The action and confirmation button read **Restore skill**, or **Restore prompt** for a prompt; the dialog title reads **Restore {name}**. Never **Undo deletion**. |
| Proposal without a pull request | **Pull request missing** | A prepared proposal has no matching pull request, confirmed by a complete check. It is not Pending review. |
| Merged proposal, default branch not yet read | **Proposal merged** | GitHub merged the pull request and the Harness default branch has not been read since. It is the normal end of a review, so it carries no amber marking; the row leaves Pending review on the next read. Never **Pull request missing**, which claims no request ever existed. |
| Closed unmerged proposal | **Proposal closed** | A closed proposal still holds work not incorporated into the default branch. Keep it visible under Pending review. With no open pull request, the newest ended one (highest number) sets **Proposal merged** or **Proposal closed**, and the row links only it. |
| Another contributor's open proposal | **Proposed by {login}** | An open pull request on the skill's proposal branch whose author is not the signed-in `gh` user. Every action that writes to that branch or request waits until it is merged or closed; local edits do not. Without a complete pull-request check, nothing waits. |
| Ambiguous open proposal | **Multiple pull requests** | Several matching open pull requests remain; show their links without choosing one. |
| Stale Harness status | **Status out of date** | Previously verified information whose re-read failed; never present it as current. |
| Unknown Harness status | **Status unknown** / **Review status unknown** | No verified status is available; use the review-specific name when only review status is unknown. Unknown is not empty. |
| Unavailable review status | **Review status unavailable** | The pull-request check is unavailable; do not infer whether a proposal exists. |
| Freshness reading | **Read** | The one word for reading, on every screen: *Read 4 min ago*, *Not read yet*, *Read failed — never read*. Band 2 of Skills, Prompts, Harness, Deploy-state and Repositories ends with the read age, shown without the word *Read* (*4 min ago*, *last read 2 h ago* after a failure; its clock icon is named *Read*), while *Not read yet*, *Read failed* and *Offline* read in its summary; it dates the oldest reading behind the screen's statuses (on Skills, the skills read and every target read), and Deploy-state's **Compared** fact dates the same reading. Every table hover card, including those on Skills, ends with its read age (#1454). *Fetch* and *fetched* are retired from user-facing copy; they survive only as the wire field `lastFetchedAt` and the `fetched` / `fetch-failed` outcome values. |
| Re-read | **Re-read {screen name}** | The one re-read control on a screen, and the single action in that screen's failed-read notice: **Re-read Deploy-state**, **Re-read Skills**, **Re-read Prompts**, **Re-read Repositories**, **Re-read Harness**. *Refresh* and *Retry check* are retired — never on a control, never in a sentence. |
| Success announcement | **Toast** | A short-lived message that floats over the screen without blocking it; Maestro shows one only for a success the reader may miss, never a failure, never the only place a fact stands (ADR-0033, #1611). Never *snackbar*, *flag* or *pop-up*. |
| Release | **Release** / **Released** | *Release* is the action, *released* is the state, and *latest release* is the result. Where Maestro could not read the releases, the release reads **Unknown**, or **Release unknown** where no label stands beside it, never **Not released yet** (#2409). |
| Release dialog | **Create a release** / **Publish release for {repo name}** / **Publish release** | *Create a release*, in the Harness's band 1, opens the dialog; the dialog reads *Publish release for {repo name}*, the origin's last path segment, and lists every change under **Addition**, **Edit**, **Rename** and **Deletion**; *Publish release* confirms publication. References to either control use its exact label; *Plan release* is retired. Never a bare *Release* on a button or in the title. |
| Import menu | **Import** | The Harness band's menu button. Its two items, **Import skills** and **Import prompts**, each open one dialog that takes one or more; no control label ends in an ellipsis. Each row can take its own **Category**. After the import, the dialog shows the **Report**, for one row as for many, and **Import another skill** or **Import another prompt** empties the same dialog for the next import. *Import skill* and *Import prompt* are retired as menu items; they stay only as the confirm for one checked row. |
| Import dialog | **Import skills** | The Import menu item and its dialog's title. One folder path: a skill folder lists one row, a folder of skill folders lists one row each. The confirm counts the checked rows, *Import skill* or *Import {n} skills*. A skill keeps its folder's name; to change it, rename the folder first. |
| Import prompt dialog | **Import prompts** | The Import menu item and its dialog's title. It opens on **Paste text**; **Choose files** is the other source. The confirm counts the checked rows, *Import prompt* or *Import {n} prompts*. Each prompt lands as `<name>.md` in `.maestro/prompts` of the Working Harness. |
| Import, replacing | **Already in the Harness** | The group in **Import skills** or **Import prompts** for a row whose name the Working Harness already holds; it starts unchecked, reads *Replaces the one in the Harness* after its name, and checking it replaces that skill or prompt. A replaced skill lands under **Pending proposal**. The titles *Update a skill* and *Update a prompt* are retired. |
| The list a Harness carries | **Harness categories** | The category names and the sorting of skills and prompts in `.maestro/categories.yml` of the latest release. Categories in Settings offers to copy them. A Harness without the file or without a release has none, and Settings then shows no copy row; a file with an error shows its own notice and never reads as none. The operator's own list is *your categories* (ADR-0036). |
| The categories pull request | **Pull request to the Harness** / **Create pull request** / **Update pull request** | The row on Categories in Settings and its button. It pushes the operator's list as `.maestro/categories.yml` on the branch `maestro/list.categories`, built on the next release, and opens one pull request; the operator's list stays as it is. While the operator's own pull request is open (by GitHub login), the button reads **Update pull request**: it adds one commit with the current list to the same branch, and its dialog compares with the file on that branch. The row states where the operator's pull request stands, with **View on Harness**, says when the list differs from it, and waits for another contributor's open one. **Create pull request** also names the Harness row-menu recovery above. Never *Upload*. |
| Take over the Harness categories | **Copy** / **Add** / **Replace** | The row `Copy Harness categories` on Categories in Settings, its button `Copy` and its dialog's confirm `Copy categories`. One change to your categories, recomputed from the latest release on confirm and never undone; afterwards your list stays as it is when the Harness changes. **Add**, preselected, adds the names you lack and gives only a skill or prompt without a category its Harness category; your spelling of a name equal ignoring case stays. **Replace** makes your list exactly the Harness list, names, spelling and sorting; a skill or prompt the Harness does not sort has no category afterwards. When Replace deletes a category, moves an item or leaves one without a category, the dialog warns and the confirm is a danger button. The dialog groups the names under **Addition**, **Deletion** and **No change**. An empty list copies without the choice. An entry for an item the Harness does not hold is skipped. Never *Upload* or *sync*. |
| Prompt edit | **Edit prompt** | A prompt row's ⋮ item after **Copy prompt**, its pane's secondary button, and the confirm of the dialog *Edit {prompt}*. It reads the prompt from the Working Harness, never the Released harness, and rewrites its description and text there, keeping the other front matter keys. The name stays fixed (#1640). |
| Import prompt dialog, source | *Choose files*, *Paste text* | The dialog's two sources. *Choose files* opens the browser's own file input for one or more `.md` or `.txt` files, never the **Folder chooser**; the browser reads them, so no path reaches the server. *Paste text* adds one row, with **Name** and **Description** fields. |
| Import from a target | **Import local edits** / **Import {n} skills** | The Deploy-state target action that brings its skills' **Local edits** into the Harness as updates; the dialog reads *Import local edits from {target}*. It never adds a new skill; a skill it refuses can still come back through **Import skills** (#1249). |
| Consuming repo | **Repository** | Write it out in a sentence; *repo* stays only inside a control label. |
| Consuming-repo registry | **Repositories** | The screen that lists the registered repositories and registers a new one; the plural of **Repository**, and the third item in the cockpit's first navigation block (#991). |
| Register a consuming repo | **Register repository** | The one control that registers a repository, in band 1 of **Repositories**. It opens *Register a repository*: one **Folder path** field, one folder per registration, every refusal under the field (#991, #1009). |
| The sidebar's Harness button | **Harness menu** | The accessible name of the button naming the **Active Harness** and its release. It opens the menu that holds **Settings** (#991, #995, #1503). |
| Withdraw a registration | **Unregister** | Maestro stops tracking a registered repository; the folder and everything deployed in it stay as they are. Never *Remove* (a deployed primitive) or *Delete* (a Harness skill). The row's menu item is **Unregister**, the dialog reads *Unregister {name}* and confirms with **Unregister repository** (#1009). |
| Repositories row reading | **Ready** / **Folder missing** / **Not a Git repository** | The **Status** column on **Repositories**, beside **Repository**, **Folder path** and **GitHub**, read from the folder alone: *Ready* means the folder is there and is a Git repository. A release, a status and a skill count belong to **Deploy-state** (#1009), where a missing folder reads **Folder missing** too (#1934). |
| Harness, as the author's block | **Author** | The heading over the navigation block that holds the **Harness** screen. A heading only; the screen keeps the name **Harness**. |
| Preferences, configuration | **Settings** | The area outside the working screens, entered from the Harness button's menu; **Back to app** leaves it. Its pages sit under the sidebar heading *Personal* — a heading only. **Harness location** is its first page and keeps its name; **Appearance** holds how the cockpit looks (#995). |
| Dark mode, colour mode | **Interface theme** | The one setting on **Appearance**, under the section heading *Theme*. Its values are **System**, **Light** and **Dark**; *System* follows the operating system. Never *mode* or *colour scheme* (#996). |
| Scaffold | **Scaffold** / **Harness scaffold** | *Scaffold* is the action and *Harness scaffold* is the thing on offer; never *generate* or *initialise*. |
| Clone folder | **Clone** | The local copy of the Harness repository; in a sentence, **your clone**. Say **folder** for any other directory on disk. |
| `apm.yml` | `apm.yml` | Name the file in a `detail`, never in the sentence — the reader meets it in their own editor. |
| Bulk removal outcome | **Left alone** | A target the run did not remove, whether it refused or failed; never *skipped*. |
| Remove | **Remove** / **Removal** | *Remove* is the action, *removal* is the noun for the attempt and its outcome. These terms apply to deployed copies in targets; the Harness skill remains. Never call this *delete*. |
| Content drift | **Local edits** | The row reading and the Update preview's block for a deployed copy that differs from its record and from the **Chosen release**; the per-skill control in that preview is **Discard local edits** (#931). An edited copy whose folder equals the **Chosen release** is not **Local edits**, and neither is one that still equals its record. Each Global folder is checked on its own: one still equal to its record holds no work. On **Deploy-state** the release it is checked against is the latest release: a copy whose work was imported and released reads **Behind**, and a latest release that cannot be read leaves it **Local edits**. A copy that equals its skill in the **Working harness** reads **Edits in your clone** instead. |
| Content drift the clone holds | **Edits in your clone** | The reading for a deployed copy that differs from the latest release but equals its skill in the **Working harness**, from **Pending proposal** until the release; then it reads **Behind**. Equality on disk with the operator's clone earns it, committed or not; editing the copy again makes it **Local edits**. It names no stage. Neutral, like **Not deployed**; it asks nothing of the target. Overwriting or removing it still needs the consent **Local edits** needs, and **Import local edits** leaves it out. Its hover card reads *Your clone of the Harness contains these edits, but the latest release doesn't.* (#1786). |
| Skill whose name a hand-made folder already uses | **Hand-made skill folder** | The mark on a deployed skill's row, in the Attention family: a folder Maestro didn't create already uses the skill's name, so deploys, updates and removals on that target are refused until the folder is renamed or moved. It leaves the target's Status alone and is never **Unverified** (#2019). |
| Copy with no record to check it | **Unverified** | A deployed copy the record holds no hashes for, so nothing proves whether it carries work. Overwriting or removing it needs consent of its own, per skill and per tool (#952). The same word is the drift badge for a Harness the cockpit could not reach; the two are told apart by the row they sit in and by their hints, never by the word alone. |
| Consent to overwrite a copy | **receipt** | The server's proof that it read these copies, for this act, on this target, just now. Every refusal that consent can clear hands one back, and the reader's next attempt sends it. Content that changed since retires it: the act refuses again and restates the question with a fresh one (#952). Never a flag the reader sets. |
| apm's own record of what it wrote | **Deployment receipt** | The file apm keeps per target in `~/.apm/deployment-receipts`, with the identity of the home or project folder and the files it wrote there. apm refuses an install when that folder was recreated and a deployed file changed since; the notice then reads **Outdated apm file** and names the file to move. Only when the file name is unknown does the notice say *this target's deployment receipt*. Maestro never moves, edits or deletes it. Always the full term: **receipt** alone is the consent above (#2474). |
| Evidence that cannot be read | fails closed | A copy, record or release the cockpit could not read never passes as clean and never earns consent. The act refuses, and the way out is to make the thing readable (#952). |
| Deploy-state row | **Target** / **Status** / **Release** / **Skills** / **GitHub** | The columns of **Deploy-state**, one row per target: **Global** without a heading, then the repositories under the group header **Repositories**. A **Global** header shows only while no tool is detected, above the line that says so (#2459). Every table orders its columns the same way: checkbox, name, **Status**, secondary columns, **GitHub**, ⋮; the name column takes the rest of the width (#1456). **Release** holds `vX`, or `vX → vY` when a newer release exists; the Status hover card holds one reason, such as `N of M deployed skills changed in vY.` or `Changes in vY could not be read.`, and the read age; the detail pane holds the rest. The retired *Release head* stated the same on a card (#932, #993). |
| Adopt a release | **Update target** | The one control that moves a target's whole selection to the newest release, on every target, Global included; its dialog reads *Update {target}*. Never *Update targets*, and never *Update skill* on a row, which retires (#932, #1772). The preview's status badge for a release that changes no selected skill is **No content changes**. |
| Half-landed Update | **Update incomplete** | A target whose files sit partly on the **Chosen release** after an Update stopped; its badge and its notice read **Update incomplete**, and its control is **Retry update**, which runs the **Chosen release** again. *Mixed releases* is retired. Never a target that still holds per-skill dependencies, which reads **Pinned per skill**. |
| Per-skill dependencies | **Pinned per skill** | The status of a target whose skills were deployed one at a time, before it followed one release: a neutral Status with the line `3 skills at v0.3.1` and **Release not adopted** in its detail pane. It has no **Update target**; the way to one release is **Remove skill** for each skill, then **Deploy skill**. Deploy refuses such a target with the notice **Pinned per skill** (#933, #753). |
| Add to a selection | **Deploy skill** | From Skills, adds a skill to a target's selection at the target's release; an empty target pins the latest release. From a skill's detail pane it opens the bulk deploy dialog with that skill alone. **Update target** on a behind target's row in that pane prices the move with the skill — a second entrance to the same Update, never a second flow (#937, #1065). Bulk deploy never moves a release. |
| Manifest shape Maestro cannot edit | **Manifest not recognised** | The notice when the consumer's `apm.yml` holds anything other than one dependency on the **Active Harness** with a `skills:` list; nothing deploys until the reader fixes it by hand (ADR-0031). |
| Per-skill dependency beside the Harness dependency | **Per-skill dependencies in apm.yml** | The notice when a target's `apm.yml` holds the **Active Harness**'s dependency and also a dependency on a single skill of that Harness (a path through `.apm/skills/`). apm refuses the pair, so Deploy, Remove, **Update target** and every retry refuse before any write; the reader deletes the per-skill dependencies by hand (#1974). A target with per-skill dependencies only reads **Pinned per skill**. |
| Files outside the selection | **Extra files** | The fact in a target's detail pane when the deployment record holds files that belong to no selected skill; a fact to know, not an action to take (ADR-0031). |
| An operation that never finished | **Unfinished operation** | The durable record of what a Deploy, Remove or Update set out to do — target, Harness, operation, chosen release, previous and desired **Selection**, affected tools — written before the first mutation and cleared only once disk, the manifest and the deployment record agree with it. A matching tag alone never clears it, and it survives a restart. Its notices are **Deploy incomplete** with **Retry deploy**, **Removal incomplete** with **Retry removal** and **Update incomplete** with **Retry update**; a retry re-runs the saved release and Selection, and asks for local-copy consent afresh (ADR-0031, #951). |
| The last skill leaving a target | named uninstall | Removing the last selected skill empties the target through a named `apm uninstall` of the Harness dependency, never an empty `skills:` list, which apm refuses. Every other dependency and every hand-placed file survives it (#957). On Global it deletes the copies in every folder the lockfile records, an undetected tool's folder included (#1803). |
| Concurrent operation | **Target busy** | The notice when a deploy, removal or update is still running on the target; nothing runs until it finishes (#932). A Harness write blocked the same way reads **Harness busy**. |
| Overwrite a protected copy | **Overwrite and deploy** | The bulk deploy Report's button for a copy the deploy refused because it has local edits or is **Unverified**: on the held skill's own row, or in the footer where local edits held a whole Global run; never *Reinstall fresh*, *Re-deploy* or *Deploy again*. It sends the receipt the refusal handed back, never a force flag. The Deploy-state row has no such control: discarding is **Discard local edits** inside the Update preview (#932). |
| Up-to-date | **Up to date** | One skill's drift status. Never hyphenated on screen. |
| Inventory row reading | **Local edits** / **Edits in your clone** / **Behind** / **Unknown** / **Up to date** / **Not deployed** | The **Status** column on **Skills**: one badge per skill, the worst reading across its targets, in that order; an edited copy never reads **Up to date** or **Behind**. Its hover card marks each target as the detail pane does (#1435). *Unknown* is a check or a read that could not answer; nothing shows until every read has answered. **Targets** beside it counts the targets the skill is deployed to, `—` at zero (#992). |
| Badly named prompt | **Name not valid** | A finding on **Prompts**, ⚠ in the Attention family, for a prompt whose file name breaks the name rule: lowercase letters, digits and single hyphens. It blocks nothing; **Copy prompt** still works. The detail pane's warning reads **Prompt name not valid** (#1590). |
| View options | **Filter** / **Display** | The two icon-only controls in band 2 beside **Re-read Skills** and **Re-read Deploy-state**. **Filter** narrows by status (Deploy-state: also by kind) and carries the count of active filters; a band 2 count chip sets the same status filter; **Display** groups the rows (on Skills by status, worst status first) and switches columns off and on. |
| Search box | **Search Skills** / **Search Prompts** | The field in band 2 that narrows the rows to those whose name, description or category matches every typed word, best match first. It also searches a column that **Display** hides. **Filter** narrows by status instead. |
| Target roll-up | **In sync** / **Local edits** / **Folder missing** | A whole target's Status on **Deploy-state**. A registered repository whose folder is gone reads **Folder missing**, the Repositories word, in the Failed family, above every other reading; it is neither behind nor a failed read, so the sidebar's Deploy-state counter leaves it out (#1934). A target with an **Unfinished operation** reads its notice's heading, **Deploy incomplete**, **Removal incomplete** or **Update incomplete**, in the Attention family, above every other reading and never **In sync**; a target whose read failed stays **Unknown** (#1454). A target where any deployed skill has **Local edits** reads **Local edits**, below **Attention** and above every other reading (#1811). Global reads **Skills missing**, then **Not updated**, below **Local edits** and above **Edits in your clone**, **Behind** and **Pinned per skill**; **Edits in your clone** sits directly above **Behind** on every target; an **Unverified** copy leaves the target's reading alone (#1131). A single skill is **Up to date**, never *in sync*; a skill row in the target's pane carries one mark, first match wins: **Local edits**, **Missing**, **Not updated**, **Hand-made skill folder**, **Unverified**, **No longer released**, **Edits in your clone**, **Behind**, **Up to date** (#993, #1811, #1786, #2019); **Missing** and **Not updated** come from Global's written folders and show in the Global pane only. A target row in a skill's detail pane on Skills carries the same mark without those two, or the target's unfinished-operation word (#1454). A band chip counts each row's top reading only, so a Global that reads **Local edits** leaves **Skills missing** and **Not updated** out of the band (#1811). **Attention** colours a target's reading only; it never changes which skills a bulk deploy plans (#792). |
| Global folder on screen | the folder's path / **Writes to** | On **Deploy-state**, each **Global folder** Global writes is a read-only row under the one Global row: its muted path and, in place of a mark, why it needs attention, as counts worst first: `2 skills with local edits · 1 missing · 1 not updated`. With no count above 0 it reads the word its pane row shows: **Up to date**, muted, where every copy is at the **Target release**, none missing and none edited, never **In sync**, the word for a whole target (#2459). In the Global pane, a folder row also counts its skills per reading, and a skill row that deviates names its folder in place of the version, or `Both folders`, `{n} folders` or `All {n} folders` (#1811). A folder Global does not write has no table row; the pane lists it muted, with `Codex not detected · not written` or `Former Claude Code folder · not written`, and it counts in no skill row's mark or folder count (#1811). An undetected tool's folder keeps its row, as `2 copies differ · Codex not detected`, only while its copies differ and Global reads **Not updated** (#2459). Every Global dialog lists the folders it writes under **Writes to**; Remove of Global's last skill also lists, muted, an undetected tool's folder that holds a copy, `Codex not detected`, because its named uninstall deletes that copy (ADR-0011, #1803). A detected tool's name appears only in the Global pane, as `Read by {tools}`, with no full stop (#1811); `~/.apm` never reaches the screen (#1772). |
| Folder lacking skills | **Skills missing** | ⚠ in the Attention family, on a **Global folder**'s pane row and the Global row, for a folder that lacks skills of Global's **Selection**, such as a tool installed after the last deploy. The pane reads `{n} of {m} deployed skills are missing in {folder}.` It has no action yet (#1284) and does not reach **Skills** (#1772). In the Global pane, the skill row itself reads **Missing** and names the folder (#1811). |
| Folder left at an older release | **Not updated** | ⚠ in the Attention family, on a **Global folder**'s pane row and the Global row, for a folder holding an unedited copy that is not the **Target release**, such as one a narrowed install skipped. The read compares each copy with the **Target release**'s files, not only its record. The hover and pane name the release the copy is still at, `code-review in ~/.agents/skills is still at v1.0.0, but the Target release is v2.0.0.`, or name none where no older release matches. The Global row alone also reads it where an undetected tool's folder holds a copy of a selected skill that differs from the **Target release**; its muted pane row counts its copies, `2 copies`, and Maestro never deletes them (#1801). Not **Behind**, which means the **Target release** itself lags. In the Global pane, the skill row itself reads **Not updated** and names the folder; its hover is the pane's sentence for that one copy (#1811). No action yet (#1284). |
| Copies of one skill that differ | **Copies differ** | The heading `Copies differ`, with its count, of the block in *Import local edits from Global* for a skill whose copies in two or more **Global folders** carry **Local edits** and differ; the reader selects one copy to import. Never a Status: the rows keep **Local edits** (#1773). |
| System folder picker | **Folder chooser** | The operating system's own window that **Browse** opens beside a folder field; never *picker* or *dialog* on screen. Where the computer has none, **Browse** is absent and the field takes a typed path (ADR-0032). |
| Read failure | **Couldn't read** | The heading of a notice for a read that failed says `Couldn't read {the thing}` — never *load*. The way out is the screen's **Re-read** control, never *Reload the page*. |
| Browser reload | **Page** | Say *Reload the page*; never *screen* or *reload the view* for the same act. Only a request-shape message asks for it; a failed read never does. |
| Symbolic link | **Link** | A linked skill directory is a **linked skill folder**; *symlink* never reaches the screen. |
| Directory | **Folder** | One word for the concept, on every surface. |
| Skill detail pane | **{name} detail** | The pane is named after the skill it shows; its close control is **Close {name} detail**. |
| A target in a skill's pane | **Remove from target** / **View Deploy-state** | A target row's ⋮ in a skill's detail pane: **Update target** where the skill reads **Behind** there, or **No longer released** on a target that follows a release, **View Deploy-state**, which opens that target's row, and **Remove from target**, Global included; Global is one row, and its dialog names the folders under **Writes to**. The foot holds **Deploy skill** and **Remove from all N targets**; N counts the targets the removal covers, Global once (#1065, #1436, #1772). |
| Bulk staging | **Bulk deploy** | The checkbox selects a skill **for bulk deploy**; the floating selection bar reads `N selected` and its control is **Deploy skills**, which opens the dialog that runs the deploy and shows its Report. Never *Staged for bulk deploy*. |
| Copy on the other scope | **Already deployed elsewhere** | The group in **Deploy skills** for a chosen skill that Global holds while the target is a repository, or that a registered repository holds while the target is Global, and that the target lacks. Each row names where the copy is and has a checkbox that starts off; Deploy skips an unticked skill, and the Report lists it under the same name. Two repositories that hold one skill never count (#1283). |

The three Harness stages have no additional group name. One skill may appear in
all three when each row represents different work; ordinary explanation may say
*your changes*. Independent stage memberships are ADR-0021 point 10; the review
facts behind them are read through `gh` (ADR-0029). Implementation belongs to
the author journey spec.

### Jargon the screen keeps

An inherited tooling term the reader already types stays in the sentence; a
Maestro invention is explained on first use.
Decided so far:

| Word | Call |
|---|---|
| `frontmatter` · `working tree` · `default branch` · `origin` · `partial clone` · `symbolic link` · `hard link` · `MiB` | Kept. Git and packaging terms the reader reads in their own tools. |
| `SKILL.md` · `apm.yml` · `apm.lock.yaml` | Kept where the instruction acts on the file; otherwise **deployment record**. |
| `slug` | Dropped. Write the rule instead: *lowercase letters, digits and single hyphens, like code-review*. |
| `tag` | Kept, but only inside a `detail`. |

## Relationships

- The **central inventory** (the operator's Harness repository) contains many **Primitives** (skills, prompts, MCP servers, hooks).
- A **Bundle** is composed from primitives in the central inventory; a primitive belongs to zero or more bundles.
- **Maestro** (the product, the `maestro` repo) is separate from the central inventory it conducts; one Maestro can conduct any inventory.
- A **Target** — either **local** (a consuming repo) or **Global** (written to every **Global folder**) — follows one **Target release** with one **Selection**. A **Deploy** adds to the selection, a **Remove** takes from it, and **Update target** moves the whole selection to a newer release. The mechanism is **APM**.
- **Deploy-state** is the aggregate of every target's release and selection across consuming repos and Global; **Drift** is a target lagging the central inventory.

## Flagged ambiguities

- "Skill" is overloaded across vendors. Maestro's canonical primitive set targets Claude Code and Codex; qualify the term when talking to other ecosystems.
- "Central" means *curated/production-ready*, not merely "stored in one place." A draft is not central until curated.
- "Deploy" (Maestro's verb, intent-level) vs "install" (APM's verb, mechanism-level) are deliberately distinct. Don't collapse them.
- "Dashboard" vs "cockpit": prefer **cockpit** in docs because the value is steering, not only viewing.
- "Where Maestro runs" (the cockpit's own host — your laptop in MVP1, possibly a VPS later) is **not** a **Target**. A Target is where a *primitive* is deployed (a consuming repo or Global); Maestro's hosting is about the product itself. Don't conflate them. See ADR-0002.

## Open design questions

Named but not yet specified (surface, don't bury):

- **Bundle nesting** — flat for now; revisit if a real need surfaces.
- **Bundle-level metadata** (description, owner, ordering) — reserved, not built yet.

Resolved (kept for traceability):

- **How Maestro discovers consuming repos** — resolved during roadmap 01 (2026-06): an explicit **Consuming-repo registry**, not a directory scan.
- **Whether APM supports global deploy** — resolved: native via user scope `~/.apm/` (own `apm.lock.yaml`; `-g` flag on `install`/`outdated`). Maestro drives it, does not add it.
- **Which tools a global deploy targets** — resolved during roadmap 01 (01.2, 2026-06) as "always both Claude Code and Codex", then **revised by ADR-0011**: a global deploy writes to the **Global folders** of the tools **detected present** on the machine (both, or just one), still with no manual per-tool choice. The "always both" rule is superseded; single-tool machines no longer get a dead `.agents` copy. Local (per-repo) deploys are unaffected.
