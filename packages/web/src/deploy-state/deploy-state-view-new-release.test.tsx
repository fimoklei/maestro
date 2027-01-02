import type { ReadDriftEntry, ReleaseHead } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePublishRelease } from "../harness/use-harness";
import type {
  DriftCheck,
  HarnessAnswer,
  InventoryAnswer,
  PublishAnswer,
} from "../server-answer-test-helpers";
import {
  hoverOpen,
  jsonResponse,
  renderWithQuery,
  stubResponse,
} from "../test-utils";
import { UNREACHED_HINT } from "./deploy-state-copy";
import {
  cellsOf,
  globalAnswer,
  openPane,
  RECENT,
  registered,
  renderDeployState,
  rowOf,
  stubServer,
} from "./deploy-state-test-helpers";
import { DeployStateView } from "./deploy-state-view";
import { LATEST_RELEASE_UNKNOWN } from "./release-head-copy";

afterEach(() => {
  vi.unstubAllGlobals();
});

const REPO = "/projects/alpha";
const SKILLS = ["tdd", "grill", "gone"];

const primitives = SKILLS.map((name) => ({
  type: "skill" as const,
  name,
  version: "v1.0.0",
}));

const headAt = (latestRelease: "v1.0.0" | "v1.1.0"): ReleaseHead => ({
  release: "v1.0.0",
  latestRelease,
  changed: latestRelease === "v1.0.0" ? 0 : 2,
  changedSkills: latestRelease === "v1.0.0" ? [] : ["tdd", "gone"],
  absentSkills: latestRelease === "v1.0.0" ? [] : ["gone"],
  selection: SKILLS,
  selected: SKILLS.length,
  comparedAt: RECENT(),
});

const targetsAt = (latest: "v1.0.0" | "v1.1.0") => ({
  repos: registered(REPO),
  global: {
    body: globalAnswer({ claude: primitives }, { releaseHead: headAt(latest) }),
  },
  repo: {
    [REPO]: { body: { primitives, skipped: [], releaseHead: headAt(latest) } },
  },
});

const FOUND: ReadDriftEntry[] = [
  { name: "tdd", current: "v1.0.0", latest: "v1.1.0", reading: "behind" },
  {
    name: "gone",
    current: "v1.0.0",
    latest: "v1.1.0",
    reading: "no-longer-released",
  },
];

function skillRow(pane: HTMLElement, name: string) {
  const row = within(pane)
    .getAllByRole("listitem")
    .find((each) => within(each).queryByText(name, { exact: true }));
  if (row === undefined) throw new Error(`no skill row for ${name}`);
  return row;
}

const markOf = (pane: HTMLElement, name: string) =>
  within(skillRow(pane, name)).getByRole("img");

async function expectNewReleaseRead(pane: HTMLElement) {
  await waitFor(() =>
    expect(markOf(pane, "tdd")).toHaveAccessibleName("Behind"),
  );
  expect(skillRow(pane, "tdd")).toHaveTextContent("v1.0.0 → v1.1.0");
  await waitFor(() =>
    expect(markOf(pane, "grill")).toHaveAccessibleName("Up to date"),
  );
  expect(markOf(pane, "gone")).toHaveAccessibleName("No longer released");
}

function HarnessThenDeployState() {
  const [onDeployState, setOnDeployState] = useState(true);
  const publish = usePublishRelease();
  return (
    <>
      <button type="button" onClick={() => setOnDeployState(!onDeployState)}>
        Switch screen
      </button>
      <button
        type="button"
        onClick={() =>
          publish.mutate({
            step: "minor",
            previousTag: "v1.0.0",
            previousTagCommit: "a",
            revision: "b",
          })
        }
      >
        Publish
      </button>
      {publish.isSuccess ? <p>Published</p> : null}
      {onDeployState ? <DeployStateView listFit={() => true} /> : null}
    </>
  );
}

describe("Deploy-state — a release published in this browser", () => {
  it.each(["Global", REPO])(
    "reads the skills of %s by the new release on the next visit",
    async (target) => {
      let published = false;
      stubServer(() => ({
        ...targetsAt(published ? "v1.1.0" : "v1.0.0"),
        other: (url) => {
          if (url === "/api/harness/release") {
            published = true;
            return stubResponse({
              body: { tag: "v1.1.0", revision: "b" },
            } satisfies PublishAnswer);
          }
          return url.startsWith("/api/inventory/primitives")
            ? stubResponse({
                body: { primitives: [], unreadTypes: [] },
              } satisfies InventoryAnswer)
            : stubResponse({
                body: { error: "not-configured" },
                status: 409,
              } satisfies HarnessAnswer);
        },
      }));
      renderWithQuery(
        <MemoryRouter useTransitions={false}>
          <HarnessThenDeployState />
        </MemoryRouter>,
      );
      const before = await openPane(target);
      await waitFor(() =>
        expect(markOf(before, "tdd")).toHaveAccessibleName("Up to date"),
      );

      const switchScreen = screen.getByRole("button", {
        name: "Switch screen",
      });
      await userEvent.click(switchScreen);
      await userEvent.click(screen.getByRole("button", { name: "Publish" }));
      await screen.findByText("Published");
      await userEvent.click(switchScreen);

      const pane = await screen.findByRole("complementary", {
        name: `${target} detail`,
      });
      await expectNewReleaseRead(pane);
      expect(cellsOf(target)).toContain("Behind");
    },
  );
});

