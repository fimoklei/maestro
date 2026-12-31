import { describe, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  behindCount,
  LOGO_LINK,
  pendingCount,
  RELEASE_UNKNOWN,
  UNKNOWN_COUNT,
  unreadTargetsDetail,
} from "./sidebar-copy";

const CATALOGUE: readonly CopyExample[] = [
  ["Behind count · one", behindCount(1)],
  ["Behind count · three", behindCount(3)],
  ["Pending count · one", pendingCount(1)],
  ["Pending count · three", pendingCount(3)],
  ["Unknown count · shown", UNKNOWN_COUNT.shown],
  ["Unknown count · spoken", UNKNOWN_COUNT.spoken],
  ["Release unknown", RELEASE_UNKNOWN],
  ["Logo link name", LOGO_LINK],
  ["Unread detail · one target", unreadTargetsDetail(["Global"], false)],
  [
    "Unread detail · two targets",
    unreadTargetsDetail(["Global", "…/code/acme-web"], false),
  ],
  [
    "Unread detail · two targets and the registry",
    unreadTargetsDetail(
      ["Global", "…/clients/acme-corporation-web-platform"],
      true,
    ),
  ],
  ["Unread detail · the registry only", unreadTargetsDetail([], true)],
];

describe("sidebar counter copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});
