import type { DeployedPrimitive, ReleaseHead } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  DriftAnswer,
  DriftCheck,
  GlobalDeployStateAnswer,
  HarnessAnswer,
  InventoryAnswer,
  RegistryAnswer,
} from "../server-answer-test-helpers";
import { noCategories, renderWithQuery, stubResponse } from "../test-utils";
import { SkillsPanel } from "./skills-panel";

afterEach(() => {
  vi.unstubAllGlobals();
});

const deployed = ["tdd", "grill"].map(
  (name): DeployedPrimitive => ({ type: "skill", name, version: "v1.0.0" }),
);

const HEAD: ReleaseHead = {
  release: "v1.0.0",
  latestRelease: "v1.1.0",
  changed: 1,
  changedSkills: ["tdd"],
  absentSkills: [],
  selection: ["tdd", "grill"],
  selected: 2,
  comparedAt: "2026-12-29T10:00:00.000Z",
};

function renderSkills(check: DriftCheck | "running" | "request failed") {
  let checked = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/registry"))
        return stubResponse({ body: { repos: [] } } satisfies RegistryAnswer);
      if (url.startsWith("/api/deploy-state")) {
        return stubResponse({
          body: {
            primitives: deployed,
            folders: [
              {
                path: "~/.claude/skills",
                tool: "claude",
                detected: true,
                primitives: deployed,
              },
            ],
            skipped: [],
            otherOrigins: [],
            releaseHead: HEAD,
          },
        } satisfies GlobalDeployStateAnswer);
      }
      if (url.startsWith("/api/drift")) {
        checked = true;
        if (check === "running") return new Promise<Response>(() => {});
        return stubResponse(
          (check === "request failed"
            ? { brokenBody: { error: "check-failed" }, status: 500 }
            : { body: check }) satisfies DriftAnswer,
        );
      }
      if (url.startsWith("/api/harness")) {
        return stubResponse({
          body: { error: "not-configured" },
          status: 409,
        } satisfies HarnessAnswer);
      }
      return (
        noCategories(input) ??
        stubResponse({
          body: {
            primitives: deployed.map(({ name }) => ({
              type: "skill" as const,
              name,
              path: `.apm/skills/${name}`,
              description: `About ${name}`,
              pendingRelease: null,
            })),
            unreadTypes: [],
          },
        } satisfies InventoryAnswer)
      );
    }),
  );
  renderWithQuery(
    <MemoryRouter useTransitions={false} initialEntries={["/inventory"]}>
      <SkillsPanel />
    </MemoryRouter>,
  );
  return { checked: () => checked };
}

const rowOf = async (name: string) => {
  await screen.findByRole("gridcell", { name });
  const row = screen
    .getAllByRole("row")
    .find((each) => within(each).queryByRole("gridcell", { name }));
  if (row === undefined) throw new Error(`no row for ${name}`);
  return within(row);
};

describe("Skills — a target that follows a release", () => {
  it.each([
    "request failed",
    { ok: false },
    { ok: false, reason: "timed-out" },
    { ok: false, reason: "unverified" },
  ] as const)(
    "reads Unknown for a skill the release left alone after a check that did not run (%o)",
    async (check) => {
      renderSkills(check);

      expect(await (await rowOf("grill")).findByText("Unknown")).toBeVisible();
      expect((await rowOf("tdd")).getByText("Behind")).toBeVisible();
    },
  );

  it("shows no Status for that skill while the check runs", async () => {
    const server = renderSkills("running");

    expect(await (await rowOf("tdd")).findByText("Behind")).toBeVisible();
    await waitFor(() => expect(server.checked()).toBe(true));
    const grill = await rowOf("grill");
    for (const word of ["Up to date", "Unknown", "Behind"]) {
      expect(grill.queryByText(word)).not.toBeInTheDocument();
    }
  });

  it("reads Up to date for that skill once the check ran", async () => {
    renderSkills({ behind: [] });

    expect(await (await rowOf("grill")).findByText("Up to date")).toBeVisible();
  });
});
