import type { DeployedPrimitive, ReleaseHead } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { readyView } from "../test-utils";
import { driftViewModel } from "./drift-view-model";
import type { DriftResponse } from "./use-drift";

const query = (state: {
  data?: DriftResponse;
  isError?: boolean;
}): { data: DriftResponse | undefined; isError: boolean } => ({
  data: state.data,
  isError: state.isError ?? false,
});

const ran = (behind: BehindEntry[]) =>
  driftViewModel(query({ data: { behind } }));

type BehindEntry = Extract<
  DriftResponse,
  { behind: unknown }
>["behind"][number];

const pair = (name: string): BehindEntry => ({
  name,
  current: "v1.0.0",
  latest: "v1.1.0",
  reading: "behind",
});

// Same release, content unchanged between the two tags.
const laggingPin = (name: string): BehindEntry => ({
  ...pair(name),
  reading: "older-tag",
});

const noLongerReleased = (name: string): BehindEntry => ({
  ...pair(name),
  reading: "no-longer-released",
});

const deployedPrimitives = (names: string[]): DeployedPrimitive[] =>
  names.map((name) => ({ type: "skill", name, version: "v0.5.1" }));

describe("driftViewModel — query mapping", () => {
  it("maps a ran check so a behind skill reads behind", () => {
    expect(ran([pair("tdd")]).skillStatus("tdd")).toBe("behind");
  });

  it("maps a skill that only lags a tag to its own reading", () => {
    expect(ran([laggingPin("tdd")]).skillStatus("tdd")).toBe("older-tag");
  });

  it("maps an empty behind set to a ran check, not unknown", () => {
    expect(ran([]).skillStatus("tdd")).toBe("up-to-date");
  });

  it("maps no data yet to pending", () => {
    expect(driftViewModel(query({ data: undefined })).skillStatus("tdd")).toBe(
      "pending",
    );
  });

  it("maps a request error to unknown", () => {
    expect(driftViewModel(query({ isError: true })).skillStatus("tdd")).toBe(
      "unknown",
    );
  });

  it("maps a check that could not run ({ ok: false }) to unknown", () => {
    expect(
      driftViewModel(query({ data: { ok: false } })).skillStatus("tdd"),
    ).toBe("unknown");
  });

  it("maps a reachability failure (reason: unverified) to its own state", () => {
    expect(
      driftViewModel(
        query({ data: { ok: false, reason: "unverified" } }),
      ).skillStatus("tdd"),
    ).toBe("unverified");
  });

  it("never derives up-to-date from a check that could not run", () => {
    expect(
      driftViewModel(query({ data: { ok: false } })).skillStatus("tdd"),
    ).not.toBe("up-to-date");
  });
});

describe("driftViewModel — skillStatus", () => {
  it("reports a deployed skill not in the behind set as up-to-date", () => {
    expect(ran([pair("diagnose")]).skillStatus("tdd")).toBe("up-to-date");
  });

  it("never derives up-to-date from an unverified check", () => {
    expect(
      driftViewModel(
        query({ data: { ok: false, reason: "unverified" } }),
      ).skillStatus("tdd"),
    ).not.toBe("up-to-date");
  });
});

describe("driftViewModel — latest", () => {
  it("returns the latest tag for a behind skill", () => {
    expect(
      ran([
        { name: "tdd", current: "v0.5.0", latest: "v0.5.1", reading: "behind" },
      ]).latest("tdd"),
    ).toBe("v0.5.1");
  });

  it("returns undefined for a skill that is not behind", () => {
    expect(ran([pair("diagnose")]).latest("tdd")).toBeUndefined();
  });

  it("returns undefined when the check could not run", () => {
    expect(
      driftViewModel(query({ data: { ok: false } })).latest("tdd"),
    ).toBeUndefined();
  });
});

