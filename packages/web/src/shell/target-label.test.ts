import { describe, expect, it } from "vitest";
import { targetLabel } from "./target-label";

describe("targetLabel", () => {
  it("keeps the distinguishing tail for paths sharing a long common prefix", () => {
    const a = targetLabel("/Users/dev/Projects/client-a/harness", []);
    const b = targetLabel("/Users/dev/Projects/client-b/harness", []);

    // The tail is the only part that tells the two clones apart.
    expect(a).not.toBe(b);
    expect(a).toBe("…/client-a/harness");
    expect(b).toBe("…/client-b/harness");
  });

  it("distinguishes two clones of the same repo under different parents", () => {
    expect(targetLabel("/Users/m/Projects/harness", [])).toBe(
      "…/Projects/harness",
    );
    expect(targetLabel("/Users/m/work/harness", [])).toBe("…/work/harness");
  });

  it("returns a short path unchanged", () => {
    expect(targetLabel("/tmp", [])).toBe("/tmp");
    expect(targetLabel("/opt/tools", [])).toBe("/opt/tools");
  });

  it("ignores a trailing slash when taking the tail", () => {
    expect(targetLabel("/a/b/c/", [])).toBe("…/b/c");
  });

  it("grows the tail until it is unique among sibling paths", () => {
    // Both clones share their last two segments, so the tail must grow (#211).
    const a = "/Users/me/clientA/repos/harness";
    const b = "/Users/me/clientB/repos/harness";
    const siblings = [a, b];

    expect(targetLabel(a, siblings)).toBe("…/clientA/repos/harness");
    expect(targetLabel(b, siblings)).toBe("…/clientB/repos/harness");
    expect(targetLabel(a, siblings)).not.toBe(targetLabel(b, siblings));
  });

  it("keeps the two-segment tail when no sibling shares it", () => {
    const a = "/Users/me/work/acme-web";
    const b = "/Users/me/work/acme-api";
    expect(targetLabel(a, [a, b])).toBe("…/work/acme-web");
    expect(targetLabel(b, [a, b])).toBe("…/work/acme-api");
  });

  it("falls back to the full path when a sibling shares the whole tail", () => {
    // No shortened suffix is unique, so the full path stands.
    const shallow = "/repos/harness";
    const deep = "/Users/me/repos/harness";
    expect(targetLabel(shallow, [shallow, deep])).toBe("/repos/harness");
    expect(targetLabel(deep, [shallow, deep])).toBe("…/me/repos/harness");
  });
});
