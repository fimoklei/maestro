import type {
  BatchRequest,
  HarnessStageRow,
  HarnessState,
  PullRequestsBefore,
  ReleasePlan,
  RestartReport,
  RunProgress,
} from "@maestro/core";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { toast } from "sonner";
import { afterEach, beforeEach, vi } from "vitest";
import { CATEGORIES_PAGE } from "../settings/settings-pages";
import { htmlElement, jsonResponse, renderWithQuery } from "../test-utils";
import { ToastHost } from "../ui/toast";
import { HarnessView } from "./harness-view";
import { rowWords } from "./item-words";
import { stageRow as row } from "./stage-row-fixture";
import type { ReleaseWithdrawalChecked } from "./use-harness";

export { row };

export const RELEASED: HarnessState = {
  origin: "github.com/acme/harness",
  latestRelease: { known: true, version: "v0.5.0" },
  defaultBranch: "main",
  releaseState: "released",
  freshness: { outcome: null, lastFetchedAt: null },
  cloneSync: "current",
  localHeadCommit: "local-head",
  waiting: [],
  stages: {
    proposal: { outcome: "read", rows: [] },
    review: { outcome: "read", rows: [] },
    release: { outcome: "read", rows: [] },
  },
};

// The state a stage's rows make, leaving the other two confirmed empty.
export const withStages = (
  state: HarnessState,
  rows: Partial<Record<"proposal" | "review" | "release", HarnessStageRow[]>>,
): HarnessState => ({
  ...state,
  stages: {
    proposal: { outcome: "read", rows: rows.proposal ?? [] },
    review: { outcome: "read", rows: rows.review ?? [] },
    release: { outcome: "read", rows: rows.release ?? [] },
  },
});

// A release plan with one added skill, priced from v1.2.3.
export const PLAN = {
  delta: [
    {
      type: "skill",
      kind: "added",
      change: "addition",
      name: "research",
      author: "Grace",
    },
  ],
  previousTag: "v1.2.3",
  previousTagCommit: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  proposedStep: "minor",
  reason: "A skill was added.",
  versions: { major: "v2.0.0", minor: "v1.3.0", patch: "v1.2.4" },
  revision: "0123456789abcdef0123456789abcdef01234567",
  defaultBranch: "main",
  findings: [{ skill: "broken", problem: "missing-manifest" }],
  blocked: null,
} satisfies ReleasePlan;

export const BATCH_RUN_ID = "0b6d7c1e-2f3a-4b5c-8d9e-1f2a3b4c5d6e";

export const NONE_BEFORE: PullRequestsBefore = { outcome: "read", known: [] };

type ProgressAnswer =
  | { body: RunProgress; status?: number }
  | { status: number; body: unknown }
  | "fails"
  | "hangs";

function progressAnswer(
  answer: ProgressAnswer | undefined,
  signal: AbortSignal | null | undefined,
): Promise<Response> {
  if (answer === undefined) {
    return Promise.resolve(jsonResponse({}, 500));
  }
  if (answer === "fails") {
    return Promise.reject(new TypeError("Failed to fetch"));
  }
  if (answer === "hangs") {
    return new Promise((_, reject) => {
      signal?.addEventListener("abort", () =>
        reject(new DOMException("The read timed out.", "AbortError")),
      );
    });
  }
  return Promise.resolve(jsonResponse(answer.body, answer.status));
}

