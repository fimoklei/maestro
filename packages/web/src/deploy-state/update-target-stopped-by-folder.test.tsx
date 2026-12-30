import type {
  LinkedDestination,
  ReportSkill,
  UpdatePreview,
  UpdateRunError,
  WriteReport,
} from "@maestro/core";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DeployTarget } from "../inventory/use-deploy-skill";
import { jsonResponse, renderWithQuery } from "../test-utils";
import { ScreenWritesContext } from "../ui/use-write-action";
import { UpdateTargetAction } from "./update-target-action";

afterEach(() => {
  vi.unstubAllGlobals();
});

type Refusal = {
  error: UpdateRunError;
  linked?: LinkedDestination;
  handMade?: readonly string[];
  report?: WriteReport;
};

const PREVIEW: UpdatePreview = {
  release: "v0.3.4",
  chosenRelease: "v0.3.5",
  counts: { changed: 2, removed: 1, unchanged: 0 },
  addedByThisDeploy: [],
  changed: [
    { name: "tdd", url: null },
    { name: "jobs", url: null },
  ],
  removed: ["review"],
  unchanged: [],
  newInRelease: [],
  localEdits: { discard: [], unverified: [] },
  selection: { current: ["tdd", "jobs", "review"], desired: ["tdd", "jobs"] },
  copyReceipt: null,
  token: "a".repeat(64),
};

const PATH = "/Users/me/.claude/skills/tdd";
const LINKED = {
  error: "destination-symlinked",
  linked: { kind: "skill-folder", path: PATH },
} satisfies Refusal;
const HAND_MADE = {
  error: "hand-made-skill-folder",
  handMade: [PATH],
} satisfies Refusal;

const notUpdated = (name: string): ReportSkill => ({
  name,
  state: "not-updated",
  stillAt: null,
});
const reportOf = (skills: ReportSkill[], path: string | null): WriteReport => ({
  release: "v0.3.5",
  places: [{ tool: "claude", path, detected: true, skills }],
});

const TARGETS: { on: string; target: DeployTarget; path: string | null }[] = [
  {
    on: "a repository",
    target: { kind: "repo", repoPath: "/Users/me/project" },
    path: null,
  },
  { on: "Global", target: { kind: "global" }, path: "~/.claude/skills" },
];

async function updateRefused(
  target: DeployTarget,
  refusal: Refusal,
  retryRefusal: Refusal = LINKED,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/deploy/update/preflight") {
        return jsonResponse({ preview: PREVIEW } satisfies {
          preview: UpdatePreview;
        });
      }
      if (url === "/api/deploy/update") return jsonResponse(refusal, 409);
      if (url === "/api/deploy/retry") return jsonResponse(retryRefusal, 409);
      throw new Error(`unexpected request ${url}`);
    }),
  );
  renderWithQuery(
    <ScreenWritesContext.Provider
      value={{ report: () => {}, settle: () => {}, open: () => {} }}
    >
      <UpdateTargetAction
        targetName="project"
        target={target}
        onClose={() => {}}
      />
    </ScreenWritesContext.Provider>,
  );
  const dialog = await screen.findByRole("dialog");
  await userEvent.click(
    await within(dialog).findByRole("button", { name: "Update target" }),
  );
  await within(dialog).findByRole("button", { name: "Retry update" });
  return dialog;
}

const mentionsOf = (dialog: HTMLElement, text: string) =>
  (dialog.textContent ?? "").split(text).length - 1;

describe.each(TARGETS)(
  "an update a folder stopped on $on",
  ({ target, path }) => {
    const allStopped = reportOf([notUpdated("tdd"), notUpdated("jobs")], path);

    it.each([
      ["linked", LINKED],
      ["hand-made", HAND_MADE],
    ])("names the %s folder once, beside the report", async (_, refusal) => {
      const dialog = await updateRefused(target, {
        ...refusal,
        report: allStopped,
      });

      expect(mentionsOf(dialog, PATH)).toBe(1);
      expect(dialog).toHaveTextContent(/then select Retry update\./);
      expect(dialog).not.toHaveTextContent(/Nothing was changed/);
      expect(dialog).not.toHaveTextContent(/Update target again/);
      expect(dialog).not.toHaveTextContent(/run the update again/);
      expect(
        within(dialog).getByRole("region", { name: /^Failed/ }),
      ).toHaveTextContent(/tdd.*jobs/);
    });

    it("names the folder where no skill reads as failed", async () => {
      const dialog = await updateRefused(target, {
        ...LINKED,
        report: reportOf(
          ["tdd", "jobs"].map((name) => ({ name, state: "written" })),
          path,
        ),
      });

      expect(within(dialog).getByRole("alert")).toHaveTextContent(PATH);
      expect(dialog).not.toHaveTextContent(/run the same release again/);
    });

    it("names the folder a retry met, once", async () => {
      const dialog = await updateRefused(
        target,
        { ...LINKED, report: allStopped },
        HAND_MADE,
      );

      await userEvent.click(
        within(dialog).getByRole("button", { name: "Retry update" }),
      );
      const failure = await within(dialog).findByText("Hand-made skill folder");

      expect(failure.closest('[role="alert"]')).toHaveTextContent(PATH);
      expect(mentionsOf(dialog, PATH)).toBe(1);
      expect(dialog).toHaveTextContent(/then select Retry update again\./);
      expect(dialog).not.toHaveTextContent(/Nothing was changed/);
      expect(dialog).not.toHaveTextContent(/run the update again/);
      expect(within(dialog).getByText("jobs")).toBeVisible();
    });

    it("gives the step without a path when the server names none", async () => {
      const dialog = await updateRefused(target, {
        error: "destination-symlinked",
        report: allStopped,
      });

      expect(dialog).toHaveTextContent(
        /Replace the link with a real folder .*, then select Retry update\./,
      );
    });
  },
);
