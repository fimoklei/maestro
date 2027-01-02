import type { BulkDeployReport, DeployedPrimitive } from "@maestro/core";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { globalAnswer } from "../deploy-state/deploy-state-test-helpers";
import type {
  BulkDeployAnswer,
  DriftAnswer,
  RepoDeployStateAnswer,
} from "../server-answer-test-helpers";
import {
  chooseDeployTarget,
  expectDescription,
  expectTooltipCause,
  findReportSummary,
  jsonResponse,
  renderWithQuery,
  stubResponse,
} from "../test-utils";
import { plainText } from "../ui/phrase";
import { BulkDeployAction, BulkDeployRun } from "./bulk-deploy-action";
import {
  bulkDeployDescriptionWithDuplicates,
  NO_SKILL_TO_DEPLOY,
} from "./skills-copy";

const ALPHA = "/projects/alpha";
const BETA = "/projects/beta";
const REPOS = [{ path: ALPHA }, { path: BETA }];
const ELSEWHERE = /^Already deployed elsewhere/;

type Read = string[] | "fails" | Promise<string[]>;

const skill = (name: string): DeployedPrimitive => ({
  type: "skill",
  name,
  version: "v0.9.0",
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubWorld(world: { global?: Read; repos?: Record<string, Read> }) {
  const sent: { names: string[]; target: BulkDeployReport["target"] }[] = [];
  const reads = { global: world.global ?? [], repos: { ...world.repos } };
  const held = async (read: Read) => {
    if (read === "fails") throw new Error("read failed");
    return (await read).map(skill);
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/deploy-state/global") {
        return jsonResponse(globalAnswer({ claude: await held(reads.global) }));
      }
      if (url.startsWith("/api/deploy-state?repo=")) {
        const path = decodeURIComponent(url.split("repo=")[1] ?? "");
        return stubResponse({
          body: {
            primitives: await held(reads.repos[path] ?? []),
            skipped: [],
          },
        } satisfies RepoDeployStateAnswer);
      }
      if (url.startsWith("/api/drift")) {
        return stubResponse({ body: { behind: [] } } satisfies DriftAnswer);
      }
      if (url === "/api/deploy/bulk") {
        const request = JSON.parse(init?.body as string);
        sent.push(request);
        return stubResponse({
          body: {
            target: request.target,
            deployed: request.names.map((name: string) => ({
              name,
              version: "v1.0.0",
            })),
            attention: [],
            failed: [],
          },
        } satisfies BulkDeployAnswer);
      }
      throw new Error(`Unexpected request: ${url}`);
    }),
  );
  return { sent, reads };
}