export function stubHarnessServer(options: {
  read: {
    body: unknown;
    status?: number;
    heldUntil?: Promise<void>;
    afterPublish?: unknown;
    afterPromote?: unknown;
    /** The status every read answers once a write has landed. */
    afterWriteStatus?: number;
  };
  // `retry` answers every check after the open-time one, so a test can move
  // the picture under a dialog that is already open.
  refresh?: {
    body: unknown;
    status?: number;
    rejects?: boolean;
    heldUntil?: Promise<void>;
    afterPublish?: unknown;
    retry?: { body: unknown; status?: number };
  };
  // One entry per plan request, so a test can hold the second one and read
  // what the reopened dialog shows while it is still in flight.
  plan?: {
    body: unknown;
    status?: number;
    holds?: (Promise<void> | undefined)[];
  };
  // `afterPublish` on either route is what it answers once a publish has gone
  // through. `retry` answers every call after the first.
  publish?: {
    body: unknown;
    status?: number;
    retry?: { body: unknown; status?: number };
  };
  promote?: { body: unknown; status?: number };
  promoteHeldUntil?: Promise<void>;
  promptRead?: { body: unknown; status?: number; heldUntil?: Promise<void> };
  promotions?: Record<string, unknown>[];
  batch?: {
    status?: number;
    body?: unknown;
    heldUntil?: Promise<void>;
    progress?: ProgressAnswer[];
    running?: RunProgress;
    restartReport?: { body: RestartReport } | { status: number; body: unknown };
  };
  restartReports?: Record<string, unknown>[];
  batches?: Record<string, unknown>[];
  // `retry` answers every call after the first.
  deletion?: {
    body: unknown;
    status?: number;
    heldUntil?: Promise<void>;
    retry?: { body: unknown; status?: number };
  };
  deletions?: Record<string, unknown>[];
  // `retry` answers every call after the first.
  localDeletion?: {
    body: unknown;
    status?: number;
    retry?: { body: unknown; status?: number };
  };
  // One entry per Delete skill check; the last one answers every later check.
  deletionChecks?: {
    body: unknown;
    status?: number;
    heldUntil?: Promise<void>;
  }[];
  localDeletions?: Record<string, unknown>[];
  restore?: { body: unknown; status?: number };
  restores?: Record<string, unknown>[];
  discard?: { body: unknown; status?: number };
  discards?: Record<string, unknown>[];
  discardCheck?: { body: unknown; status?: number };
  proposal?: { body: unknown; status?: number };
  proposals?: { action: string; body: Record<string, unknown> }[];
  // Withdraw proposal's file check; no files by default.
  withdrawCheck?: { body: unknown; status?: number; heldUntil?: Promise<void> };
  confirmations?: Record<string, unknown>[];
  // Withdraw from release's check; one token by default.
  releaseWithdrawalCheck?: {
    body: unknown;
    status?: number;
    heldUntil?: Promise<void>;
  };
  // `thenRead` answers every Harness read after this answer, refusal or not.
  releaseWithdrawal?: { body: unknown; status?: number; thenRead?: unknown };
  releaseWithdrawals?: Record<string, unknown>[];
  inventory?: {
    body?: unknown;
    status?: number;
    afterPublish?: { body?: unknown; status?: number };
  };
}) {
  const calls: string[] = [];
  let planCalls = 0;
  let publishCalls = 0;
  let deletionCalls = 0;
  let localDeletionCalls = 0;
  let checkCalls = 0;
  let refreshCalls = 0;
  let progressReads = 0;
  let published = false;
  let promoted = false;
  let thenRead: { body: unknown } | null = null;
  const answer = (route: {
    body: unknown;
    afterPublish?: unknown;
    afterPromote?: unknown;
  }) => {
    if (published && "afterPublish" in route) {
      return route.afterPublish;
    }
    return promoted && "afterPromote" in route
      ? route.afterPromote
      : route.body;
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.startsWith("/api/harness/release-plan")) {
        const plan = options.plan ?? { body: {}, status: 500 };
        await ("holds" in plan ? plan.holds?.[planCalls] : undefined);
        planCalls += 1;
        return jsonResponse(plan.body, plan.status);
      }
      if (url === "/api/harness/release/withdraw/check") {
        const categories = JSON.parse(String(init?.body)).type === "categories";
        const check = options.releaseWithdrawalCheck ?? {
          body: {
            confirmation: "token-1",
            withdrawal: categories
              ? { type: "categories", effect: "reverts" }
              : { type: "skill", effect: "reverts", pendingProposal: "edit" },
          } satisfies ReleaseWithdrawalChecked,
        };
        await check.heldUntil;
        return jsonResponse(check.body, check.status);
      }
      if (url === "/api/harness/release/withdraw") {
        options.releaseWithdrawals?.push(JSON.parse(String(init?.body)));
        const back = options.releaseWithdrawal ?? { body: {}, status: 500 };
        if ((back.status ?? 200) < 400) {
          promoted = true;
        }
        if (back.thenRead !== undefined) {
          thenRead = { body: back.thenRead };
        }
        return jsonResponse(back.body, back.status);
      }
      if (url === "/api/harness/proposal/withdraw/check") {
        const check = options.withdrawCheck ?? {
          body: { files: [], effect: "replaced" },
        };
        await check.heldUntil;
        return jsonResponse(check.body, check.status);
      }
      if (url.startsWith("/api/harness/proposal/")) {
        options.proposals?.push({
          action: url.slice("/api/harness/proposal/".length),
          body: JSON.parse(String(init?.body)),
        });
        const act = options.proposal ?? { body: { ok: true } };
        if ((act.status ?? 200) < 400) {
          promoted = true;
        }
        return jsonResponse(act.body, act.status);
      }
      if (url === "/api/harness/promote/deletion") {
        options.deletions?.push(JSON.parse(String(init?.body)));
        const first = options.deletion ?? { body: {}, status: 500 };
        const answered =
          deletionCalls > 0 && first.retry !== undefined ? first.retry : first;
        deletionCalls += 1;
        await ("heldUntil" in answered ? answered.heldUntil : undefined);
        if ((answered.status ?? 200) < 400) {
          promoted = true;
        }
        return jsonResponse(answered.body, answered.status);
      }
      if (url === "/api/harness/primitive/delete/check") {
        const checks = options.deletionChecks ?? [{ body: {}, status: 500 }];
        const check = checks[Math.min(checkCalls, checks.length - 1)];
        checkCalls += 1;
        await check?.heldUntil;
        return jsonResponse(check?.body, check?.status);
      }
      if (url === "/api/harness/primitive/delete") {
        options.localDeletions?.push(JSON.parse(String(init?.body)));
        const first = options.localDeletion ?? { body: {}, status: 500 };
        const gone =
          localDeletionCalls > 0 && first.retry !== undefined
            ? first.retry
            : first;
        localDeletionCalls += 1;
        if ((gone.status ?? 200) < 400) {
          promoted = true;
        }
        return jsonResponse(gone.body, gone.status);
      }
      if (url === "/api/harness/primitive/restore") {
        options.restores?.push(JSON.parse(String(init?.body)));
        const back = options.restore ?? { body: {}, status: 500 };
        if ((back.status ?? 200) < 400) {
          promoted = true;
        }
        return jsonResponse(back.body, back.status);
      }
      if (url === "/api/harness/primitive/discard/check") {
        const check = options.discardCheck ?? { body: { effect: "replaced" } };
        return jsonResponse(check.body, check.status);
      }
      if (url === "/api/harness/primitive/discard") {
        options.discards?.push(JSON.parse(String(init?.body)));
        const back = options.discard ?? { body: {}, status: 500 };
        if ((back.status ?? 200) < 400) {
          promoted = true;
        }
        return jsonResponse(back.body, back.status);
      }
      if (url === "/api/harness/promote/batch" && init?.method !== "POST") {
        const running = options.batch?.running;
        return jsonResponse({
          running:
            running === undefined
              ? null
              : { runId: BATCH_RUN_ID, progress: running },
        });
      }
      if (url === "/api/harness/promote/batch/restart-report") {
        options.restartReports?.push(JSON.parse(String(init?.body)));
        const report = options.batch?.restartReport ?? {
          body: {},
          status: 500,
        };
        return jsonResponse(
          report.body,
          "status" in report ? report.status : 200,
        );
      }
      if (url === "/api/harness/promote/batch") {
        const sent = JSON.parse(String(init?.body)) as {
          items: BatchRequest[];
        };
        options.batches?.push(sent);
        const batch = options.batch ?? { body: {}, status: 500 };
        await batch.heldUntil;
        const status = batch.status ?? 202;
        if (status >= 400) {
          return jsonResponse(batch.body, status);
        }
        promoted = true;
        const progress: RunProgress = {
          items: sent.items,
          outcomes: [],
          running: null,
          before: NONE_BEFORE,
          end: null,
        };
        return jsonResponse({ runId: BATCH_RUN_ID, progress }, status);
      }
      if (url === `/api/harness/promote/batch/${BATCH_RUN_ID}`) {
        const answers = options.batch?.progress ?? [];
        const progress = answers[Math.min(progressReads, answers.length - 1)];
        progressReads += 1;
        return progressAnswer(progress, init?.signal);
      }
      if (url === "/api/harness/prompt/read") {
        const read = options.promptRead ?? { body: {}, status: 500 };
        await ("heldUntil" in read ? read.heldUntil : undefined);
        return jsonResponse(read.body, read.status);
      }
      if (url === "/api/harness/promote") {
        options.promotions?.push(JSON.parse(String(init?.body)));
        await options.promoteHeldUntil;
        const push = options.promote ?? { body: {}, status: 500 };
        if ((push.status ?? 200) < 400) {
          promoted = true;
        }
        return jsonResponse(push.body, push.status);
      }
      if (url === "/api/harness/release") {
        options.confirmations?.push(JSON.parse(String(init?.body)));
        const first = options.publish ?? { body: {}, status: 500 };
        const pub =
          publishCalls > 0 && first.retry !== undefined ? first.retry : first;
        publishCalls += 1;
        if ((pub.status ?? 200) < 400) {
          published = true;
        }
        return jsonResponse(pub.body, pub.status);
      }
      if (url.startsWith("/api/inventory/primitives")) {
        const inventory = options.inventory ?? {};
        const answered =
          published && inventory.afterPublish !== undefined
            ? inventory.afterPublish
            : inventory;
        return jsonResponse(
          answered.body ?? { primitives: [] },
          answered.status,
        );
      }
      if (url.startsWith("/api/harness/refresh")) {
        const first = options.refresh ?? options.read;
        const refresh =
          refreshCalls > 0 && "retry" in first && first.retry !== undefined
            ? first.retry
            : first;
        refreshCalls += 1;
        if ("rejects" in refresh && refresh.rejects === true) {
          throw new TypeError("Failed to fetch");
        }
        await ("heldUntil" in refresh ? refresh.heldUntil : undefined);
        return jsonResponse(answer(refresh), refresh.status);
      }
      // Held by the test rather than by a timer, so the race is decided by
      // hand and not by the clock.
      await options.read.heldUntil;
      return jsonResponse(
        thenRead?.body ?? answer(options.read),
        promoted && options.read.afterWriteStatus !== undefined
          ? options.read.afterWriteStatus
          : options.read.status,
      );
    }),
  );
  return calls;
}

