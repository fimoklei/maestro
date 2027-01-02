import type { ReportSkill, UpdatePreview, WriteReport } from "@maestro/core";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DeployTarget } from "../inventory/use-deploy-skill";
import type {
  RetryAnswer,
  RetryRefusal,
  UpdateAnswer,
  UpdatePreviewAnswer,
  UpdateRefusal,
} from "../server-answer-test-helpers";
import { renderWithQuery, stubResponse } from "../test-utils";
import { ScreenWritesContext } from "../ui/use-write-action";
import { RECEIPT_FILE } from "./notice-surface-test-helpers";
import { UpdateTargetAction } from "./update-target-action";

afterEach(() => {
  vi.unstubAllGlobals();
});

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
} satisfies UpdateRefusal & RetryRefusal;
const HAND_MADE = {
  error: "hand-made-skill-folder",
  handMade: [PATH],
} satisfies UpdateRefusal & RetryRefusal;

const RECEIPT_REFUSED = {
  error: "deployment-receipt-refused",
  deploymentReceipt: RECEIPT_FILE,
} satisfies UpdateRefusal & RetryRefusal;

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
  refusal: UpdateRefusal,
  retryRefusal: RetryRefusal = LINKED,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/deploy/update/preflight") {
        return stubResponse({
          body: { preview: PREVIEW },
        } satisfies UpdatePreviewAnswer);
      }
      if (url === "/api/deploy/update")
        return stubResponse({
          body: refusal,
          status: 409,
        } satisfies UpdateAnswer);
      if (url === "/api/deploy/retry")
        return stubResponse({
          body: retryRefusal,
          status: 409,
        } satisfies RetryAnswer);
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

const allWritten = (path: string | null) =>
  reportOf(
    ["tdd", "jobs"].map((name) => ({ name, state: "written" })),
    path,
  );

describe.each(TARGETS)(
  "a failed update whose copies all match the release, on $on",
  ({ target, path }) => {
    it.each([
      ["update-failed", "Update outcome unknown"],
      ["update-timed-out", "Update timed out"],
      ["update-incomplete", "Update incomplete"],
    ] as const)("states %s at once", async (error, label) => {
      const dialog = await updateRefused(target, {
        error,
        report: allWritten(path),
      });

      const failure = within(dialog).getByRole("alert");
      expect(failure).toHaveTextContent(label);
      expect(failure).toHaveTextContent(/Select Retry update/);
      expect(dialog).not.toHaveTextContent(/Updated to/);
      expect(dialog).not.toHaveTextContent(/The update is incomplete/);
    });

    it("keeps one failure on screen after a retry fails too", async () => {
      const dialog = await updateRefused(
        target,
        { error: "update-failed", report: allWritten(path) },
        { error: "retry-timed-out" },
      );

      await userEvent.click(
        within(dialog).getByRole("button", { name: "Retry update" }),
      );
      await within(dialog).findByText("Update timed out");

      expect(within(dialog).getAllByRole("alert")).toHaveLength(1);
    });
  },
);

describe.each(TARGETS)(
  "an update that timed out before its copies moved, on $on",
  ({ target, path }) => {
    it.each<[string, ReportSkill[]]>([
      ["every skill behind", [notUpdated("tdd"), notUpdated("jobs")]],
      [
        "a dropped skill gone",
        [
          notUpdated("tdd"),
          notUpdated("jobs"),
          { name: "review", state: "removed" },
        ],
      ],
    ])("says so once, with %s", async (_, skills) => {
      const dialog = await updateRefused(target, {
        error: "update-timed-out",
        report: reportOf(skills, path),
      });

      expect(mentionsOf(dialog, "Update timed out")).toBe(1);
      expect(mentionsOf(dialog, "Select Retry update")).toBe(1);
    });
  },
);

describe.each(TARGETS)(
  "an update a deployment receipt stopped on $on",
  ({ target, path }) => {
    it.each([
      ["not updated", reportOf([notUpdated("tdd"), notUpdated("jobs")], path)],
      ["written", allWritten(path)],
    ])(
      "names the file to move once, with every skill %s",
      async (_, report) => {
        const dialog = await updateRefused(target, {
          ...RECEIPT_REFUSED,
          report,
        });

        expect(mentionsOf(dialog, RECEIPT_FILE)).toBe(1);
        expect(dialog).toHaveTextContent(
          /out of ~\/\.apm\/deployment-receipts, then select Retry update\./,
        );
        expect(dialog).not.toHaveTextContent(/run the update again/);
        expect(dialog).not.toHaveTextContent(/run the same release again/);
      },
    );

    it("names the file a retry met, once", async () => {
      const dialog = await updateRefused(
        target,
        { ...RECEIPT_REFUSED, report: allWritten(path) },
        RECEIPT_REFUSED,
      );

      await userEvent.click(
        within(dialog).getByRole("button", { name: "Retry update" }),
      );
      await within(dialog).findByText(/then select Retry update again\./);

      expect(mentionsOf(dialog, RECEIPT_FILE)).toBe(1);
    });
  },
);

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
  },
);
