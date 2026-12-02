import { describe, expect, it } from "vitest";
import { cloneSyncNotice } from "./clone-sync-notice";

describe("cloneSyncNotice", () => {
  const retry = () => {};

  it("states the whole notice for a clone whose last commit can't be read", () => {
    expect(cloneSyncNotice("unreadable", retry)).toEqual({
      level: "warning",
      label: "Couldn't read your clone's last commit",
      message:
        "Check your clone with your Git tool, then select Re-read Harness.",
      detail:
        "Either it has no commits yet, or its .git folder is missing or damaged.",
      action: { label: "Re-read Harness", onClick: retry },
    });
  });

  it("states nothing for a readable clone", () => {
    expect(cloneSyncNotice("current", retry)).toBeNull();
  });
});