export function renderHarness() {
  // StrictMode, because the real app mounts under it and replays every effect
  // — the open-time refresh must still be one request.
  return renderWithQuery(
    <StrictMode>
      <MemoryRouter useTransitions={false} initialEntries={["/harness"]}>
        <Routes>
          <Route path="/harness" element={<HarnessView written={null} />} />
          {/* Where Open Categories in Settings lands. */}
          <Route
            path={CATEGORIES_PAGE.to}
            element={<p>Categories in Settings</p>}
          />
        </Routes>
      </MemoryRouter>
      <ToastHost />
    </StrictMode>,
  );
}

export const STAGE_TITLES = [
  "Pending proposal",
  "Pending review",
  "Pending release",
];

// The screen's one status region; a notice carries a role of its own.
export const harnessRegion = () => {
  const region = screen
    .getAllByRole("status")
    .find((each) => each.classList.contains("sr-only"));
  if (region === undefined) throw new Error("no status region");
  return region;
};

export const harnessGrid = () =>
  screen.findByRole("grid", { name: "Harness table" });

// A group header is a row with no id of its own that starts with a stage name;
// data rows carry the id the grid's cursor points at.
const isStageHeader = (row: HTMLElement) =>
  row.id === "" &&
  STAGE_TITLES.some((title) => (row.textContent ?? "").startsWith(title));