describe("driftViewModel — targetIndicator", () => {
  it("reports drift when a deployed skill is behind", () => {
    expect(ran([pair("tdd")]).targetIndicator(readyView(["tdd"]))).toBe(
      "drift",
    );
  });

  it("reads a target without one release and a no-longer-released skill as attention ahead of behind", () => {
    const drift = ran([pair("tdd"), noLongerReleased("workflow-commit")]);
    const deployed = readyView(["tdd", "workflow-commit"]);

    expect(drift.targetIndicator(deployed)).toBe("attention");
    expect(drift.driftCount(deployed)).toBe(0);
  });

  // Update target removes the dropped skill cleanly, so nothing needs a hand.
  it("reads a target following one release with a no-longer-released skill by its other skills", () => {
    const drift = ran([pair("tdd"), noLongerReleased("workflow-commit")]);
    const deployed = readyView(["tdd", "workflow-commit"], {
      followsRelease: true,
    });

    expect(drift.targetIndicator(deployed)).toBe("drift");
    expect(drift.driftCount(deployed)).toBe(1);
    expect(
      ran([noLongerReleased("workflow-commit")]).targetIndicator(
        readyView(["workflow-commit"], { followsRelease: true }),
      ),
    ).toBe("ok");
  });

  it("does not report drift for an orphan-behind primitive", () => {
    expect(ran([pair("foo")]).targetIndicator(readyView(["tdd"]))).toBe("ok");
  });

  it("reports ok when the check ran and nothing deployed is behind", () => {
    expect(ran([]).targetIndicator(readyView(["tdd"]))).toBe("ok");
  });

  it("reports unknown when the drift check could not run", () => {
    expect(
      driftViewModel(query({ data: { ok: false } })).targetIndicator(
        readyView(["tdd"]),
      ),
    ).toBe("unknown");
  });

  it("reports pending while the drift check is in flight", () => {
    expect(
      driftViewModel(query({ data: undefined })).targetIndicator(
        readyView(["tdd"]),
      ),
    ).toBe("pending");
  });

  it("reports unverified when apm could not reach the source", () => {
    expect(
      driftViewModel(
        query({ data: { ok: false, reason: "unverified" } }),
      ).targetIndicator(readyView(["tdd"])),
    ).toBe("unverified");
  });

  it("reports empty for a confirmed-empty target even when the drift check failed", () => {
    expect(
      driftViewModel(query({ data: { ok: false } })).targetIndicator(
        readyView([]),
      ),
    ).toBe("empty");
  });

  it("reports empty for a confirmed-empty target while the drift check is in flight", () => {
    expect(
      driftViewModel(query({ data: undefined })).targetIndicator(readyView([])),
    ).toBe("empty");
  });

  it("reports empty for a confirmed-empty target even when the check names an orphan-behind", () => {
    expect(ran([pair("foo")]).targetIndicator(readyView([]))).toBe("empty");
  });

  it("does not report empty for a target that has only skipped, unsupported primitives", () => {
    expect(ran([]).targetIndicator(readyView([], { skippedCount: 1 }))).toBe(
      "ok",
    );
  });

  it("stays pending when deploy-state is still loading, even with a behind entry", () => {
    expect(ran([pair("tdd")]).targetIndicator({ status: "pending" })).toBe(
      "pending",
    );
  });

  it("does not claim empty until deploy-state is confirmed, even with a clean check", () => {
    expect(ran([]).targetIndicator({ status: "pending" })).toBe("pending");
  });

  it("reports unknown when deploy-state could not be read, never silently ok", () => {
    expect(ran([pair("tdd")]).targetIndicator({ status: "unknown" })).toBe(
      "unknown",
    );
  });
});

describe("driftViewModel — driftCount", () => {
  it("counts the deployed skills that are behind", () => {
    expect(
      ran([pair("tdd"), pair("diagnose")]).driftCount(
        readyView(["tdd", "diagnose"]),
      ),
    ).toBe(2);
  });

  it("excludes an orphan-behind (behind but not deployed here) from the count", () => {
    expect(ran([pair("tdd"), pair("foo")]).driftCount(readyView(["tdd"]))).toBe(
      1,
    );
  });

  it("is zero when the check ran and nothing deployed is behind", () => {
    expect(ran([]).driftCount(readyView(["tdd"]))).toBe(0);
  });

  it("excludes a skill that only lags a tag from the count", () => {
    expect(
      ran([pair("tdd"), laggingPin("diagnose")]).driftCount(
        readyView(["tdd", "diagnose"]),
      ),
    ).toBe(1);
  });

  it("is zero for a confirmed-empty target", () => {
    expect(ran([pair("tdd")]).driftCount(readyView([]))).toBe(0);
  });

  it("reads a target holding nothing but lagging pins as ok", () => {
    expect(ran([laggingPin("tdd")]).targetIndicator(readyView(["tdd"]))).toBe(
      "ok",
    );
  });

  it.each(["unknown", "unverified"] as const)(
    "is zero when the drift check couldn't run (%s), never a misleading absent-as-synced",
    (reason) => {
      const vm =
        reason === "unverified"
          ? driftViewModel(query({ data: { ok: false, reason: "unverified" } }))
          : driftViewModel(query({ data: { ok: false } }));
      expect(vm.driftCount(readyView(["tdd"]))).toBe(0);
    },
  );

  it("is zero while the drift check is in flight", () => {
    expect(
      driftViewModel(query({ data: undefined })).driftCount(readyView(["tdd"])),
    ).toBe(0);
  });

  it("is zero while deploy-state is still loading", () => {
    expect(ran([pair("tdd")]).driftCount({ status: "pending" })).toBe(0);
  });

  it("is zero when deploy-state could not be read", () => {
    expect(ran([pair("tdd")]).driftCount({ status: "unknown" })).toBe(0);
  });

  it("is positive exactly when the target indicator reads drift", () => {
    const drifting = ran([pair("tdd")]);
    expect(drifting.driftCount(readyView(["tdd"]))).toBeGreaterThan(0);
    expect(drifting.targetIndicator(readyView(["tdd"]))).toBe("drift");

    const clean = ran([pair("foo")]);
    expect(clean.driftCount(readyView(["tdd"]))).toBe(0);
    expect(clean.targetIndicator(readyView(["tdd"]))).toBe("ok");
  });

  it("narrows the count to one tool through forTool", () => {
    const global = ran([pair("tdd")]);
    expect(global.forTool(["tdd"]).driftCount(readyView(["tdd"]))).toBe(1);
    expect(global.forTool([]).driftCount(readyView([]))).toBe(0);
  });
});

