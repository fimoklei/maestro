import { describe, expect, it } from "vitest";
import { readView, type ViewDefaults, writeView } from "./view-params";

const DEFAULTS: ViewDefaults = {
  oneOf: [{ param: "kind", options: ["tree", "shrub"], initial: "all" }],
  statuses: ["Wilting", "Dry", "Healthy"],
  groupings: ["none", "kind", "status"],
  grouping: "kind",
  columns: ["height", "age"],
  hidden: ["age"],
};

const read = (search: string) =>
  readView(new URLSearchParams(search), DEFAULTS);

describe("readView", () => {
  it("reads an empty URL as the defaults", () => {
    expect(read("")).toEqual({
      picks: new Map([["kind", "all"]]),
      statuses: new Set(),
      grouping: "kind",
      hidden: new Set(["age"]),
    });
  });

  it("reads each view option from its key", () => {
    expect(
      read("?kind=shrub&status=Dry,Wilting&group=status&hide=height"),
    ).toEqual({
      picks: new Map([["kind", "shrub"]]),
      statuses: new Set(["Dry", "Wilting"]),
      grouping: "status",
      hidden: new Set(["height"]),
    });
  });

  it("reads an empty hide as every column shown", () => {
    expect(read("?hide=").hidden).toEqual(new Set());
  });

  it("reads a value that matches no option as the default", () => {
    expect(read("?kind=cactus&group=colour")).toMatchObject({
      picks: new Map([["kind", "all"]]),
      grouping: "kind",
    });
  });

  it("drops the list values that match no option", () => {
    expect(read("?status=Dry,Frozen&hide=age,colour")).toMatchObject({
      statuses: new Set(["Dry"]),
      hidden: new Set(["age"]),
    });
  });
});

describe("writeView", () => {
  const written = (search: string, change: Partial<ReturnType<typeof read>>) =>
    decodeURIComponent(
      writeView(
        new URLSearchParams(search),
        { ...read(search), ...change },
        DEFAULTS,
      ).toString(),
    );

  it("writes only the values that differ from the defaults", () => {
    expect(
      written("", {
        picks: new Map([["kind", "tree"]]),
        statuses: new Set(["Dry", "Wilting"]),
        grouping: "none",
        hidden: new Set(),
      }),
    ).toBe("kind=tree&status=Dry,Wilting&group=none&hide=");
  });

  it("drops a key once its value is back at the default", () => {
    expect(
      written("?kind=tree&status=Dry&group=none&hide=height", {
        picks: new Map([["kind", "all"]]),
        statuses: new Set(),
        grouping: "kind",
        hidden: new Set(["age"]),
      }),
    ).toBe("");
  });

  it("keeps the params it does not own", () => {
    expect(written("?open=oak&category=x", { grouping: "none" })).toBe(
      "open=oak&category=x&group=none",
    );
  });

  it("drops a value that matches no option", () => {
    expect(written("?kind=cactus", {})).toBe("");
  });

  it("keeps the value of a filter without options", () => {
    const unread: ViewDefaults = {
      ...DEFAULTS,
      oneOf: [{ param: "kind", options: [], initial: "all" }],
    };
    const params = new URLSearchParams("?kind=shrub");

    expect(
      writeView(
        params,
        { ...readView(params, unread), grouping: "none" },
        unread,
      ).toString(),
    ).toBe("kind=shrub&group=none");
  });
});