export async function stageHeaders(): Promise<string[]> {
  return within(await harnessGrid())
    .getAllByRole("row")
    .filter(isStageHeader)
    .map((row) => row.textContent ?? "");
}

export async function stageHeader(stage: string): Promise<HTMLElement> {
  const header = within(await harnessGrid())
    .getAllByRole("row")
    .find((row) => isStageHeader(row) && row.textContent?.startsWith(stage));
  if (header === undefined) throw new Error(`no ${stage} group`);
  return header;
}

export async function stageRows(stage: string): Promise<HTMLElement[]> {
  const rows: HTMLElement[] = [];
  let current: string | null = null;
  for (const row of within(await harnessGrid())
    .getAllByRole("row")
    .slice(1)) {
    if (isStageHeader(row)) {
      current =
        STAGE_TITLES.find((title) => row.textContent?.startsWith(title)) ??
        null;
      continue;
    }
    if (current === stage) rows.push(row);
  }
  return rows;
}

export async function openPane(skill: string, stage = "Pending proposal") {
  const row = (await stageRows(stage)).find(
    (each) => within(each).queryByText(skill) !== null,
  );
  if (row === undefined) throw new Error(`no ${skill} in ${stage}`);
  await userEvent.click(within(row).getByText(skill));
  return screen.findByRole("complementary", { name: `${skill} detail` });
}

