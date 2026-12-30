import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  CLONE_FAILED,
  CLONE_WAIT,
  CONNECT_HARNESS,
  CONNECT_TITLE,
  CONNECTED_TITLE,
  CONTINUE_TO_FIRST_VIEW,
  CONTINUE_TO_HARNESS,
  COPY_LATER_HINT,
  CREATED_TITLE,
  cloneDiffersFromGitHub,
  connectCopyFailed,
  connectedMessage,
  destinationOccupied,
  NO_SKILLS_YET,
  PATH_LABEL,
  PRIVATE_HARNESS_ACCESS,
  WELCOME_BODY,
  WELCOME_TITLE,
} from "./connect-gate-copy";

const COPY_FAILURES = [
  "no-harness-categories",
  "harness-categories-unread",
  null,
] as const;

const LOCATION = "/home/me/.maestro/harnesses/acme/harness";

const CATALOGUE: readonly CopyExample[] = [
  ["Welcome title", WELCOME_TITLE],
  ["Welcome body", WELCOME_BODY],
  ["Connect Harness button", CONNECT_HARNESS],
  ["Connect title", CONNECT_TITLE],
  ["Path field label", PATH_LABEL],
  ["Clone wait", CLONE_WAIT],
  ["Clone failed", CLONE_FAILED],
  ["Destination occupied", destinationOccupied(LOCATION)],
  ["Clone differs from GitHub", cloneDiffersFromGitHub(LOCATION)],
  ["Connected title", CONNECTED_TITLE],
  ["Continue to the first view", CONTINUE_TO_FIRST_VIEW],
  ["Created title", CREATED_TITLE],
  ["Continue to Harness", CONTINUE_TO_HARNESS],
  ["Connected message · several items", connectedMessage(7)],
  ["Connected message · one item", connectedMessage(1)],
  ["Connected message · count unread", connectedMessage(null)],
  ["Private Harness access", PRIVATE_HARNESS_ACCESS],
  ["No skills yet", NO_SKILLS_YET],
  ["Copy categories later hint", COPY_LATER_HINT],
  ...COPY_FAILURES.map(
    (code): CopyExample => [
      `Copy failed · ${code ?? "other cause"}`,
      connectCopyFailed(code),
    ],
  ),
];

describe("connect gate copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });

  it("states a failed categories copy as an error", () => {
    for (const code of COPY_FAILURES) {
      expect(connectCopyFailed(code).level).toBe("error");
    }
  });
});
