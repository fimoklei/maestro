import type { LocalEditsRefusal } from "@maestro/core";
import { NO_LOCAL_EDITS } from "../deploy-state/import-local-edits-copy";
import { REASON } from "../deploy-state/reason-copy";
import { CHANGE_LOCATION_STEP } from "../settings/settings-copy";
import { IMPORT_LOCAL_EDITS } from "../ui/control-labels";
import { CLOSE } from "../ui/dialog-copy";
import type { NoticeCopy, Problem } from "../ui/notice";
import { LINK_IN_HARNESS } from "./notice-copy";

const AGAIN = `then select ${IMPORT_LOCAL_EDITS} again.`;
const COPY_YOURSELF = "Copy the changed files into your clone yourself.";
const NOTHING_COPIED = "Nothing was copied.";
const NOTHING_IMPORTED = "Nothing was imported.";

const LOCAL_EDITS_REFUSALS: Record<LocalEditsRefusal, NoticeCopy> = {
  "not-configured": {
    label: REASON["inventory-not-configured"],
    message: `${CHANGE_LOCATION_STEP}, ${AGAIN}`,
  },
  "destination-unsafe": {
    label: LINK_IN_HARNESS,
    wholeRun: NOTHING_COPIED,
    message: `Make the clone's skills folder a real folder inside it, ${AGAIN}`,
  },
  "source-unreadable": {
    label: REASON["deployed-unreadable"],
    wholeRun: NOTHING_COPIED,
    message: `Make the folder readable, ${AGAIN}`,
  },
  "outside-root": {
    label: "Folder out of reach",
    message: COPY_YOURSELF,
    detail: "Maestro reads only inside your home folder.",
  },
  "deployed-copy": {
    label: "Copy from another Harness",
    message: "Make the change in that Harness.",
  },
  "origin-unproven": {
    label: "Origin not recorded",
    message: COPY_YOURSELF,
    detail: "The deployment record doesn't name the copy's Harness.",
  },
  "missing-manifest": {
    label: "No SKILL.md",
    message: `Put SKILL.md back, ${AGAIN}`,
  },
  "invalid-frontmatter": {
    label: "Couldn't read the SKILL.md frontmatter",
    message: `Fix the SKILL.md frontmatter, ${AGAIN}`,
  },
  "empty-description": {
    label: "No description in SKILL.md",
    message: `Fill in the description in SKILL.md, ${AGAIN}`,
  },
  "nothing-to-carry-back": {
    label: "Changes already in the Harness",
    message: "See the skill on the Harness screen.",
  },
  "invalid-name": {
    label: REASON["invalid-name"],
    message: COPY_YOURSELF,
    detail: "The Harness can't use the skill name in the deployment record.",
  },
  "name-taken": {
    label: "Skill name taken",
    message: COPY_YOURSELF,
    detail: "The Harness already contains a skill with the same name.",
  },
  "not-found": {
    label: "Deployed folder not found",
    wholeRun: NOTHING_COPIED,
    message: `Select ${CLOSE}, ${AGAIN}`,
  },
  "not-a-directory": {
    label: "Deployed copy no longer a folder",
    wholeRun: NOTHING_COPIED,
    message: `Select ${CLOSE}, ${AGAIN}`,
  },
  "destination-exists": {
    label: "Folder already there",
    message: COPY_YOURSELF,
    detail: "The Harness already contains a folder with the same name.",
  },
  "unsafe-link": {
    label: "Symbolic link in the skill folder",
    wholeRun: NOTHING_COPIED,
    message: `Replace the symbolic link in the skill folder with a real file, ${AGAIN}`,
  },
  "hard-linked-file": {
    label: "Hard-linked file in the skill folder",
    wholeRun: NOTHING_COPIED,
    message: `Replace the hard-linked file in the skill folder with a plain copy, ${AGAIN}`,
  },
  "special-file": {
    label: "Special file in the skill folder",
    wholeRun: NOTHING_COPIED,
    message: `Take the special file out of the skill folder, ${AGAIN}`,
  },
  "too-many-files": {
    label: "Over 1,000 files",
    wholeRun: NOTHING_COPIED,
    message: `Remove the files the skill doesn't need, ${AGAIN}`,
  },
  "too-large": {
    label: "Over 50 MiB",
    wholeRun: NOTHING_COPIED,
    message: `Remove the files the skill doesn't need, ${AGAIN}`,
  },
  "source-changed": {
    label: "Folder changed during the import",
    wholeRun: NOTHING_IMPORTED,
    message: `Wait for the folder change to finish, ${AGAIN}`,
  },
  "copy-failed": {
    label: "Copy failed",
    wholeRun: NOTHING_IMPORTED,
    message: `Free up disk space, ${AGAIN}`,
  },
  "not-an-update": {
    label: "Folder not in the deployment record",
    message: COPY_YOURSELF,
    detail: "Maestro can't tell which skill the folder updates.",
  },
  unverified: {
    label: REASON["deployed-unverifiable"],
    message: COPY_YOURSELF,
    detail: "Maestro holds no record of the deployed files.",
  },
  "copy-not-selected": {
    label: "Copies now differ",
    message: `Select ${IMPORT_LOCAL_EDITS} again to choose a copy.`,
    detail: "The copies changed after the check.",
  },
  "copy-not-offered": {
    label: "Copies changed after the check",
    message: `Select ${IMPORT_LOCAL_EDITS} again to check them.`,
  },
  "no-local-edits": {
    label: NO_LOCAL_EDITS,
    wholeRun: NOTHING_IMPORTED,
    message: "The copy has no edits left to import.",
  },
  "undoes-newer-changes": {
    label: "Undoes newer Harness changes",
    message: `Select ${IMPORT_LOCAL_EDITS} again to choose whether to undo them.`,
    detail: "The Harness changed the skill after the check.",
  },
  "replaces-own-change": {
    label: "Replaces a change not yet proposed",
    message: `Importing would replace your change under Pending proposal. To replace it, select ${IMPORT_LOCAL_EDITS} again.`,
  },
};

export const localEditsProblem = (refusal: LocalEditsRefusal): Problem => ({
  tone: "failed",
  ...LOCAL_EDITS_REFUSALS[refusal],
});