const URLS = {
  Global: "/api/deploy-state/global",
  [REPO]: `/api/deploy-state?repo=${encodeURIComponent(REPO)}`,
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

describe("Deploy-state — a release the update check finds", () => {
  function stubCheck({
    target = "Global",
    firstRead,
    behind = FOUND,
    after = headAt("v1.1.0"),
    rereadFails = false,
    pinned = false,
  }: {
    target?: string;
    firstRead?: Promise<void>;
    behind?: ReadDriftEntry[];
    after?: ReleaseHead;
    rereadFails?: boolean;
    pinned?: boolean;
  } = {}) {
    let found = false;
    let answerCheck = () => {};
    const checked = new Promise<void>((resolve) => {
      answerCheck = () => {
        found = true;
        resolve();
      };
    });
    const isGlobal = target === "Global";
    const url = isGlobal ? URLS.Global : URLS[REPO];
    const targetWith = (releaseHead: ReleaseHead) => {
      const follows = pinned
        ? { pinnedPerSkill: [{ release: "v1.0.0", skills: 3 }] }
        : { releaseHead };
      return isGlobal
        ? globalAnswer({ claude: primitives }, follows)
        : { primitives, skipped: [], ...follows };
    };
    let reads = 0;
    const fetchMock = stubServer(() => ({
      ...targetsAt("v1.0.0"),
      drift: {
        [isGlobal ? "global" : REPO]: { body: { behind }, heldUntil: checked },
      },
    }));
    const answer = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input) !== url) {
        if (answer === undefined) throw new Error("the server has no answers");
        return answer(input, init);
      }
      reads += 1;
      const body = targetWith(found ? after : headAt("v1.0.0"));
      if (reads === 1) await firstRead;
      return reads > 1 && rereadFails
        ? jsonResponse(null, 500)
        : jsonResponse(body);
    });
    return { answerCheck: () => answerCheck(), reads: () => reads };
  }

  it.each(["Global", REPO])(
    "reaches %s and its skills with one more read",
    async (target) => {
      const server = stubCheck({ target });
      renderDeployState();
      const pane = await openPane(target);
      expect(within(pane).queryByText("Up to date")).not.toBeInTheDocument();

      server.answerCheck();

      await expectNewReleaseRead(pane);
      expect(cellsOf(target)).toContain("Behind");
      await settled();
      expect(server.reads()).toBe(2);
    },
  );

  it("reaches the target where its first read was still running", async () => {
    let finishFirstRead = () => {};
    const server = stubCheck({
      firstRead: new Promise((resolve) => {
        finishFirstRead = resolve;
      }),
    });
    renderDeployState();
    await screen.findAllByText(REPO);

    server.answerCheck();
    await settled();
    finishFirstRead();

    await expectNewReleaseRead(await openPane("Global"));
    await settled();
    expect(server.reads()).toBe(2);
  });

  it("reaches the target where the release changed none of its skills", async () => {
    const server = stubCheck({
      behind: [],
      after: {
        ...headAt("v1.1.0"),
        changed: 0,
        changedSkills: [],
        absentSkills: [],
      },
    });
    renderDeployState();
    await openPane("Global");

    server.answerCheck();

    await waitFor(() => expect(cellsOf("Global")).toContain("Behind"));
    await settled();
    expect(server.reads()).toBe(2);
  });

  it.each(["Global", REPO])(
    "reads the skills of %s by the check where the next read fails",
    async (target) => {
      const server = stubCheck({ target, rereadFails: true });
      renderDeployState();
      const pane = await openPane(target);

      server.answerCheck();

      await waitFor(() =>
        expect(markOf(pane, "tdd")).toHaveAccessibleName("Behind"),
      );
      expect(markOf(pane, "gone")).toHaveAccessibleName("No longer released");
    },
  );

  it("reads a target pinned per skill once, by the check alone", async () => {
    const server = stubCheck({ pinned: true });
    renderDeployState();
    const pane = await openPane("Global");

    server.answerCheck();

    await expectNewReleaseRead(pane);
    await settled();
    expect(server.reads()).toBe(1);
  });

  it.each([
    ["ran", { behind: [] }, LATEST_RELEASE_UNKNOWN],
    ["could not run", { ok: false }, UNREACHED_HINT],
  ] satisfies [string, DriftCheck, string][])(
    "reads the target and its skills as Unknown without a latest release where the check %s",
    async (_, check, reason) => {
      const unread: ReleaseHead = {
        release: "v1.0.0",
        latestRelease: null,
        changed: null,
        selection: SKILLS,
        selected: SKILLS.length,
        comparedAt: null,
      };
      stubServer(() => ({
        repos: registered(REPO),
        repo: {
          [REPO]: { body: { primitives, skipped: [], releaseHead: unread } },
        },
        drift: { [REPO]: { body: check } },
      }));
      renderDeployState();
      const pane = await openPane(REPO);

      await waitFor(() => expect(cellsOf(REPO)).toContain("Unknown"));
      expect(markOf(pane, "tdd")).toHaveAccessibleName("Unknown");
      await hoverOpen(within(rowOf(REPO)).getByText("Unknown"));
      expect((await screen.findAllByText(reason)).length).toBeGreaterThan(0);
    },
  );

  it("reads the target once where the check could not run", async () => {
    const fetchMock = stubServer(() => ({
      ...targetsAt("v1.0.0"),
      drift: { global: { body: { ok: false } } },
    }));
    renderDeployState();
    const pane = await openPane("Global");

    await waitFor(() =>
      expect(markOf(pane, "tdd")).toHaveAccessibleName("Unknown"),
    );
    await settled();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url) === URLS.Global),
    ).toHaveLength(1);
  });
});
