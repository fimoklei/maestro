import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MARKER_FILE, writeSmokeMarker } from "../../scripts/seed-sandbox.mjs";
import {
  identifySmokeInstance,
  processesWhenAsked,
  readSmokeMarker,
  seedCockpit,
  waitForCockpit,
} from "../../scripts/smoke-ready.mjs";

// `pnpm smoke` never exits, so this step waits for a real answer and seeds
// through the API.

function clock(startMs = 0) {
  let ms = startMs;
  return {
    now: () => ms,
    sleep: async (waitMs: number) => {
      ms += waitMs;
    },
    elapsed: () => ms - startMs,
  };
}

describe("waitForCockpit", () => {
  it("returns as soon as the cockpit answers", async () => {
    const time = clock();
    let calls = 0;

    const result = await waitForCockpit({
      probe: async () => {
        calls += 1;
        return true;
      },
      now: time.now,
      sleep: time.sleep,
    });

    expect(result.ready).toBe(true);
    expect(calls).toBe(1);
    expect(time.elapsed()).toBe(0);
  });

  it("keeps polling while the cockpit is still starting", async () => {
    const time = clock();
    let calls = 0;

    const result = await waitForCockpit({
      probe: async () => {
        calls += 1;
        return calls >= 4;
      },
      intervalMs: 250,
      now: time.now,
      sleep: time.sleep,
    });

    expect(result.ready).toBe(true);
    expect(calls).toBe(4);
    expect(time.elapsed()).toBe(750);
  });

  it("gives up at the deadline rather than waiting forever", async () => {
    const time = clock();

    const result = await waitForCockpit({
      probe: async () => false,
      timeoutMs: 1_000,
      intervalMs: 250,
      now: time.now,
      sleep: time.sleep,
    });

    expect(result.ready).toBe(false);
    expect(time.elapsed()).toBeLessThanOrEqual(1_000);
  });

  it("treats a probe that throws as not-yet-up, not as a crash", async () => {
    const time = clock();
    let calls = 0;

    const result = await waitForCockpit({
      probe: async () => {
        calls += 1;
        if (calls === 1) throw new Error("ECONNREFUSED");
        return true;
      },
      now: time.now,
      sleep: time.sleep,
    });

    expect(result.ready).toBe(true);
  });
});