describe("driftViewModel — orphanBehind", () => {
  it("leaves out a name that only lags a tag", () => {
    expect(ran([laggingPin("foo"), pair("bar")]).orphanBehind([])).toEqual([
      "bar",
    ]);
  });

  it("surfaces behind names that are not deployed in the repo", () => {
    expect(ran([pair("tdd"), pair("foo")]).orphanBehind(["tdd"])).toEqual([
      "foo",
    ]);
  });

  it("is empty when every behind name is a deployed skill", () => {
    expect(ran([pair("tdd")]).orphanBehind(["tdd"])).toEqual([]);
  });

  it("is empty when the check has not produced a behind set", () => {
    expect(
      driftViewModel(query({ data: { ok: false } })).orphanBehind(["tdd"]),
    ).toEqual([]);
    expect(
      driftViewModel(query({ data: undefined })).orphanBehind(["tdd"]),
    ).toEqual([]);
  });
});

describe("driftViewModel — syncedState", () => {
  it("reports synced when the skill is deployed and its version is up-to-date", () => {
    expect(ran([]).syncedState(deployedPrimitives(["tdd"]), "tdd")).toBe(
      "synced",
    );
  });

  it("reports not-synced when the skill is not deployed", () => {
    expect(ran([]).syncedState(deployedPrimitives([]), "tdd")).toBe(
      "not-synced",
    );
  });

  it("reports not-synced when the deployed skill is behind", () => {
    expect(
      ran([
        { name: "tdd", current: "v0.5.0", latest: "v0.5.1", reading: "behind" },
      ]).syncedState(deployedPrimitives(["tdd"]), "tdd"),
    ).toBe("not-synced");
  });

  it.each(["unknown", "unverified"] as const)(
    "reports not-synced until drift is proven up-to-date (%s)",
    (reason) => {
      const vm =
        reason === "unverified"
          ? driftViewModel(query({ data: { ok: false, reason: "unverified" } }))
          : driftViewModel(query({ data: { ok: false } }));
      expect(vm.syncedState(deployedPrimitives(["tdd"]), "tdd")).toBe(
        "not-synced",
      );
    },
  );

  it("reports not-synced while the drift check is still pending", () => {
    expect(
      driftViewModel(query({ data: undefined })).syncedState(
        deployedPrimitives(["tdd"]),
        "tdd",
      ),
    ).toBe("not-synced");
  });

  it("reports not-synced before deploy-state has resolved", () => {
    expect(ran([]).syncedState(undefined, "tdd")).toBe("not-synced");
  });
});

describe("driftViewModel — forTool (per-tool slice of the global check)", () => {
  it("keeps a behind skill deployed on this tool", () => {
    const global = ran([
      { name: "tdd", current: "v0.5.0", latest: "v0.5.1", reading: "behind" },
    ]);
    expect(global.forTool(["tdd"]).targetIndicator(readyView(["tdd"]))).toBe(
      "drift",
    );
  });

  it("drops a behind skill that belongs to another tool", () => {
    const global = ran([
      { name: "tdd", current: "v0.5.0", latest: "v0.5.1", reading: "behind" },
    ]);
    expect(global.forTool([]).targetIndicator(readyView([]))).toBe("empty");
    expect(global.forTool([]).skillStatus("tdd")).toBe("up-to-date");
  });

  it("passes a check that could not run through unchanged", () => {
    const global = driftViewModel(query({ data: { ok: false } }));
    expect(global.forTool(["tdd"]).skillStatus("tdd")).toBe("unknown");
  });
});