export const ON_DISK: HarnessState = {
  ...RELEASED,
  freshness: {
    outcome: "fetched",
    lastFetchedAt: "2026-08-03T11:56:00.000Z",
  },
  stages: {
    proposal: {
      outcome: "read",
      rows: [
        row("pending-proposal", "lint-rules", "not-yet-proposed"),
        row("pending-proposal", "code-review", "not-yet-proposed"),
      ],
    },
    review: { outcome: "read", rows: [] },
    release: { outcome: "read", rows: [] },
  },
};

export const openRowMenu = async (
  name: string,
  stage = "Pending proposal",
  type: HarnessStageRow["type"] = "skill",
) => {
  await userEvent.click(
    await screen.findByRole("button", {
      name: `Actions for ${name} ${rowWords(type).noun} in ${stage}`,
    }),
  );
  return screen.findByRole("menu");
};

export const promoteRow = async (skill: string) => {
  const menu = await openRowMenu(skill);
  await userEvent.click(
    within(menu).getByRole("menuitem", { name: /^propose change$/i }),
  );
};

export const HARNESS_NOW = new Date("2026-08-03T12:00:00.000Z");

// A fixed date, so "4 min ago" is the same sentence on every run, and no stub
// outlives its test. Call once at the top of each file.
// Only Date is faked: faked timers make every findBy and waitFor poll wait on
// the fake clock. A test that steps time fakes the timers itself.
export function installHarnessHooks() {
  beforeEach(() => {
    vi.useFakeTimers({
      now: HARNESS_NOW,
      toFake: ["Date"],
      shouldAdvanceTime: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    // Sonner keeps toasts in a module-global store that leaks across tests.
    toast.dismiss();
  });
}

/** Import prompts opens on Paste text; this switches it to Choose files. */
export async function chooseFilesSource(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
) {
  await user.click(
    within(
      within(dialog).getByRole("group", { name: "Prompt source" }),
    ).getByRole("button", { name: "Choose files" }),
  );
}

export async function findBandImport() {
  const title = await screen.findByRole("heading", {
    level: 1,
    name: "Harness",
  });
  return within(htmlElement(title.closest('[data-band="1"]'))).findByRole(
    "button",
    { name: "Import" },
  );
}