describe("seedCockpit", () => {
  function recorder(
    respond: (path: string) => { status: number; body: unknown },
  ) {
    const calls: { path: string; body: unknown }[] = [];
    return {
      calls,
      request: async (path: string, body: unknown) => {
        calls.push({ path, body });
        return respond(path);
      },
    };
  }

  const released = (count: number) => ({
    status: 200,
    body: {
      primitives: Array.from({ length: count }, (_, i) => ({ name: `s${i}` })),
    },
  });

  const responder =
    (
      overrides: Partial<
        Record<string, { status: number; body: unknown }>
      > = {},
    ) =>
    (path: string) =>
      overrides[path] ??
      {
        "/api/inventory/connect": {
          status: 200,
          body: { inventoryPath: "/home/Projects/x", primitiveCount: 0 },
        },
        "/api/harness/refresh": {
          status: 200,
          body: { freshness: { outcome: "fetched" } },
        },
        "/api/inventory/primitives": released(12),
        "/api/registry/repos": {
          status: 201,
          body: { repos: [{ path: "/home/Projects/checkout-service" }] },
        },
      }[path] ?? { status: 404, body: null };

  const happy = responder();

  it("connects the inventory, fetches the harness, then registers the repo", async () => {
    const { calls, request } = recorder(happy);

    await seedCockpit({
      request,
      inventoryPath: "/home/Projects/harness",
      repoPath: "/home/Projects/checkout-service",
    });

    expect(calls).toEqual([
      {
        path: "/api/inventory/connect",
        body: { path: "/home/Projects/harness" },
      },
      { path: "/api/harness/refresh", body: {} },
      { path: "/api/inventory/primitives", body: undefined },
      {
        path: "/api/registry/repos",
        body: { path: "/home/Projects/checkout-service" },
      },
    ]);
  });

  // A fresh sandbox clone holds no release refs until a fetch, so the count
  // connect returns is not what the Inventory shows.
  it("reports the released skills read after the fetch", async () => {
    const { request } = recorder(happy);

    const report = await seedCockpit({
      request,
      inventoryPath: "/home/Projects/harness",
      repoPath: "/home/Projects/checkout-service",
    });

    expect(report).toEqual({ primitiveCount: 12, repoCount: 1 });
  });

  it.each(["offline", "fetch-failed"])(
    "refuses when the harness fetch ends %s, and registers nothing",
    async (outcome) => {
      const { calls, request } = recorder(
        responder({
          "/api/harness/refresh": {
            status: 200,
            body: { freshness: { outcome } },
          },
        }),
      );

      await expect(
        seedCockpit({
          request,
          inventoryPath: "/home/Projects/harness",
          repoPath: "/home/Projects/checkout-service",
        }),
      ).rejects.toThrow(/could not be fetched.*no released skills/s);
      expect(calls.map((call) => call.path)).not.toContain(
        "/api/registry/repos",
      );
    },
  );

  it("fails loudly when the harness refresh is refused", async () => {
    const { request } = recorder(
      responder({
        "/api/harness/refresh": {
          status: 409,
          body: { error: "harness-not-configured" },
        },
      }),
    );

    await expect(
      seedCockpit({
        request,
        inventoryPath: "/home/Projects/harness",
        repoPath: "/home/Projects/checkout-service",
      }),
    ).rejects.toThrow(/Fetching the harness was refused/);
  });

  it("fails loudly when connect is refused", async () => {
    const { request } = recorder(() => ({
      status: 400,
      body: { error: "not-an-inventory", message: "No skills directory." },
    }));

    await expect(
      seedCockpit({
        request,
        inventoryPath: "/home/Projects/harness",
        repoPath: "/home/Projects/checkout-service",
      }),
    ).rejects.toThrow(/No skills directory/);
  });

  it("does not register the repo when connect failed", async () => {
    const { calls, request } = recorder(() => ({
      status: 400,
      body: { error: "not-an-inventory", message: "No skills directory." },
    }));

    await expect(
      seedCockpit({
        request,
        inventoryPath: "/home/Projects/harness",
        repoPath: "/home/Projects/checkout-service",
      }),
    ).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });

  // A confirmed zero is a valid Inventory (#841); only an unconfirmed count
  // is refused.
  it("accepts an inventory that connects with no released skills", async () => {
    const { calls, request } = recorder(
      responder({ "/api/inventory/primitives": released(0) }),
    );

    const report = await seedCockpit({
      request,
      inventoryPath: "/home/Projects/harness",
      repoPath: "/home/Projects/checkout-service",
    });

    expect(report).toEqual({ primitiveCount: 0, repoCount: 1 });
    expect(calls.map((call) => call.path)).toContain("/api/registry/repos");
  });

  it("refuses an inventory whose released skills could not be read", async () => {
    // An unread cockpit would pass as green (#544).
    const { request } = recorder((path) =>
      path === "/api/inventory/connect"
        ? {
            status: 200,
            body: {
              inventoryPath: "/home/Projects/harness",
              primitiveCount: null,
            },
          }
        : { status: 201, body: { repos: [] } },
    );

    await expect(
      seedCockpit({
        request,
        inventoryPath: "/home/Projects/harness",
        repoPath: "/home/Projects/checkout-service",
      }),
    ).rejects.toThrow(/harness.*could not be read/s);
  });

  it("does not register the repo against an unread inventory", async () => {
    const { calls, request } = recorder(() => ({
      status: 200,
      body: {
        inventoryPath: "/home/Projects/harness",
        primitiveCount: null,
      },
    }));

    await expect(
      seedCockpit({
        request,
        inventoryPath: "/home/Projects/harness",
        repoPath: "/home/Projects/checkout-service",
      }),
    ).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });

  it("fails loudly when registration is refused", async () => {
    const { request } = recorder(
      responder({
        "/api/registry/repos": {
          status: 400,
          body: { error: "not-a-directory", message: "Not a directory." },
        },
      }),
    );

    await expect(
      seedCockpit({
        request,
        inventoryPath: "/home/Projects/harness",
        repoPath: "/home/Projects/checkout-service",
      }),
    ).rejects.toThrow(/Not a directory/);
  });
});