async function open(stagedNames: string[], target: string | RegExp) {
  const { queryClient } = renderWithQuery(
    <BulkDeployAction
      stagedNames={stagedNames}
      repos={REPOS}
      registryReady
      onSelectionSpent={() => {}}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Deploy skills" }));
  const dialog = screen.getByRole("dialog");
  await chooseDeployTarget(dialog, target);
  return { dialog, queryClient };
}

const deployButton = (dialog: HTMLElement) =>
  within(dialog).getByRole("button", { name: /^Deploy skills?$/ });

const runnable = (dialog: HTMLElement) =>
  waitFor(() => {
    expect(deployButton(dialog)).not.toHaveAttribute("aria-disabled");
    return deployButton(dialog);
  });

const elsewhere = (dialog: HTMLElement) =>
  within(dialog).findByRole("group", { name: ELSEWHERE });

describe("Deploy skills with a copy on the other scope", () => {
  it("lists a skill that Global holds apart, unticked, with the place of its copy", async () => {
    stubWorld({ global: ["tdd"] });
    const { dialog } = await open(["tdd", "review", "lint"], /alpha$/);

    const group = await elsewhere(dialog);
    expect(within(group).getAllByRole("listitem")).toHaveLength(1);
    const box = within(group).getByRole("checkbox", { name: "tdd" });
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription("Deployed to Global");
    expect(within(dialog).getAllByRole("checkbox")).toEqual([box]);
    expect(
      within(dialog).getByRole("group", { name: "To deploy · 2" }),
    ).toHaveTextContent("reviewlint");
    expectDescription(
      dialog,
      plainText(
        bulkDeployDescriptionWithDuplicates({
          count: 2,
          target: "/projects/alpha",
        }),
      ),
    );
  });

  it("leaves the duplicate out of an immediate press and names it in the Report", async () => {
    const { sent } = stubWorld({ global: ["tdd"] });
    const { dialog } = await open(["tdd", "review"], /alpha$/);
    await elsewhere(dialog);
    const button = await runnable(dialog);
    expect(button).toHaveTextContent(/^Deploy skill$/);

    await userEvent.click(button);

    expect(await findReportSummary(dialog)).toHaveTextContent(
      "Deployed 1 of 1 skill to /projects/alpha.",
    );
    expect(sent).toEqual([
      { names: ["review"], target: { kind: "repo", repoPath: ALPHA } },
    ]);
    expect(
      within(dialog).getByRole("region", {
        name: "Already deployed elsewhere · 1",
      }),
    ).toHaveTextContent("tddDeploy skipped this skill.");
  });

  it("deploys a ticked duplicate, and lets the sentence and button follow the tick", async () => {
    const { sent } = stubWorld({ global: ["tdd"] });
    const { dialog } = await open(["tdd", "review"], /alpha$/);
    await elsewhere(dialog);

    await userEvent.click(within(dialog).getByRole("checkbox"));

    expect(within(dialog).getByText(/^Deploys 2 skills to/)).toBeVisible();
    const button = await runnable(dialog);
    expect(button).toHaveTextContent(/^Deploy skills$/);
    await userEvent.click(button);
    await findReportSummary(dialog);
    expect(sent[0]?.names).toEqual(["tdd", "review"]);
    expect(
      within(dialog).queryByRole("region", { name: ELSEWHERE }),
    ).not.toBeInTheDocument();
  });

  it("names every repository that holds the skill when Global is the target", async () => {
    const { sent } = stubWorld({
      repos: { [ALPHA]: ["tdd"], [BETA]: ["tdd"] },
    });
    const { dialog } = await open(["tdd", "review"], "Global");

    const group = await elsewhere(dialog);
    expect(within(group).getByRole("checkbox")).toHaveAccessibleDescription(
      "Deployed to /projects/alpha and /projects/beta",
    );
    expect(
      within(dialog).getByRole("group", { name: "Writes to" }),
    ).toBeVisible();
    await userEvent.click(await runnable(dialog));
    await findReportSummary(dialog);
    expect(sent[0]?.names).toEqual(["review"]);
  });

  it("cannot run while every chosen skill is an unticked duplicate", async () => {
    stubWorld({ global: ["tdd"] });
    renderWithQuery(
      <BulkDeployRun
        stagedNames={["tdd"]}
        repos={REPOS}
        registryReady
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole("dialog");
    await chooseDeployTarget(dialog, /alpha$/);
    await elsewhere(dialog);

    await waitFor(() =>
      expectTooltipCause(deployButton(dialog), NO_SKILL_TO_DEPLOY),
    );
    expectDescription(
      dialog,
      plainText(
        bulkDeployDescriptionWithDuplicates({
          count: 0,
          target: "/projects/alpha",
        }),
      ),
    );
    await userEvent.click(within(dialog).getByRole("checkbox"));
    expect(deployButton(dialog)).not.toHaveAttribute("aria-disabled");
  });

  it("never compares a repository with another repository", async () => {
    stubWorld({ repos: { [BETA]: ["tdd"] } });
    const { dialog } = await open(["tdd"], /alpha$/);

    await runnable(dialog);
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
    expect(dialog).not.toHaveTextContent(/elsewhere|Couldn't check/);
  });

  it("does not warn for a skill the chosen target already holds", async () => {
    stubWorld({ global: ["tdd"], repos: { [ALPHA]: ["tdd"] } });
    const { dialog } = await open(["tdd", "review"], /alpha$/);

    await runnable(dialog);
    expect(
      within(dialog).getByRole("group", { name: "Already up to date · 1" }),
    ).toHaveTextContent("tdd");
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
  });

  it("drops the ticks when another target is chosen", async () => {
    stubWorld({ global: ["tdd"] });
    const { dialog } = await open(["tdd", "review"], /alpha$/);
    await elsewhere(dialog);
    await userEvent.click(within(dialog).getByRole("checkbox"));

    await chooseDeployTarget(dialog, /beta$/);
    await elsewhere(dialog);
    expect(within(dialog).getByRole("checkbox")).not.toBeChecked();
  });
});

describe("Deploy skills with an unsettled read of the other scope", () => {
  it("waits for it, then lists the duplicate", async () => {
    let answer: (names: string[]) => void = () => {};
    stubWorld({
      global: new Promise<string[]>((resolve) => {
        answer = resolve;
      }),
    });
    const { dialog } = await open(["tdd", "review"], /alpha$/);

    expectTooltipCause(deployButton(dialog), "Loading targets…");
    answer(["tdd"]);
    expect(await elsewhere(dialog)).toHaveTextContent("tdd");
    await runnable(dialog);
  });

  it("holds the press while an earlier answer is read again", async () => {
    const world = stubWorld({ global: [] });
    const { dialog, queryClient } = await open(["tdd", "review"], /alpha$/);
    await runnable(dialog);

    let answer: (names: string[]) => void = () => {};
    world.reads.global = new Promise<string[]>((resolve) => {
      answer = resolve;
    });
    act(() => {
      void queryClient.invalidateQueries();
    });
    await waitFor(() =>
      expectTooltipCause(deployButton(dialog), "Loading targets…"),
    );
    answer(["tdd"]);
    expect(await elsewhere(dialog)).toHaveTextContent("tdd");
  });

  it("unticks a duplicate once another repository turns out to hold it", async () => {
    const world = stubWorld({ repos: { [ALPHA]: ["tdd"] } });
    const { dialog, queryClient } = await open(["tdd", "review"], "Global");
    await elsewhere(dialog);
    await userEvent.click(within(dialog).getByRole("checkbox"));

    world.reads.repos[BETA] = ["tdd"];
    act(() => {
      void queryClient.invalidateQueries();
    });
    await waitFor(() =>
      expect(within(dialog).getByRole("checkbox")).toHaveAccessibleDescription(
        "Deployed to /projects/alpha and /projects/beta",
      ),
    );
    expect(within(dialog).getByRole("checkbox")).not.toBeChecked();
  });

  it("names Global when it could not be checked, and still deploys", async () => {
    const { sent } = stubWorld({ global: "fails" });
    const { dialog } = await open(["tdd", "review"], /alpha$/);

    expect(
      await within(dialog).findByText("Couldn't check Global"),
    ).toBeVisible();
    await userEvent.click(await runnable(dialog));
    await findReportSummary(dialog);
    expect(sent[0]?.names).toEqual(["tdd", "review"]);
  });

  it("keeps a known duplicate unticked when reading its place again fails", async () => {
    const world = stubWorld({ global: ["tdd"] });
    const { dialog, queryClient } = await open(["tdd", "review"], /alpha$/);
    await elsewhere(dialog);

    world.reads.global = "fails";
    act(() => {
      void queryClient.invalidateQueries();
    });
    expect(
      await within(dialog).findByText("Couldn't check Global"),
    ).toBeVisible();
    await userEvent.click(await runnable(dialog));
    await findReportSummary(dialog);
    expect(world.sent[0]?.names).toEqual(["review"]);
  });

  it("does not hold back a skill of the target when reading the target again fails", async () => {
    const world = stubWorld({ global: ["tdd"], repos: { [ALPHA]: ["tdd"] } });
    const { dialog, queryClient } = await open(["tdd", "review"], /alpha$/);
    await runnable(dialog);

    world.reads.repos[ALPHA] = "fails";
    await act(() => queryClient.invalidateQueries());
    await waitFor(() =>
      expect(deployButton(dialog)).not.toHaveAttribute("aria-disabled"),
    );
    expect(within(dialog).queryByRole("group", { name: ELSEWHERE })).toBeNull();
  });

  it("names the one repository that could not be checked beside a known duplicate", async () => {
    stubWorld({ repos: { [ALPHA]: "fails", [BETA]: ["tdd"] } });
    const { dialog } = await open(["tdd", "review"], "Global");

    expect(
      await within(dialog).findByText("Couldn't check /projects/alpha"),
    ).toBeVisible();
    expect(within(dialog).getByRole("checkbox")).toHaveAccessibleDescription(
      "Deployed to /projects/beta",
    );
  });

  it("stays quiet about it when the target holds every chosen skill", async () => {
    stubWorld({ global: "fails", repos: { [ALPHA]: ["tdd"] } });
    const { dialog } = await open(["tdd"], /alpha$/);

    await runnable(dialog);
    expect(dialog).not.toHaveTextContent("Couldn't check");
  });
});
