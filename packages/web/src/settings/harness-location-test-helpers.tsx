import type { GitHubPage, HarnessRelease, HarnessState } from "@maestro/core";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import { RELEASED } from "../harness/harness-flow-fixture";
import { jsonResponse, renderWithQuery } from "../test-utils";
import { HarnessLocationPage } from "./harness-location-page";

const HARNESS_STATE = {
  ...RELEASED,
  latestRelease: { known: true, version: "v1.4.0" },
  localHeadCommit: null,
} satisfies HarnessState;

export function harnessAnswer(latestRelease: HarnessRelease) {
  return jsonResponse({
    ...HARNESS_STATE,
    latestRelease,
  } satisfies HarnessState);
}

export function skill(name: string) {
  return { type: "skill", name, description: `${name} skill` };
}

type Answer = Response | Promise<Response>;

type FakeServer = {
  inventoryPath?: string;
  githubRepository?: string | null;
  github?: GitHubPage;
  /** Called per read, so a re-read can see another answer. */
  primitives?: () => Answer;
  /** Called per Harness read; by default it answers release v1.4.0. */
  harness?: () => Answer;
  /** The connect answer for the path sent; by default it connects it. */
  connect?: (path: string) => Answer;
  scaffold?: (path: string) => Answer;
  /** What the next Browse returns; `null` is a cancel. */
  pick?: string | null;
};

export function stubServer(state: FakeServer = {}) {
  let inventoryPath = state.inventoryPath ?? "/home/me/harness";
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = init?.body
        ? (JSON.parse(String(init.body)) as { path: string })
        : undefined;
      if (url === "/api/folder-chooser") {
        return method === "POST"
          ? jsonResponse({ path: state.pick ?? null })
          : jsonResponse({ available: true });
      }
      if (url === "/api/inventory/config") {
        return jsonResponse({
          inventoryPath,
          githubRepository:
            state.githubRepository === undefined
              ? "acme/harness"
              : state.githubRepository,
          github: state.github,
        });
      }
      if (url === "/api/inventory/primitives") {
        return state.primitives
          ? state.primitives()
          : jsonResponse({ primitives: [skill("tdd"), skill("review")] });
      }
      if (url === "/api/harness/scaffold" && body && state.scaffold) {
        return state.scaffold(body.path);
      }
      if (url.startsWith("/api/harness")) {
        return state.harness
          ? state.harness()
          : harnessAnswer(HARNESS_STATE.latestRelease);
      }
      if (url === "/api/inventory/connect" && body) {
        if (state.connect) return state.connect(body.path);
        inventoryPath = body.path;
        return jsonResponse({
          outcome: "connected",
          inventoryPath: body.path,
          primitiveCount: 2,
        });
      }
      throw new Error(`unexpected ${method} ${url}`);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  const posts = (url: string) =>
    fetchMock.mock.calls
      .filter(([u, init]) => String(u) === url && init?.method === "POST")
      .map(([, init]) => JSON.parse(String(init?.body)));
  return { fetchMock, posts };
}

export function renderPage() {
  return renderWithQuery(
    <MemoryRouter
      useTransitions={false}
      initialEntries={["/settings/harness-location"]}
    >
      <HarnessLocationPage />
    </MemoryRouter>,
  );
}
