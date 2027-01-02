import { describe, expect, it } from "vitest";
import {
  duplicateCheck,
  type ScopeReading,
  scopeReading,
  splitByDuplicate,
} from "./duplicate-copies";

const read = (label: string, names: string[]): ScopeReading => ({
  label,
  state: "read",
  names,
  unreadable: [],
});
const unknown = (label: string): ScopeReading => ({
  label,
  state: "unknown",
  names: [],
  unreadable: [],
});

describe("duplicateCheck", () => {
  it("names every place on the other scope that holds a chosen skill", () => {
    const { duplicates, unchecked } = duplicateCheck({
      names: ["tdd", "review"],
      onTarget: [],
      otherScope: [read("alpha", ["tdd"]), read("beta", ["tdd", "lint"])],
    });

    expect(duplicates).toMatchObject([
      { name: "tdd", places: ["alpha", "beta"] },
    ]);
    expect(unchecked).toEqual([]);
  });

  it("leaves out a skill that the chosen target already holds", () => {
    expect(
      duplicateCheck({
        names: ["tdd"],
        onTarget: ["tdd"],
        otherScope: [read("Global", ["tdd"])],
      }).duplicates,
    ).toEqual([]);
  });

  it("names each place that could not be read, beside what the others hold", () => {
    const { duplicates, unchecked } = duplicateCheck({
      names: ["tdd"],
      onTarget: [],
      otherScope: [unknown("alpha"), read("beta", ["tdd"])],
    });

    expect(duplicates).toMatchObject([{ name: "tdd", places: ["beta"] }]);
    expect(unchecked).toEqual(["alpha"]);
  });

  it("stays quiet about an unread place once the target holds every skill", () => {
    expect(
      duplicateCheck({
        names: ["tdd"],
        onTarget: ["tdd"],
        otherScope: [unknown("Global")],
      }).unchecked,
    ).toEqual([]);
  });

  it("gives a skill a new key when another place turns out to hold it", () => {
    const keyWith = (...otherScope: ScopeReading[]) =>
      duplicateCheck({ names: ["tdd"], onTarget: [], otherScope }).duplicates[0]
        ?.key;

    expect(keyWith(read("alpha", ["tdd"]))).toBeDefined();
    expect(keyWith(read("alpha", ["tdd"]), read("beta", ["tdd"]))).not.toBe(
      keyWith(read("alpha", ["tdd"])),
    );
  });
});

describe("duplicateCheck with an unreadable entry", () => {
  const withUnreadable = (virtualPath: string | null) =>
    duplicateCheck({
      names: ["tdd", "review", "lint"],
      onTarget: ["lint"],
      otherScope: [
        { ...read("Global", ["review"]), unreadable: [{ virtualPath }] },
      ],
    });

  it("names the place when the entry is for a chosen skill", () => {
    const { duplicates, unchecked, uncheckedCount } =
      withUnreadable("skills/tdd");

    expect(duplicates).toMatchObject([{ name: "review" }]);
    expect(unchecked).toEqual(["Global"]);
    expect(uncheckedCount).toBe(1);
  });

  it("names the place when the entry does not say which skill it is", () => {
    expect(withUnreadable(null)).toMatchObject({
      unchecked: ["Global"],
      uncheckedCount: 1,
    });
  });

  it("stays quiet when the entry is for another skill", () => {
    expect(withUnreadable("skills/other").unchecked).toEqual([]);
  });
});

describe("scopeReading", () => {
  it("keeps what an earlier read found when a new read fails", () => {
    expect(
      scopeReading("Global", {
        data: { primitives: [{ name: "tdd" }], skipped: [] },
        isError: true,
        isFetching: false,
      }),
    ).toMatchObject({ state: "unknown", names: ["tdd"] });
  });
});

describe("splitByDuplicate", () => {
  const { duplicates } = duplicateCheck({
    names: ["tdd", "review", "lint"],
    onTarget: [],
    otherScope: [read("Global", ["tdd", "lint"])],
  });

  it("leaves every duplicate out until it is kept", () => {
    expect(
      splitByDuplicate(["tdd", "review", "lint"], duplicates, new Set()),
    ).toEqual({
      plain: ["review"],
      sent: ["review"],
      leftOut: ["tdd", "lint"],
    });
  });

  it("sends a kept duplicate in the order the skills were chosen", () => {
    const kept = new Set(
      duplicates.filter(({ name }) => name === "tdd").map(({ key }) => key),
    );
    expect(
      splitByDuplicate(["tdd", "review", "lint"], duplicates, kept),
    ).toEqual({
      plain: ["review"],
      sent: ["tdd", "review"],
      leftOut: ["lint"],
    });
  });
});
