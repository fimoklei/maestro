import { describe, expect, it } from "vitest";
import {
  readScript,
  startScript,
} from "../../scripts/cockpit-announcements.mjs";

type Region = {
  textContent: string;
  classList: { contains: (c: string) => boolean };
};

function page() {
  const hidden: Region = {
    textContent: "Harness loaded.",
    classList: { contains: (c) => c === "sr-only" },
  };
  const visible: Region = {
    textContent: "Saved",
    classList: { contains: () => false },
  };
  let now = 1000;
  const observers: (() => void)[] = [];
  class MutationObserver {
    constructor(callback: () => void) {
      observers.push(callback);
    }
    observe() {}
    disconnect() {}
  }
  const window: Record<string, unknown> = {};
  const globals = {
    window,
    document: {
      body: {},
      querySelectorAll: () => [hidden, visible],
    },
    MutationObserver,
    performance: { now: () => now },
  };
  const run = (script: string) =>
    new Function(...Object.keys(globals), `return ${script};`)(
      ...Object.values(globals),
    );
  return {
    run,
    say(text: string, at: number) {
      hidden.textContent = text;
      now = at;
      for (const callback of observers) callback();
    },
  };
}

describe("cockpit announcements", () => {
  it("records each change of the hidden status region with its time since the start", () => {
    const { run, say } = page();
    run(startScript());
    say("Editing…", 1040);
    say("Edited pr-review.", 1900);
    say("Edited pr-review.", 1950);
    say("Harness loaded.", 2000);

    expect(run(readScript())).toEqual([
      { ms: 0, text: "Harness loaded." },
      { ms: 40, text: "Editing…" },
      { ms: 900, text: "Edited pr-review." },
      { ms: 1000, text: "Harness loaded." },
    ]);
  });

  it("reads null before a start", () => {
    expect(page().run(readScript())).toBeNull();
  });
});
