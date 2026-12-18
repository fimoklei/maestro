import type {
  DeployedPrimitive,
  GlobalFolderState,
  GlobalTargetState,
  PendingOperation,
  SkippedEntry,
} from "@maestro/core";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useSearchParams } from "react-router";
import { vi } from "vitest";
import { inventoryPathFor } from "../inventory/inventory-views";
import { jsonResponse, renderWithQuery } from "../test-utils";
import { ToastHost } from "../ui/toast";
import { openRowLink } from "../ui/use-table-screen";
import { DeployStateView } from "./deploy-state-view";

// Answered by URL. A body is served with 200; `{ status, body }` sets the status.
type Answer = unknown | { status: number; body: unknown };

export type ServerState = {
  repos?: string[] | Answer;
  global?: GlobalAnswer | { status: number; body: unknown } | Promise<Response>;
  repo?: Record<string, Answer>;
  // "global" or a repo path; defaults to nothing behind.
  drift?: Record<string, Answer>;
  other?: (url: string, init?: RequestInit) => Response | Promise<Response>;
};

const isStatus = (
  answer: Answer,
): answer is { status: number; body: unknown } =>
  typeof answer === "object" &&
  answer !== null &&
  "status" in answer &&
  "body" in answer;

// A pending promise stands for a read that never answers.
const respond = (answer: Answer): Response | Promise<Response> =>
  answer instanceof Promise
    ? answer
    : isStatus(answer)
      ? jsonResponse(answer.body, answer.status)
      : jsonResponse(answer, 200);

const EMPTY_TARGET = { primitives: [], skipped: [] };

/** The Global read as the server answers it. */
export type GlobalAnswer = GlobalTargetState & {
  skipped: SkippedEntry[];
  otherOrigins: string[];
  pendingOperation?: PendingOperation;
};

/**
 * One target with its folders. A tool left out of `copies` is not detected;
 * its folder holds no copy.
 */
export function globalAnswer(
  copies: { claude?: DeployedPrimitive[]; codex?: DeployedPrimitive[] },
  extra: Partial<Omit<GlobalAnswer, "primitives" | "folders">> = {},
): GlobalAnswer & { folders: [GlobalFolderState, GlobalFolderState] } {
  const folder = (
    path: string,
    tool: "claude" | "codex",
  ): GlobalFolderState => ({
    path,
    tool,
    detected: copies[tool] !== undefined,
    primitives: copies[tool] ?? [],
  });
  const all = [...(copies.claude ?? []), ...(copies.codex ?? [])];
  const primitives = all.filter(
    (copy, index) => all.findIndex((each) => each.name === copy.name) === index,
  );
  return {
    primitives,
    folders: [
      folder("~/.claude/skills", "claude"),
      folder("~/.agents/skills", "codex"),
    ],
    skipped: [],
    otherOrigins: [],
    ...extra,
  };
}

export function stubServer(read: () => ServerState) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const state = read();
      if (url === "/api/registry/repos") {
        const repos = state.repos ?? [];
        return Array.isArray(repos)
          ? jsonResponse({ repos: repos.map((path) => ({ path })) })
          : respond(repos);
      }
      if (url === "/api/deploy-state/global") {
        return respond(state.global ?? globalAnswer({}));
      }
      if (url.startsWith("/api/deploy-state?repo=")) {
        const repo = decodeURIComponent(url.split("repo=")[1] ?? "");
        return respond(state.repo?.[repo] ?? EMPTY_TARGET);
      }
      if (url === "/api/drift/global") {
        return respond(state.drift?.global ?? { behind: [] });
      }
      if (url.startsWith("/api/drift?repo=")) {
        const repo = decodeURIComponent(url.split("repo=")[1] ?? "");
        return respond(state.drift?.[repo] ?? { behind: [] });
      }
      if (state.other) {
        return state.other(url, init);
      }
      throw new Error(`unexpected request ${url}`);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// The import's two routes: `check` answers the check; every run body is kept.
export function importRoutes(
  check: () => Response | Promise<Response>,
  run: (names: string[]) => Response | Promise<Response>,
) {
  const sent: unknown[] = [];
  const other: NonNullable<ServerState["other"]> = (url, init) => {
    if (url === "/api/deploy/import-local-edits/check") {
      return check();
    }
    if (url === "/api/deploy/import-local-edits") {
      const body = JSON.parse(String(init?.body)) as { names: string[] };
      sent.push(body);
      return run(body.names);
    }
    throw new Error(`unexpected request ${url}`);
  };
  return { sent, other };
}

export const landed = (names: string[]) =>
  jsonResponse({ outcomes: names.map((name) => ({ name, refusal: null })) });

// Stands in for the Harness screen: shows which skill it was asked to open.
function HarnessProbe() {
  const [params] = useSearchParams();
  const open = params.get("open");
  return <p>harness view {open?.split(":").at(-1) ?? "with no skill open"}</p>;
}

/** `fits` answers the pane's "does Deployed skills fit" measurement. */
export function renderDeployState(
  open?: string,
  { fits = true }: { fits?: boolean } = {},
) {
  return renderWithQuery(
    <MemoryRouter
      useTransitions={false}
      initialEntries={[open === undefined ? "/" : openRowLink("/", open)]}
    >
      <Routes>
        <Route path="/" element={<DeployStateView listFit={() => fits} />} />
        <Route
          path={inventoryPathFor("skill")}
          element={<p>inventory view</p>}
        />
        <Route path="/harness" element={<HarnessProbe />} />
      </Routes>
      {/* At the root, as in the app: a toast outlives the screen that raised it. */}
      <ToastHost />
    </MemoryRouter>,
  );
}

export const grid = () =>
  screen.getByRole("grid", { name: "Deploy-state table" });

export function rowOf(name: string): HTMLElement {
  const row = within(grid())
    .getAllByRole("row")
    .find((candidate) => {
      const first = within(candidate).queryAllByRole("gridcell")[0];
      return (
        first !== undefined &&
        first.querySelector("[aria-expanded]") === null &&
        first.textContent?.startsWith(name)
      );
    });
  if (row === undefined) throw new Error(`no row for ${name}`);
  return row;
}

export const GITHUB_CELL = 4;

export function cellsOf(name: string): string[] {
  return within(rowOf(name))
    .getAllByRole("gridcell")
    .filter((_, index) => index !== GITHUB_CELL)
    .slice(0, 4)
    .map(visibleText);
}

// What a sighted reader sees: a word only a screen reader hears is left out.
function visibleText(cell: HTMLElement): string {
  const copy = cell.cloneNode(true) as HTMLElement;
  for (const hidden of copy.querySelectorAll(".sr-only")) hidden.remove();
  return copy.textContent ?? "";
}

export async function findRow(name: string): Promise<HTMLElement> {
  await screen.findAllByText(name);
  return rowOf(name);
}

export async function openPane(name: string) {
  await userEvent.click(
    within(await findRow(name)).getAllByRole("gridcell")[0] as HTMLElement,
  );
  return screen.findByRole("complementary", { name: `${name} detail` });
}

export const RECENT = () => new Date().toISOString();

/** A pane fact's value element, found by its label. */
export const factValue = (pane: HTMLElement, label: string) =>
  within(pane)
    .queryAllByText(label)
    .find((element) => element.tagName === "DT")?.nextElementSibling as
    | HTMLElement
    | undefined;
