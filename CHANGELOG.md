# Changelog

## v0.1.6 — 2026-12-27

### New Features
- **Made Maestro work on Windows.** You can connect or create a Harness, register repositories and import skills and prompts. Deploy, Update and Remove work on Windows too, also when Claude Code's skills folder sits outside your home folder. (#2328)
- **Extended the supported APM versions to 0.40.3.** Maestro works with APM 0.39.1 to 0.40.3. (#2264)
- **Put the worst targets first in the Status hover card.** The card on Skills opens with the skill's state and next step. The detail pane lists targets in the same order. (#2273)
- **Added motion in more places.** Dialogs, tooltips and the message in an empty table fade in, and menu buttons respond when you press them. Motion stays off when your system asks for reduced motion. (#2260)

### Improvements
- **Read the Harness with fewer git commands.** (#2328)

### Bug Fixes
- **Stopped calling untouched skills edited on Windows.** Git for Windows can change the line endings of files it checks out. Maestro showed those copies as Local edits and offered to import them. Update and Remove no longer ask about a copy that differs only in its line endings. (#2328)
- **Compared imported skills byte for byte.** Import could miss a small change in a file that isn't text, such as an image. (#2328)
- **Read the home folder APM uses on Windows.** Maestro could look in another folder, and then showed deployed skills as missing. (#2328)
- **Kept the Windows folder chooser in front of the browser.** (#2280)
- **Made saving safer on Windows.** Two saves of the same file at once no longer fail, and Maestro refuses to copy a skill file through a link. (#2328)
- **Showed whole values at the top of each table screen.** A narrow window cut counts and versions, so 31 skills could read as 3. A value that doesn't fit now leaves as a whole. (#2273)
- **Kept the detail pane inside the window.** A long skill name pushed its buttons out of view. The name is now shortened, and a tooltip shows it whole. (#2273)
- **Gave the selection bar even buttons and two tidy rows on a narrow window.** (#2273)
- **Counted edited copies in the Behind fact on Skills.** (#2273)
- **Replaced Corepack with npm for installing pnpm.** Node 25 and newer no longer include Corepack. Run `npm install --global pnpm`. The start script asks for pnpm 10 or newer. (#2328)

## v0.1.5 — 2026-12-18

### New Features
- **Made Global one target with its folders.** Deploy-state used to show a row per tool. It now shows one Global row, with each Global folder under it by path, such as `~/.claude/skills` and `~/.agents/skills`. Global's detail pane says which folder holds which problem: a word and counts per folder, and the folder beside each skill that needs work. (#1809, #1839, #1924, #1928)
- **Added importing and proposing several skills and prompts at once.** The Import menu now holds Import skills and Import prompts, and each takes one item or many. Select rows under Pending proposal, then select Propose changes. Each item still gets its own pull request. An empty Harness screen offers the same Import menu. (#1842, #1884, #1889, #2139, #2140)
- **Added shared categories.** A Harness can now carry one list of categories for the team. In Settings › Categories, select Copy from Harness to take that list, or Propose to Harness to send yours back as a pull request. The first screen offers Copy Harness categories too. (#1919)
- **Added search by name, description and category.** The search box on Skills and Prompts puts the best match first and marks it. Word order doesn't matter, and a small typo still finds the row. (#2231)
- **Kept the view in the address.** Filters, grouping, hidden columns and the open detail pane now live in the URL. A reload or a shared link opens the same view. (#2239)
- **Showed a waiting deletion on Skills and Prompts.** A skill or prompt whose deletion still waits for review or release now says so in its detail pane and Status hover card, with the next step. Skills and Prompts stop offering Deploy skill and Edit prompt for it. (#2150, #2208, #2209)
- **Added two readings for deployed copies.** A copy that your clone of the Harness already contains reads Edits in your clone, not Local edits. A folder Maestro didn't make that uses a skill's name reads Hand-made skill folder, not Unverified. (#1864, #2036, #2038, #2186)
- **Added motion.** Rows glow when their status changes, the status dot pulses while a write runs, the detail pane slides in and the counts at the top roll. Motion stays off when your system asks for reduced motion. (#2107, #2252)
- **Made every pane and dialog name its next step.** Each sentence names the control to select. Each local-edits reading has one short next step on every screen. Update target now sits in the foot of a target's detail pane, after the sentence that asks you to import local edits first. Harness rows name the change as Addition, Edit, Rename or Deletion. (#1922, #1964, #2063, #2066, #2116, #2137, #2174)
- **Made empty screens say how to begin.** Skills, for example, tells you to select Import skills on the Harness screen. (#1952)
- **Showed the whole value in a Deployed to hover card.** The mark on each row opens it, and paths show in a monospace font. (#1925, #1929)

### Bug Fixes
- **Refused writes that apm would break halfway.** Since apm 0.38.1, some deploys failed after apm had already changed files, which left an Unfinished operation. Maestro now refuses them first and says what to fix: a Hand-made skill folder, a tool folder that is a link, a per-skill entry an older Maestro left in `apm.yml`, or a Remove while a skill that stays has Local edits. When you agree to replace a copy, Maestro moves it aside first and puts it back if the install fails. (#2012, #2016, #2017, #2022, #2049)
- **Stopped Propose changes from hanging.** The dialog now follows a run on the server and keeps working through a cockpit restart. A pushed branch without a pull request reads Pull request missing. (#2070, #2190)
- **Stopped Maestro from moving your clone.** Reading the Harness used to fast-forward your clone. Maestro now reads the team's state from what it fetched and leaves your checkout alone. Withdraw from release works from any checkout. (#2062, #2109)
- **Followed `CLAUDE_CONFIG_DIR`.** Global now reads and writes Claude Code's skills folder where you set it, and Remove finishes after you switch folders. (#1875, #2014)
- **Fixed pull request status on busy Harnesses.** Maestro read only the newest 100 pull requests of the repository. It now reads them per proposal branch. (#2162)
- **Stopped a false Not updated on skills with Python files.** apm never deploys `__pycache__` folders or `.pyc` files, so Maestro skips them when it compares copies. (#2054, #2058)
- **Detected Codex when you only ran `codex exec`.** (#1977)
- **Pointed a deploy to a Behind target at Update target.** It used to refuse as Harness copy unreleased. (#1847, #2157)
- **Let Import and Delete skill through unless your clone holds work found nowhere else.** (#2170)
- **Showed Folder missing for a registered repository whose folder is gone.** (#1967)
- **Removed "Package also behind" from a target that deploys the whole Harness.** (#2040)
- **Fixed the Deploy skills Report heading.** It counted skills under Already up to date as deployed. (#2152)
- **Named each refused target in Remove with its detail pane reading.** (#2163)
- **Kept a closed detail pane closed on the Harness screen.** (#2241)
- **Stopped table screens from scrolling into empty space.** (#2118)
- **Stopped the Name column from shrinking for a moment when a detail pane opens.** (#1932)
- **Kept tooltips and menus clear of other controls.** Tooltips open below their control, none opens when Maestro moves focus itself, and the category menu no longer jumps sides while you type. (#2115, #2119, #2146)
- **Fixed dialog and pane sentences that named the wrong control or said too much.** Dialog descriptions are at most two sentences, and Harness dialogs say what each change does. (#1873, #1953, #2110, #2173, #2192)
- **Showed the replace choice under Name in Import prompts.** (#2179)
- **Kept browser translation off paths, versions and commands.** (#2237)
- **Hid developer details in request errors.** (#1855)

## v0.1.4 — 2026-11-02

### New Features
- **Added prompts to the Harness.** Prompts your team reuses can now sit next to skills and go through the same proposal and review. Import one you already use, edit it in place, or add a filled-in example so a teammate sees what a good result looks like. To start, select Import prompt on the Harness screen. (#1605, #1617, #1682, #1750)
- **Added Withdraw from release.** Sometimes a change merges and then turns out wrong. You can now take it out of the next release in one step, without another review round. Look for it on rows marked Pending release. (#1697, #1737)
- **Made Withdraw proposal undo the whole proposal.** It now closes the pull request, deletes the branch and undoes your change in the Harness. It also works when the pull request is already closed or gone, as long as every commit on the branch is yours. (#1671, #1672)
- **Added categories.** You can now sort skills and prompts into categories you make yourself. Create them in Settings › Categories, then choose Set category on a skill or prompt. (#1726)
- **Added a reason to every greyed-out button.** A button you can't use keeps its normal label. Hover over it or tab to it, and the tooltip names what blocks it. Screen readers read the same reason. (#1632, #1662)
- **Named the skills a deploy would overwrite.** When a deploy stops on local edits, it now lists every skill that Deploy again would reset, so you know whose work you're about to replace. (#1679)
- **Blocked releases with a `SKILL.md` in the Harness root.** Create a release and Publish release now refuse and tell you why. (#1653)
- **Made the confirmation dialogs match.** Delete, Discard change, Restore and both Withdraw dialogs now share one layout and say what will change. (#1715)
- **Made success messages consistent.** Delete skill from a detail pane, for example, now confirms on the Harness screen like the other actions. (#1663)
- **Linked the logo to Deploy-state.** Re-read Inventory is now an icon button that refreshes Skills, Prompts and the Harness together. (#1694)

### Improvements
- **Cut git fetches.** Maestro now fetches each Harness once instead of once per repository, and stops an `apm` command that hangs. (#1548)

### Bug Fixes
- **Stopped global deploys from deleting skills other tools read.** On a computer with Codex but no Claude Code, a global deploy removed skills that Cursor, OpenCode and Devin Desktop use. It now leaves them in place. (#1681)
- **Refused symlinked prompts and skills.** Delete and Discard change used to report them as "already gone". (#1652)
- **Made Re-read Harness always fetch.** A tag pushed right after a deploy now shows up. (#1647)
- **Fixed the status of a skill with several closed pull requests.** The row now follows the newest one. (#1665)
- **Cut repeat pull request reads from GitHub.** (#1739)
- **Stopped the Status card from opening when you close a detail pane with the mouse.** (#1741)
- **Stopped screen readers from reading some button names twice.** (#1619)

## v0.1.3 — 2026-10-12

### New Features
- **Grouped Inventory views in the sidebar.** The Inventory screen is now **Skills**, the first view under a new **Inventory** heading. It lives at `/inventory/skills`. (#1512)
- **Restyled the Harness button in the sidebar.** It shows a letter mark, the Harness name and the release. It no longer shows the skill count. (#1507)
- **Showed each table screen's data source, read age and status counts.** The second row of each table screen states where its data comes from and how old it is. A dot shows the worst status on the screen, and each count works as a status filter. (#1484, #1498)
- **Moved actions that remove or delete behind ⋯ in detail panes.** The pane foot now fits on one line. (#1488)
- **Made Skills work by keyboard and screen reader.** You can use the table and the detail pane without a mouse, and screen readers announce them. (#1473)
- **Made bulk deploy ask for a target first.** The dialog shows what will change before you deploy. (#1472)
- **Showed each target's real state on Skills.** A locally edited copy reads **Local edits** everywhere, and the detail pane explains the skill's state. (#1466)
- **Used one hover card and name cell on every table screen.** Names and hover cards look and work the same on each screen. (#1462)
- **Made a Contributor wait on another's open proposal.** While another Contributor's pull request is open on a skill's proposal branch, you can't write to that branch. (#1429)
- **Showed the kind of change on each Harness row.** Each row says whether it adds, edits, renames or deletes a skill. (#1426)
- **Set names and technical values apart in sentences.** Names show in medium weight. Versions, tags, paths and commands show in a monospace font. (#1416, #1422)
- **Added Group by Status to Deploy-state.** **Display** groups targets by status, worst first. A target that has not been read yet shows under **Not read yet**. (#1406)
- **Shortened cockpit copy.** Each screen, dialog and notice now says one thing. (#1398)
- **Added Discard change to the Harness.** A **Not yet proposed** row can go back to the skill's copy on the default branch. (#1397)
- **Split deleting a released skill into two steps.** **Delete skill** removes the folder from your clone. **Propose change** then opens a pull request titled `Delete skill: {name}`. (#1387)

### Bug Fixes
- **Fixed the More toggle in the detail pane.** A long description now folds to three lines. A linked Origin no longer starts with `github.com/`. (#1508)
- **Stopped the Harness name from taking a repository's label.** (#1502)
- **Marked each dropped skill on a root-package target.** A skill the latest release dropped reads **No longer released**. **Update target** removes it. (#1501)
- **Set skill names in the UI font in the Discard, Withdraw and Restore dialogs.** (#1489)
- **Removed retired words and controls from cockpit copy.** Eleven strings used old screen words, and three told you to use a **Deploy again** control that no longer exists. (#1331, #1469)
- **Made removal copy on Skills match what happens.** The Remove dialog and report state the real counts and next steps. (#1467)
- **Made Deploy-state, Skills, Repositories and Harness behave the same.** Row menus, blocked buttons and dialogs work the same way on all four screens. (#1465)
- **Made Deploy-state copy say what its controls and statuses do.** Dialog labels no longer use spaced capitals. (#1430, #1432)
- **Fixed gray blocks behind versions in warning and error boxes.** (#1428)
- **Stopped crafted inputs from stalling the server.** A long, crafted connect input or git origin can no longer stall the server. (#1377, #1412)
- **Named the Harness in the Delete skill dialog.** The dialog says where the skill stays and how to delete it there too. (#1410)
- **Showed a failed retry of an unfinished operation.** The target's pane shows a notice with the retry as its action. (#1405)
- **Fixed Update target when you edited a skill the new release drops.** The update removes that skill's copies and then finishes. (#1401)
- **Kept the Import local edits dialog open after a change.** A click outside no longer closes it once you changed a check. (#1345)
- **Stopped Harness git reads from hanging.** Each read now times out after 60 seconds and never asks for input. (#1330)
- **Showed a report row's redeploy as busy while it runs.** **Deploy {name} again** reads **Deploying…**, and the bulk deploy report can't be closed during that deploy. (#1329)

## v0.1.2 — 2026-09-30

### New Features
- **Added Import local edits on Deploy-state.** A Repository or the global target with skills reading **Local edits** offers **Import local edits…**. One dialog lists the skills, and each one you confirm lands in the Harness as a Pending proposal. Skills that would undo newer Harness changes stay unchecked, and refused skills say why and what to do next. (#1264)
- **Imported local edits from a single skill row.** A skill row reading **Local edits** offers **Import local edits…** in its ⋮ menu and opens the same dialog for that one skill. (#1274)
- **Placed target pane actions beside their reason.** **Retry** shows in the unfinished-operation notice, **Update target** sits beside Latest release, and the pane's main button follows the target's state. (#1273)
- **Showed the full notice per row in the bulk deploy report.** Each failed or attention row now says what happened, what was not installed and which control to use next, in the same words as the detail pane. (#1262)

### Bug Fixes
- **Made the remove check strict.** An unreadable or unknown answer from the remove check now shows as a failed check instead of passing as safe. (#1296)
- **Carried the full Octicons MIT licence text.** `THIRD-PARTY-NOTICES.md` now holds the licence itself, not a link. (#1297)

## v0.1.1 — 2026-09-27

### New Features
- **Unified every cockpit dialog.** All twelve dialogs share one header with a ✕ close control, and show `Cancel` before an action runs and `Close` once it has an outcome. (#1251)
- **Dropped the empty Pending proposal group from the Harness.** A Pending proposal stage with no rows no longer draws an empty line on the table. (#1248)
- **Explained each failed skill after an update.** The Update result lists the worst problems first and tells you, per skill, what went wrong and what to do next. (#1247)
- **Added a close control to outcome notices.** The Release published and Skill restored notices on the Harness can now be dismissed. (#1245)
- **Cleared the Inventory selection after a deploy.** Closing a deploy's Report empties the selection, so the bar no longer offers the same deploy again. (#1244)
- **Closed the detail pane on an outside click.** Clicking outside the pane closes it on Deploy-state, Inventory and Harness; clicking another row moves it. (#1243)
- **Simplified Harness headers and the newer-release line.** Headers no longer show a routine read age, and the release line now reads `New release available: <release>. N of M deployed skills changed.` (#1240)
- **Applied the Maestro logo.** The app header, favicon, README and GitHub assets now carry the same mark. (#1210)
- **Opened Import's new skill in the Harness.** A successful import closes the dialog, selects the new Pending proposal row and opens its detail pane. (#1203)
- **Opened the system folder chooser on Windows.** Browse now works on Windows as it already did on macOS. (#1200)

### Bug Fixes
- **Listed only truly new skills as new in an update.** The Update preview no longer shows skills the target's current release already had under "New in this release". (#1242)
- **Counted an update complete only when every tool has its copy.** A skill missing in one tool now leaves the update unfinished and offers **Retry update**. (#1238)
- **Refused a linked skill folder before an update runs.** Update stops before APM when a skill folder is a symlink, and names the linked path to remove. (#1227)
- **Read a released local copy as Behind, not Local edits.** A copy whose changes were imported and released now shows the right status on Deploy-state. (#1214)
- **Opened the right row from Repositories.** **View Deploy-state** now opens that repository's row with its detail pane. (#1211)
- **Kept table names readable on a narrow panel.** Secondary columns hide first, so the name column stays wide enough to read. (#1208)
- **Kept Harness facts readable at narrow widths.** Origin, Released and Branch no longer overlap on a small or zoomed screen. (#1207)
- **Softened page lines.** Panels and rows draw on quieter border colours, so floating layers stand out. (#1202)
- **Showed pre-releases in the README release badge.** The badge now finds `v0.1.0`. (#1195)

## v0.1.0 — 2026-09-26

First alpha release. Alpha: skills work today; hooks and MCP servers are not supported yet, and breaking changes can land between releases.

- **See every skill in one screen.** Maestro is a local web app that shows each skill you have, where every copy is deployed and which copies are behind.
- **Deploy and update skills.** Copy one skill at one released version into a project or your global folder, and update a target when the Harness has a newer release.
- **Share skills with your team through a Harness.** A Harness is a GitHub repository of shared skills. Import a skill you wrote, propose the change as a pull request, then publish a release.
- **Built on APM.** APM does the installing, pinning and tracking; Maestro reads its lockfiles and runs its commands.
- **Runs on your machine only.** The server listens on `127.0.0.1` and stores no tokens.
