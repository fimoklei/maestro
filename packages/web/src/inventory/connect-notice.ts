import type {
  ConnectInventoryError,
  ScaffoldHarnessError,
} from "@maestro/core";
import { CONNECT_HARNESS } from "../connect-gate/connect-gate-copy";
import type { NoticeContent } from "../ui/notice";
import {
  type NoticeExtras,
  type NoticeTable,
  noticeFromTable,
} from "../ui/notice-table";
import { machine, phrase } from "../ui/phrase";
import { refusedPath } from "./connect-error-message";

// The four path-shape failures both surfaces share. The heading names the
// subject, so each sentence starts at the recovery (#465).
const repoPathHeadings: NoticeTable<
  "missing" | "relative" | "not-found" | "not-a-directory"
> = {
  missing: {
    level: "error",
    label: "No path given",
    message:
      "Type the path to a local Harness clone, or paste a GitHub repository URL.",
  },
  relative: {
    level: "error",
    label: "Path not absolute",
    message:
      "Start the path from the root, so it names one folder wherever Maestro runs.",
  },
  "not-found": {
    level: "error",
    label: "No folder at that path",
    message: "Check the spelling, or select Browse to choose the folder.",
    detail: "Nothing is at that path now.",
  },
  "not-a-directory": {
    level: "error",
    label: "Not a folder",
    message: "Choose the folder that holds it.",
    detail: "That path points at a file.",
  },
};

type PathNamingError = "destination-occupied";

const pathNamingHeadings = (path: string): NoticeTable<PathNamingError> => ({
  "destination-occupied": {
    level: "error",
    label: "Folder already in use",
    message: phrase`Move or rename ${machine(path)}, then select ${CONNECT_HARNESS} again.`,
    detail: "Maestro needs this folder for the Harness.",
  },
});

const connectHeadings: NoticeTable<
  Exclude<ConnectInventoryError, PathNamingError>
> = {
  ...repoPathHeadings,
  "not-a-github-url": {
    level: "error",
    label: "Not a GitHub URL",
    message:
      "Paste a GitHub repository URL, or type the path to a local Harness clone.",
    detail: "Maestro clones over https or ssh.",
  },
  "url-carries-credentials": {
    level: "error",
    label: "Credentials in the URL",
    message:
      "Paste the plain repository URL. Maestro uses the local git credentials.",
    detail: "git would write the credentials from the URL into the clone.",
  },
  "destination-partial-clone": {
    level: "error",
    label: "Half-finished clone in the way",
    message: "Delete that folder, or choose another folder to clone into.",
    detail: "An interrupted attempt left the folder behind.",
  },
  "clone-in-progress": {
    level: "error",
    label: "Clone already running",
    message: "Wait for the first attempt to finish.",
  },
  "clone-auth-failed": {
    level: "error",
    label: "No GitHub access",
    message: "Set up GitHub access in git, then connect again.",
    detail:
      "Maestro uses the local git credentials and stores none of its own.",
  },
  "clone-unavailable": {
    level: "error",
    label: "Repository not available",
    message: "Check the URL, then check your access to it on GitHub.",
    detail:
      "GitHub answers a missing, a private and a mistyped repository the same way.",
  },
  "clone-failed": {
    level: "error",
    label: "Clone didn't finish",
    message: `Check your connection and disk space, then select ${CONNECT_HARNESS} again.`,
  },
  // Setting the Harness location never clones (#995).
  "not-a-folder-path": {
    level: "error",
    label: "Not a folder path",
    message:
      "The location didn't change. Type the path to a local Harness clone.",
    detail: "Setting the location never clones. Clone the repository first.",
  },
  "not-an-inventory": {
    level: "error",
    label: "Not a Harness",
    message:
      "Choose a folder that holds a Harness, or paste the GitHub URL of one.",
    detail: "The folder has no apm.yml.",
  },
  // An offer, not a fault: the heading names what is on offer, and the caller
  // replaces the detail with the folder it would scaffold into.
  scaffoldable: {
    level: "info",
    label: "Harness scaffold available",
    message:
      "Scaffold the Harness, and Maestro pushes the first commit to the default branch.",
    detail: "The folder is a git repository with no Harness in it.",
  },
  "no-usable-origin": {
    level: "error",
    label: "No GitHub origin",
    message: "Point the clone's origin at GitHub, or choose another clone.",
    detail:
      "Deploys read versions from GitHub tags, so the origin must be https or ssh.",
  },
  "no-default-branch": {
    level: "error",
    label: "No default branch",
    message: "Set a default branch on the origin, or choose another clone.",
    detail: "The origin doesn't say which branch is the default.",
  },
};

