import { describe, expect, it } from "vitest";
import {
  duplicateCheck,
  type ScopeReading,
  splitByDuplicate,
} from "./duplicate-copies";

const read = (label: string, names: string[]): ScopeReading => ({
  label,
  state: "read",
  names,
});
const unknown = (label: string): ScopeReading => ({
  label,
  state: "unknown",
  names: [],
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
