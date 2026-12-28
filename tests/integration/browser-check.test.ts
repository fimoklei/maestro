import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { basename, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  browserSession,
  requireCockpit,
} from "../../scripts/browser-check.mjs";

const WORKTREE = basename(join(import.meta.dirname, "../.."));

afterEach(() => {
  vi.unstubAllEnvs();
});

async function listenOnFreePort() {
  const server = createServer((_request, response) => response.end("cockpit"));
  await new Promise<void>((resolve) =>
    server.listen(0, "localhost", () => resolve()),
  );
  const { port } = server.address() as AddressInfo;
  const close = () => new Promise((resolve) => server.close(resolve));
  return { port, close };
}

describe("browserSession", () => {
  it("names the worktree's own session, with the purpose when it has one", () => {
    expect(browserSession().session).toBe(`maestro-${WORKTREE}`);
    expect(browserSession("filmstrip").session).toBe(
      `maestro-filmstrip-${WORKTREE}`,
    );
  });

  it("throws a failure to its caller instead of ending the process", () => {
    vi.stubEnv("PATH", "");

    expect(() => browserSession().browse("get", "url")).toThrow(
      "agent-browser is not installed",
    );
  });
});

describe("requireCockpit", () => {
  it("gives the address of the cockpit that answers", async () => {
    const { port, close } = await listenOnFreePort();
    vi.stubEnv("WEB_PORT", String(port));

    try {
      await expect(requireCockpit()).resolves.toBe(`http://localhost:${port}`);
    } finally {
      await close();
    }
  });

  it("refuses when no cockpit answers and says how to start one", async () => {
    const { port, close } = await listenOnFreePort();
    await close();
    vi.stubEnv("WEB_PORT", String(port));

    await expect(requireCockpit()).rejects.toThrow(
      `no cockpit answers at http://localhost:${port} — start \`pnpm smoke\` first`,
    );
  });
});