const scaffoldHeadings: NoticeTable<ScaffoldHarnessError> = {
  ...repoPathHeadings,
  "not-offered": {
    level: "error",
    label: "Offer expired",
    message: "Connect that repository again to get the offer back.",
  },
  "not-a-repository": {
    level: "error",
    label: "Not a git repository",
    message: "Choose a clone of a GitHub repository.",
    detail: "A Harness is scaffolded into one.",
  },
  "already-a-harness": {
    level: "error",
    label: "Already a Harness",
    message: "Connect it as it is.",
    detail: "The folder already holds an apm.yml.",
  },
  "path-occupied": {
    level: "error",
    label: "Files in the way",
    message:
      "Nothing was written. Clear the files, or scaffold into another repository.",
  },
  "no-default-branch": {
    level: "error",
    label: "No default branch",
    message:
      "Set a default branch on the origin, or choose another repository.",
    detail: "The origin doesn't say which branch is the default.",
  },
  "not-on-default-branch": {
    level: "error",
    label: "Not on the default branch",
    message: "Switch the clone to it, then scaffold again.",
    detail: "The scaffold's first commit belongs on the default branch.",
  },
  busy: {
    level: "error",
    label: "Scaffold already running",
    message: "Wait for the first attempt to finish.",
  },
  "write-failed": {
    level: "error",
    label: "Nothing written",
    message:
      "The repository is as it was. Check the folder's permissions, then scaffold again.",
    detail: "Maestro removed the files it had already written.",
  },
  "commit-failed": {
    level: "error",
    label: "Nothing committed",
    message:
      "The Harness files are in the clone. Set a git author identity, then scaffold again.",
    detail: "The repository has no author identity configured.",
  },
  "push-rejected": {
    level: "error",
    label: "Push refused",
    message:
      "The commit is safe in the clone. Get push access to the default branch.",
    detail: "GitHub refused a push to that branch.",
  },
  "push-offline": {
    level: "error",
    label: "GitHub unreachable",
    message:
      "The commit is safe in the clone. Scaffold again once the connection is back.",
  },
  "connect-failed": {
    level: "error",
    label: "Scaffolded, not connected",
    message: "The Harness is pushed. Connect it by its local path.",
  },
};

// One fallback per surface: a failure no row covers still costs each of these
// something different, and the sentence says which (#688).
export function connectNotice(
  error: unknown,
  extras: NoticeExtras = {},
): NoticeContent | null {
  const path = refusedPath(error);
  return noticeFromTable(
    path === null
      ? connectHeadings
      : { ...connectHeadings, ...pathNamingHeadings(path) },
    error,
    {
      label: "Harness not connected",
      message: "Nothing was connected. Connect it again.",
      detail: "The Maestro server didn't respond.",
    },
    extras,
  );
}

export function scaffoldNotice(error: unknown): NoticeContent | null {
  return noticeFromTable(scaffoldHeadings, error, {
    label: "Harness not scaffolded",
    message: "No files were written. Scaffold it again.",
    detail: "The Maestro server didn't respond.",
  });
}

// The scaffold offer's own detail and action, for every surface a connect can
// come back with one on: the folder is what the offer is about (#556).
export function scaffoldOfferExtras(
  offerPath: string | null,
  { pending, onAccept }: { pending: boolean; onAccept: () => void },
): NoticeExtras {
  if (offerPath === null) return {};
  return {
    detail: phrase`Maestro would scaffold it into ${machine(offerPath)}.`,
    action: {
      label: "Scaffold the Harness",
      busy: pending ? "scaffold" : undefined,
      onClick: onAccept,
    },
  };
}