describe("driftViewModel — a target that follows a release", () => {
  const head: ReleaseHead = {
    release: "v1.0.0",
    latestRelease: "v1.1.0",
    changed: 2,
    changedSkills: ["tdd", "gone"],
    absentSkills: ["gone"],
    selected: 3,
    comparedAt: "2026-12-29T10:00:00.000Z",
  };
  const { changedSkills: _changed, absentSkills: _absent, ...shared } = head;
  const uncompared: ReleaseHead = {
    ...shared,
    changed: null,
    comparedAt: null,
  };

  const checks = [
    { check: "ran", state: { data: { behind: [] } }, unchanged: "up-to-date" },
    { check: "is running", state: {}, unchanged: "pending" },
    { check: "request failed", state: { isError: true }, unchanged: "unknown" },
    {
      check: "could not run",
      state: { data: { ok: false } },
      unchanged: "unknown",
    },
    {
      check: "timed out",
      state: { data: { ok: false, reason: "timed-out" } },
      unchanged: "timed-out",
    },
    {
      check: "could not verify",
      state: { data: { ok: false, reason: "unverified" } },
      unchanged: "unverified",
    },
  ] satisfies {
    check: string;
    state: { data?: DriftResponse; isError?: boolean };
    unchanged: string;
  }[];

  it.each(checks)(
    "reads each skill by the head when the check $check",
    ({ state, unchanged }) => {
      const drift = driftViewModel(query(state), head);

      expect(drift.skillStatus("tdd")).toBe("behind");
      expect(drift.latest("tdd")).toBe("v1.1.0");
      expect(drift.skillStatus("gone")).toBe("no-longer-released");
      expect(drift.skillStatus("grill")).toBe(unchanged);
      expect(drift.latest("grill")).toBeUndefined();
    },
  );

  it("reads a skill the head calls unchanged as up to date over an older check", () => {
    const drift = driftViewModel(
      query({ data: { behind: [pair("grill"), laggingPin("jobs")] } }),
      head,
    );

    expect(drift.skillStatus("grill")).toBe("up-to-date");
    expect(drift.latest("grill")).toBeUndefined();
    expect(drift.skillStatus("jobs")).toBe("up-to-date");
  });

  it.each(checks)(
    "never reads up to date without a comparison when the check $check",
    ({ state, unchanged }) => {
      expect(driftViewModel(query(state), uncompared).skillStatus("tdd")).toBe(
        unchanged === "up-to-date" ? "unknown" : unchanged,
      );
    },
  );

  it("keeps what the check found where the head has no comparison", () => {
    const drift = driftViewModel(
      query({
        data: {
          behind: [pair("tdd"), noLongerReleased("gone"), laggingPin("jobs")],
        },
      }),
      uncompared,
    );

    expect(drift.skillStatus("tdd")).toBe("behind");
    expect(drift.latest("tdd")).toBe("v1.1.0");
    expect(drift.skillStatus("gone")).toBe("no-longer-released");
    expect(drift.skillStatus("jobs")).toBe("unknown");
  });

  it("reads a changed skill as behind where the head names no absent skills", () => {
    const { absentSkills: _, ...older } = head;

    expect(
      driftViewModel(query({ data: { behind: [] } }), older).skillStatus(
        "gone",
      ),
    ).toBe("behind");
  });

  describe("where the latest release could not be read", () => {
    const unread: ReleaseHead = { ...uncompared, latestRelease: null };
    const deployed = readyView(["tdd"], { followsRelease: true });

    it("reads the target as unknown when the check finds nothing", () => {
      const drift = driftViewModel(query({ data: { behind: [] } }), unread);

      expect(drift.targetIndicator(deployed)).toBe("unknown");
      expect(drift.driftCount(deployed)).toBe(0);
    });

    it("keeps the target behind when the check finds a changed skill", () => {
      const drift = driftViewModel(
        query({ data: { behind: [pair("tdd")] } }),
        unread,
      );

      expect(drift.targetIndicator(deployed)).toBe("drift");
    });

    it("keeps a target with no skills empty", () => {
      const drift = driftViewModel(query({ data: { behind: [] } }), unread);

      expect(
        drift.targetIndicator(readyView([], { followsRelease: true })),
      ).toBe("empty");
    });
  });

  it("counts the target's behind skills by the head", () => {
    const deployed = readyView(["tdd", "gone", "grill", "jobs"], {
      followsRelease: true,
    });
    const drift = driftViewModel(
      query({ data: { behind: [pair("grill"), pair("jobs")] } }),
      head,
    );

    expect(drift.driftCount(deployed)).toBe(1);
    expect(drift.targetIndicator(deployed)).toBe("drift");
  });

  it("keeps the head when narrowed to one tool", () => {
    const drift = driftViewModel(query({ data: { behind: [] } }), head);

    expect(drift.forTool(["tdd"]).skillStatus("tdd")).toBe("behind");
    expect(drift.forTool(["tdd"]).latest("tdd")).toBe("v1.1.0");
  });
});