// Answering on the cockpit's ports does not make a server the smoke
// instance: every listener must belong to the run whose pid the sandbox holds.
describe("identifySmokeInstance", () => {
  const marker = { launcherPid: 500, startedAt: "Wed Sep 30 20:00:00 2026" };
  // The launcher is alive and started when the marker says, unless a test says otherwise.
  const identify = (
    input: Omit<Parameters<typeof identifySmokeInstance>[0], "startOf"> & {
      startOf?: (pid: number) => string | null;
    },
  ) =>
    identifySmokeInstance({
      startOf: (pid) => (pid === 500 ? marker.startedAt : null),
      ...input,
    });
  const holders = (api: number[], web: number[]) => [
    { port: 3000, pids: api },
    { port: 5173, pids: web },
  ];
  const ours = holders([501], [502]);
  // Each listener's parent; a pid missing from the table cannot be read.
  const parentsFrom = (table: Record<number, number>) => (pid: number) =>
    table[pid] ?? null;
  const launcherChildren = { 501: 500, 502: 500, 500: 1 };
  const foreignRun = { 900: 899, 901: 899, 899: 1 };

  it("accepts a cockpit whose listeners are all the launcher's", () => {
    const decision = identify({
      marker,
      holders: ours,
      parentOf: parentsFrom(launcherChildren),
    });

    expect(decision.ok).toBe(true);
  });

  // pnpm starts each workspace script in a process group of its own (#1295).
  it("accepts listeners that descend from the launcher in groups of their own", () => {
    // The API holder sits beneath its `tsx watch` parent; vite is a child.
    const decision = identify({
      marker,
      holders: holders([600], [700]),
      parentOf: parentsFrom({ 600: 601, 601: 500, 700: 500, 500: 1 }),
    });

    expect(decision).toEqual({ ok: true });
  });

  it("refuses when the sandbox holds no marker", () => {
    const decision = identify({
      marker: null,
      holders: ours,
      parentOf: parentsFrom(launcherChildren),
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/pnpm smoke/);
  });

  it("names the takeover when something else holds a port", () => {
    // Otherwise the hijack reads as "you forgot to start it" (#453).
    const decision = identify({
      marker: null,
      holders: ours,
      parentOf: parentsFrom(launcherChildren),
    });

    expect(decision.reason).toMatch(/pid 501/);
    expect(decision.reason).toMatch(/took the port|another worktree/i);
  });

  it("refuses a server belonging to another run", () => {
    const decision = identify({
      marker,
      holders: holders([900], [901]),
      parentOf: parentsFrom(foreignRun),
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/not this smoke run/i);
  });

  // The screenshot comes from the web port, so the API port alone proves
  // nothing (#453).
  it("refuses a foreign web listener even when the API port is ours", () => {
    const decision = identify({
      marker,
      holders: holders([501], [900]),
      parentOf: parentsFrom({ 501: 500, 500: 1, ...foreignRun }),
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/5173/);
  });

  it("refuses when nothing holds the web port", () => {
    const decision = identify({
      marker,
      holders: holders([501], []),
      parentOf: parentsFrom(launcherChildren),
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/5173/);
  });

  it("refuses when nothing holds the server port", () => {
    const decision = identify({
      marker,
      holders: holders([], [502]),
      parentOf: parentsFrom(launcherChildren),
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/3000/);
  });

  it("refuses a second, foreign listener sharing a port", () => {
    const decision = identify({
      marker,
      holders: holders([501, 900], [502]),
      parentOf: parentsFrom({ 501: 500, 502: 500, 500: 1, ...foreignRun }),
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/pid 900/);
  });

  it("refuses, rather than hangs on, a parent chain that loops", () => {
    const decision = identify({
      marker,
      holders: holders([900], [502]),
      parentOf: parentsFrom({ 900: 901, 901: 900, 502: 500 }),
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/pid 900\) could not be placed/);
  });

  it("refuses when a parent process cannot be read", () => {
    // Unknown ownership is not ownership: fail closed.
    const decision = identify({
      marker,
      holders: ours,
      parentOf: () => null,
    });

    expect(decision.ok).toBe(false);
  });

  it("refuses when the chain breaks off above the listener", () => {
    const decision = identify({
      marker,
      holders: holders([600], [502]),
      parentOf: parentsFrom({ 600: 601, 502: 500, 500: 1 }),
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/pid 600\) could not be placed/);
  });
  // A crashed launcher leaves its marker behind; its pid may belong to anyone
  // by the time `smoke:ready` runs (#1298).
  it("refuses a marker whose launcher is gone", () => {
    const decision = identify({
      marker,
      holders: ours,
      parentOf: parentsFrom(launcherChildren),
      startOf: () => null,
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/stale/i);
  });

  it("refuses a marker whose pid now belongs to a different process", () => {
    const decision = identify({
      marker,
      holders: ours,
      parentOf: parentsFrom(launcherChildren),
      startOf: () => "Thu Oct  1 09:30:00 2026",
    });

    expect(decision.ok).toBe(false);
    expect(decision.reason).toMatch(/stale/i);
  });
});

// `--check` runs before each screenshot, so it must skip the wait (#453).
describe("smoke-ready --check and --fit", () => {
  const script = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
    "scripts",
    "smoke-ready.mjs",
  );

  const budgetMs = 10_000;

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const runWithoutCockpit = (flag: string) => {
    vi.stubEnv("PORT", "1");
    vi.stubEnv("WEB_PORT", "2");
    return spawnSync(process.execPath, [script, flag], {
      encoding: "utf8",
      timeout: budgetMs,
    });
  };

  it.each(["--check", "--fit"])(
    "%s could not run, without waiting out the cockpit deadline when no cockpit runs",
    (flag) => {
      const result = runWithoutCockpit(flag);

      expect(result.signal).toBeNull();
      expect(result.status).toBe(2);
      expect(result.stdout.trim().split("\n").at(-1)).toMatch(
        new RegExp(`^\\[smoke:${flag.slice(2)}\\] could not run: `),
      );
    },
    budgetMs * 2,
  );
});

describe("processesWhenAsked", () => {
  it("lets a checkout without a marker refuse without listing the processes", () => {
    const processes = processesWhenAsked(() => {
      throw new Error("listed the processes");
    });

    expect(
      identifySmokeInstance({ marker: null, holders: [], ...processes }).reason,
    ).toMatch(/no smoke marker/);
  });

  it("answers every question from one listing", () => {
    const listings = [
      { startOf: () => "T0", parentOf: () => 500 },
      { startOf: () => "T1", parentOf: () => 501 },
    ];
    const processes = processesWhenAsked(() => {
      const listing = listings.shift();
      if (listing === undefined) throw new Error("no listing left");
      return listing;
    });

    expect(processes.startOf(600)).toBe("T0");
    expect(processes.parentOf(600)).toBe(500);
  });
});

describe("the smoke marker on disk", () => {
  it("reads back what the launcher wrote", async () => {
    const sandbox = await mkdtemp(join(tmpdir(), "maestro-marker-"));
    try {
      writeSmokeMarker(sandbox, { launcherPid: 4321, startedAt: "T0" });

      expect(readSmokeMarker(sandbox)).toEqual({
        launcherPid: 4321,
        startedAt: "T0",
      });
    } finally {
      await rm(sandbox, { recursive: true, force: true });
    }
  });

  // Every process descends from pid 1, so such a marker would vouch for anyone.
  it("distrusts a marker naming pid 1 as the launcher", async () => {
    const sandbox = await mkdtemp(join(tmpdir(), "maestro-marker-"));
    try {
      writeSmokeMarker(sandbox, { launcherPid: 1, startedAt: "T0" });

      expect(readSmokeMarker(sandbox)).toBeNull();
    } finally {
      await rm(sandbox, { recursive: true, force: true });
    }
  });

  // Older runs wrote the pid alone; nothing proves it still names the launcher.
  it("distrusts a marker written without a start time", async () => {
    const sandbox = await mkdtemp(join(tmpdir(), "maestro-marker-"));
    try {
      await writeFile(
        join(sandbox, MARKER_FILE),
        `${JSON.stringify({ launcherPid: 4321 })}\n`,
      );

      expect(readSmokeMarker(sandbox)).toBeNull();
    } finally {
      await rm(sandbox, { recursive: true, force: true });
    }
  });

  it("reports no marker for a sandbox left behind without one", async () => {
    const sandbox = await mkdtemp(join(tmpdir(), "maestro-marker-"));
    try {
      expect(readSmokeMarker(sandbox)).toBeNull();
    } finally {
      await rm(sandbox, { recursive: true, force: true });
    }
  });
});
