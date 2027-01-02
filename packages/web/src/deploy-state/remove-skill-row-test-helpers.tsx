import type {
  DeployedPrimitive,
  DeployTarget,
  RemoveCheck,
  RemoveWarning,
} from "@maestro/core";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, useMemo } from "react";
import { toast } from "sonner";
import { vi } from "vitest";
import { driftViewModel } from "../drift/drift-view-model";
import type {
  RemoveAnswer,
  RemoveCheckAnswer,
} from "../server-answer-test-helpers";
import { jsonResponse, renderAtUrl, stubResponse } from "../test-utils";
import { ToastHost } from "../ui/toast";
import { useTableScreen } from "../ui/use-table-screen";
import { ScreenWritesContext } from "../ui/use-write-action";
import { SelectedSkills } from "./selected-skills";
import { repoSkillRows } from "./skill-list-row";

// Sonner keeps toasts in a module-global store that leaks across tests.
export const clearToasts = () => toast.dismiss();

/** A settled table screen's writes and its toast host, around a flow mounted alone. */
export function ScreenHost({ children }: { children: ReactNode }) {
  const state = useTableScreen({
    name: "Deploy-state",
    reading: false,
    settled: true,
    failure: null,
    readFailed: false,
    summary: null,
    onReread: () => {},
  });
  const writes = useMemo(
    () => ({ report: state.report, settle: state.settle, open: state.open }),
    [state.report, state.settle, state.open],
  );
  return (
    <ScreenWritesContext.Provider value={writes}>
      {children}
      <ToastHost />
    </ScreenWritesContext.Provider>
  );
}

const PENDING_DRIFT = driftViewModel({ data: undefined, isError: false });

export const tdd = { type: "skill" as const, name: "tdd", version: "v0.5.0" };
export const REPO = "/Users/me/project";
export const REPO_NAME = "…/me/project";

export const CONFIRM = "Remove skill";

// Opening the confirmation also fetches the preflight check, so tests filter it out.
export const removeCalls = (fetchMock: { mock: { calls: unknown[][] } }) =>
  fetchMock.mock.calls.filter(([path]) => path === "/api/deploy/remove");

export const preflightCalls = (fetchMock: { mock: { calls: unknown[][] } }) =>
  fetchMock.mock.calls.filter(
    ([path]) => path === "/api/deploy/remove/preflight",
  );

export function checkFor(
  warning: RemoveWarning | null,
  init: RequestInit,
): RemoveCheck {
  const { target } = JSON.parse(String(init.body)) as {
    target: { kind: string };
  };
  return target.kind === "repo"
    ? { scope: "repo", warning }
    : {
        scope: "global",
        tools: [
          { tool: "claude", path: "~/.claude/skills", detected: true, warning },
          { tool: "codex", path: "~/.agents/skills", detected: true, warning },
        ],
      };
}

export const RECEIPT = "b".repeat(64);

function removedFrom(init: RequestInit): RemoveAnswer {
  const { target } = JSON.parse(String(init.body)) as { target: DeployTarget };
  return {
    body: {
      removed: {
        type: "skill",
        name: "tdd",
        version: "v0.5.0",
        scope:
          target.kind === "repo"
            ? { kind: "repo" }
            : { kind: "global", tools: ["claude", "codex"] },
      },
    },
  };
}

export function stubFetch(
  warning: RemoveWarning | null,
  onRemove: (init: RequestInit) => Response | Promise<Response> = (init) =>
    stubResponse(removedFrom(init)),
) {
  const fetchMock = vi.fn(async (path: string, init: RequestInit) =>
    path === "/api/deploy/remove/preflight"
      ? stubResponse({
          body: { check: checkFor(warning, init), receipt: RECEIPT },
        } satisfies RemoveCheckAnswer)
      : onRemove(init),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export function renderRow({
  target = { kind: "repo", repoPath: REPO } as
    | { kind: "repo"; repoPath: string }
    | { kind: "global"; folders: string[] },
  onRemoved = vi.fn(),
  primitives = [tdd],
  name = REPO_NAME,
}: {
  target?:
    | { kind: "repo"; repoPath: string }
    | { kind: "global"; folders: string[] };
  onRemoved?: () => void;
  primitives?: DeployedPrimitive[];
  /** The row's name, as the Deploy-state table shows it. */
  name?: string;
} = {}) {
  const list = (primitives: DeployedPrimitive[]) => (
    <ScreenHost>
      <SelectedSkills
        basis={{ checked: false, readVersion: "0", listFit: () => true }}
        row={{
          primitives,
          skillRows: repoSkillRows(primitives, PENDING_DRIFT),
          drift: PENDING_DRIFT,
          target: target.kind === "repo" ? { ...target, name } : target,
          wire: target.kind === "repo" ? target : { kind: "global" },
          name,
          updateName: name,
        }}
        onRemoved={onRemoved}
        headingRef={null}
      />
    </ScreenHost>
  );
  const { rerender } = renderAtUrl(list(primitives), "/");
  const withoutTdd = () => rerender(list([]));
  return { onRemoved, withoutTdd };
}

export async function openRemoveDialog(skill = "tdd") {
  await userEvent.click(
    screen.getByRole("button", { name: `Actions for ${skill}` }),
  );
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "Remove skill" }),
  );
  return screen.findByRole("dialog");
}

export { jsonResponse, screen, userEvent, within };
