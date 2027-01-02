import type { HarnessState, InventoryPrimitive } from "@maestro/core";
import { vi } from "vitest";
import { RELEASED } from "../harness/harness-flow-fixture";
import type {
  DeleteLocalAnswer,
  DeletionCheckAnswer,
  DeletionChecks,
  HarnessAnswer,
  Held,
  InventoryAnswer,
  RegistryAnswer,
} from "../server-answer-test-helpers";
import { noRunningProposeRun, stubResponse } from "../test-utils";

export type DeletionAnswers = {
  harness?: HarnessAnswer;
  check?: DeletionCheckAnswer & Held;
};

export function stubDeletionServer(
  {
    primitives,
    inClone,
    afterDeletion,
  }: {
    primitives: InventoryPrimitive[];
    inClone: DeletionChecks;
    afterDeletion: HarnessState;
  },
  answers: DeletionAnswers,
) {
  const deletions: { type: string; name: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const running = noRunningProposeRun(input);
      if (running !== null) return running;
      if (url.startsWith("/api/registry")) {
        return stubResponse({ body: { repos: [] } } satisfies RegistryAnswer);
      }
      if (url.startsWith("/api/inventory/primitives")) {
        return stubResponse({
          body: { primitives, unreadTypes: [] },
        } satisfies InventoryAnswer);
      }
      if (url === "/api/harness/primitive/delete/check") {
        const check = answers.check ?? { body: inClone };
        await check.heldUntil;
        return stubResponse(check);
      }
      if (url === "/api/harness/primitive/delete") {
        const deletion = JSON.parse(String(init?.body));
        deletions.push(deletion);
        return stubResponse({
          body: { name: deletion.name },
        } satisfies DeleteLocalAnswer);
      }
      if (url.startsWith("/api/harness")) {
        return stubResponse(
          answers.harness ?? {
            body: deletions.length > 0 ? afterDeletion : RELEASED,
          },
        );
      }
      return stubResponse({ brokenBody: {}, status: 404 });
    }),
  );
  return deletions;
}
