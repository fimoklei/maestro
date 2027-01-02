import type { BulkRemoveReport, DeployTarget } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../api/http";
import {
  removalNoticeFor,
  removeNotice,
} from "../deploy-state/removal-notice-copy";
import type {
  BulkRemoveAnswer,
  RemoveCheckAnswer,
  TargetCheckRefusal,
} from "../server-answer-test-helpers";
import {
  findReportSummary,
  renderWithQuery,
  stubResponse,
} from "../test-utils";
import type { NoticeCopy } from "../ui/notice";
import { plainText } from "../ui/phrase";
import { BulkRemoveRun } from "./bulk-remove-skill-action";
import type { BulkRemoveCandidate } from "./bulk-remove-targets";

afterEach(() => {
  vi.unstubAllGlobals();
});

const candidate = (
  target: DeployTarget,
  label: string,
): BulkRemoveCandidate => ({ target, label, version: "v1.0.0", mark: null });

const GLOBAL = candidate({ kind: "global" }, "Global");
const WEB = candidate({ kind: "repo", repoPath: "/dev/web" }, "/dev/web");
const API = candidate({ kind: "repo", repoPath: "/dev/api" }, "/dev/api");

async function openRemoval({
  targets,
  refusals = {},
  report,
}: {
  targets: BulkRemoveCandidate[];
  refusals?: Record<string, TargetCheckRefusal>;
  report: Omit<BulkRemoveReport, "name">;
}): Promise<HTMLElement> {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      if (!url.endsWith("/remove/preflight")) {
        return stubResponse({
          body: { name: "tdd", ...report },
        } satisfies BulkRemoveAnswer);
      }
      const { target } = JSON.parse(String(init.body)) as {
        target: DeployTarget;
      };
      const refusal =
        refusals[target.kind === "global" ? "Global" : target.repoPath];
      return stubResponse(
        (refusal === undefined
          ? {
              body: {
                check: { scope: "repo", warning: null },
                receipt: "a".repeat(64),
              },
            }
          : { body: refusal, status: 409 }) satisfies RemoveCheckAnswer,
      );
    }),
  );
  renderWithQuery(
    <BulkRemoveRun skillName="tdd" targets={targets} onClose={vi.fn()} />,
  );
  return screen.findByRole("dialog");
}

async function remove(dialog: HTMLElement) {
  const confirm = await waitFor(() => {
    const button = within(dialog).getByRole("button", { name: /^Remove from/ });
    expect(button).not.toHaveAttribute("aria-disabled");
    return button;
  });
  await userEvent.click(confirm);
  await findReportSummary(dialog);
}

const rowsOf = (group: HTMLElement) =>
  within(group)
    .getAllByRole("listitem")
    .map((row) => row.textContent);

const reported = (dialog: HTMLElement, name: string) =>
  rowsOf(within(dialog).getByRole("region", { name }));

const inlineWords = ({ label, message, detail }: NoticeCopy) =>
  `✕${label}${plainText(message)}${plainText(detail ?? "")}`;

const REMOVED_WEB = { target: WEB.target, version: "v1.0.0" };

describe("the Remove dialog for several targets: a bar or rows", () => {
  it("states a refused target the same way before the removal and in the Report", async () => {
    const refusal = {
      error: "deployed-diverged-from-lock" as const,
      folders: ["~/.claude-work/skills"],
      former: ["~/.claude-work/skills"],
    };
    const dialog = await openRemoval({
      targets: [GLOBAL, WEB],
      refusals: { Global: refusal },
      report: {
        removed: [REMOVED_WEB],
        refused: [
          { target: GLOBAL.target, reason: "deployed-diverged-from-lock" },
        ],
        failed: [],
      },
    });
    const words = `Global${inlineWords(
      removeNotice(new HttpError(409, "", refusal.error, refusal), null),
    )}`;

    const listed = await within(dialog).findByRole("group", {
      name: "✕ Can't be removed · 1",
    });
    expect(rowsOf(listed)).toEqual([words]);
    expect(within(dialog).queryByRole("alert")).toBeNull();

    await remove(dialog);

    expect(reported(dialog, "Refused · 1")).toEqual([words]);
    expect(within(dialog).queryByRole("alert")).toBeNull();
  });

  it("states one cause that stopped every target in a bar over the names", async () => {
    const reason = "manifest-not-recognised" as const;
    const dialog = await openRemoval({
      targets: [WEB, API],
      report: {
        removed: [],
        refused: [],
        failed: [
          { target: WEB.target, reason },
          { target: API.target, reason },
        ],
      },
    });
    await remove(dialog);

    const { label, wholeRun, message, detail } = removalNoticeFor(
      reason,
      null,
      "unknown",
    );
    expect(wholeRun).toBe("Nothing was removed.");
    expect(within(dialog).getByRole("alert").textContent).toBe(
      `✕${label}${wholeRun} ${plainText(message)}${plainText(detail ?? "")}`,
    );
    expect(reported(dialog, "Failed · 2")).toEqual(["/dev/web", "/dev/api"]);
  });

  it("shares one row between targets with one reason once another target was cleared", async () => {
    const reason = "kept-diverged-from-lock" as const;
    const dialog = await openRemoval({
      targets: [GLOBAL, WEB, API],
      report: {
        removed: [REMOVED_WEB],
        refused: [],
        failed: [
          { target: GLOBAL.target, reason },
          { target: API.target, reason },
        ],
      },
    });
    await remove(dialog);

    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(reported(dialog, "Failed · 2")).toEqual([
      `Global, /dev/api${inlineWords(removalNoticeFor(reason, null, "unknown"))}`,
    ]);
    expect(dialog).not.toHaveTextContent(/Nothing was removed/);
  });
});
