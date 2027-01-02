import type { HarnessState, ReleasePlan } from "@maestro/core";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { describe, expect, it } from "vitest";
import { useInventory } from "../inventory/use-inventory";
import { expectTooltipCause, renderAtUrl, sentence } from "../test-utils";
import { plainText } from "../ui/phrase";
import { ToastHost } from "../ui/toast";
import { inFlightNotice, unmergedChangeProblem } from "./dialog-copy";
import {
  installHarnessHooks,
  PLAN,
  RELEASED,
  renderHarness,
  row,
  stubHarnessServer,
  withStages,
} from "./harness-flow-fixture";
import { HarnessView } from "./harness-view";
import { publishReleaseNotice } from "./notice-copy";
import { refusal } from "./server-codes-fixture";

const chosenStep = () => screen.getByRole("radio", { checked: true });
const chosenStepLoaded = async () => {
  await screen.findByRole("group", { name: "Version step" });
  return chosenStep();
};

// Holds the Inventory query open beside the Harness view, so a test can state
// whether publishing a release made it read again.
function InventoryProbe() {
  useInventory();
  return null;
}

// The same query, held but not asked for: a screen that gates its read behind a
// source has an entry in the cache that nothing is refetching.
function IdleInventoryProbe() {
  useInventory({ enabled: false });
  return null;
}

installHarnessHooks();

describe("Harness release", () => {
  // PLAN's one added skill, waiting in Pending release.
  const FETCHED: HarnessState = withStages(
    {
      ...RELEASED,
      releaseState: "pending-release",
      freshness: {
        outcome: "fetched",
        lastFetchedAt: "2026-08-03T11:56:00.000Z",
      },
    },
    {
      release: [
        row("pending-release", "research", "not-yet-released", {
          change: "addition",
        }),
      ],
    },
  );

  it("keeps Release out of reach until a fetch has answered", async () => {
    stubHarnessServer({
      read: {
        body: {
          ...RELEASED,
          latestRelease: { known: false },
          freshness: { outcome: "offline", lastFetchedAt: null },
        },
      },
    });
    renderHarness();

    // Never read: no notice and no read age, so band 2's reading says why.
    const release = await screen.findByRole("button", {
      name: "Create a release",
    });
    expectTooltipCause(release, "Offline");
    expect(release).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(release);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("blocks Create a release on Pending release 0, saying nothing is to release", async () => {
    stubHarnessServer({
      read: {
        body: withStages(FETCHED, {
          review: [row("pending-review", "tdd", "waiting-for-review")],
        }),
      },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: "Create a release",
    });
    await waitFor(() => expectTooltipCause(release, "Nothing to release"));
    expect(release).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Pending review 1")).toBeInTheDocument();
    await userEvent.click(release);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("blocks Create a release on Nothing to release when every count is 0", async () => {
    stubHarnessServer({ read: { body: withStages(FETCHED, {}) } });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: "Create a release",
    });
    await waitFor(() => expectTooltipCause(release, "Nothing to release"));
    expect(release).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByText(/Pending release 0/)).toBeNull();
  });

  it("opens a consequences-first plan when the author asks to release", async () => {
    stubHarnessServer({ read: { body: FETCHED }, plan: { body: PLAN } });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);

    const dialog = await screen.findByRole("dialog");
    expect(chosenStep()).toHaveAccessibleDescription("v1.3.0");
    expect(
      within(dialog).getByText(
        sentence(/Suggested: v1\.3\.0\. A skill was added\./),
      ),
    ).toBeInTheDocument();
    // The advisory finding shows without disabling anything (#519).
    expect(within(dialog).getByText(/broken/)).toBeInTheDocument();
  });

  it("opens with no chosen step and no failure left after closing", async () => {
    stubHarnessServer({ read: { body: FETCHED }, plan: { body: PLAN } });
    const user = userEvent.setup();
    renderHarness();
    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await user.click(release);
    const first = await screen.findByRole("dialog");
    await within(first).findByRole("group", { name: "Version step" });
    await user.click(within(first).getByRole("radio", { name: /^major$/i }));
    await user.click(
      within(first).getByRole("button", { name: /^publish release$/i }),
    );
    expect(await within(first).findByRole("alert")).toHaveTextContent(
      "Release not published",
    );
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(release);
    const again = await screen.findByRole("dialog");
    await within(again).findByRole("group", { name: "Version step" });
    expect(chosenStep()).toHaveAccessibleDescription("v1.3.0");
    expect(within(again).queryByRole("alert")).toBeNull();
  });

  const IN_FLIGHT_NOTICE = sentence(
    /^These skills and prompts have changes that aren't part of this release: /,
  );
  const openReleaseDialog = async (state: HarnessState) => {
    stubHarnessServer({ read: { body: state }, plan: { body: PLAN } });
    renderHarness();
    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByRole("group", { name: "Version step" });
    return dialog;
  };

  it("names every Pending release item still in flight, and leaves Publish release enabled", async () => {
    const dialog = await openReleaseDialog(
      withStages(FETCHED, {
        release: [
          row("pending-release", "research", "not-yet-released", {
            change: "addition",
            alsoIn: ["pending-review"],
          }),
          row("pending-release", "standup", "not-yet-released", {
            type: "prompt",
            path: ".apm/prompts/standup.prompt.md",
            alsoIn: ["pending-proposal"],
          }),
          row("pending-release", "tdd", "not-yet-released"),
        ],
      }),
    );

    expect(
      within(dialog).getByRole("row", { name: "research Addition Grace" })
        .nextElementSibling,
    ).toHaveTextContent(plainText(unmergedChangeProblem("skill").message));
    expect(
      within(dialog).getByText(
        sentence(plainText(inFlightNotice(["standup"])?.message ?? "")),
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Publish release" }),
    ).toBeEnabled();
  });

  it("shows no in-flight notice when no item is in flight, or only items whose Also in is unknown", async () => {
    const dialog = await openReleaseDialog(
      withStages(FETCHED, {
        release: [
          row("pending-release", "research", "not-yet-released", {
            change: "addition",
            alsoIn: null,
          }),
          row("pending-release", "tdd", "not-yet-released"),
        ],
      }),
    );

    expect(within(dialog).queryByText(IN_FLIGHT_NOTICE)).toBeNull();
    expect(
      within(dialog).queryByText(unmergedChangeProblem("skill").label),
    ).toBeNull();
    expect(
      within(dialog).getByRole("button", { name: "Publish release" }),
    ).toBeEnabled();
  });

  it("states a plan GitHub gave no answer for in the dialog", async () => {
    stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: { error: "no-answer" }, status: 409 },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);

    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("GitHub didn't respond"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Select Re-read Harness, then select Create a release again.",
      ),
    ).toBeInTheDocument();
  });

  it("opens its plan while a re-read runs, and reads the plan again once it lands", async () => {
    // A plan read across a re-read can price a revision that no longer
    // stands; Publish release re-checks every ref against the remote, and the
    // plan re-reads so the dialog states the current one (#519, #1592).
    let finishRefresh = () => {};
    const heldUntil = new Promise<void>((resolve) => {
      finishRefresh = resolve;
    });
    const calls = stubHarnessServer({
      read: { body: FETCHED },
      refresh: { body: FETCHED, heldUntil },
      plan: { body: PLAN },
    });
    renderHarness();
    const planReads = () =>
      calls.filter((call) => call === "GET /api/harness/release-plan").length;

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Re-read Harness" }),
      ).toHaveAttribute("aria-busy", "true"),
    );
    const release = screen.getByRole("button", { name: "Create a release" });
    expect(release).not.toHaveAttribute("aria-disabled");
    await userEvent.click(release);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(planReads()).toBe(1));

    finishRefresh();

    await waitFor(() => expect(planReads()).toBe(2));
    expect(dialog).toBeInTheDocument();
  });

  it("never stands the last plan in for the one being fetched again", async () => {
    let answerSecond = () => {};
    const secondPlan = new Promise<void>((resolve) => {
      answerSecond = resolve;
    });
    stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN, holds: [undefined, secondPlan] },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    expect(await chosenStepLoaded()).toHaveAccessibleDescription("v1.3.0");

    await userEvent.click(
      screen.getByRole("button", { name: /^(cancel|close)$/i }),
    );
    await userEvent.click(release);

    // A plan is a snapshot of one moment. The delta may have moved since, so
    // the old numbers must not stand in while the new ones are in flight.
    expect(
      await screen.findByText(/loading the release plan/i),
    ).toBeInTheDocument();
    expect(screen.queryByText("v1.3.0")).not.toBeInTheDocument();

    answerSecond();
  });

  it("publishes the chosen step and settles into the quiet state read from the remote", async () => {
    // The local tag mirror the plain read paints from can fail to be written,
    // so the picture after a publish is fetched rather than read (#520).
    stubHarnessServer({
      read: { body: FETCHED },
      refresh: {
        body: FETCHED,
        afterPublish: {
          ...RELEASED,
          latestRelease: { known: true, version: "v1.3.0" },
        },
      },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));

    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("v1.3.0")).toBeInTheDocument();
  });

  it("re-reads the Inventory once the release is published", async () => {
    const calls = stubHarnessServer({
      read: { body: FETCHED },
      refresh: {
        body: FETCHED,
        afterPublish: {
          ...RELEASED,
          latestRelease: { known: true, version: "v1.3.0" },
        },
      },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
    });
    renderAtUrl(
      <StrictMode>
        <HarnessView written={null} />
        <InventoryProbe />
        <ToastHost />
      </StrictMode>,
      "/harness",
    );
    await waitFor(() =>
      expect(
        calls.filter((call) => call.includes("/api/inventory/primitives")),
      ).toHaveLength(1),
    );

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    await waitFor(() =>
      expect(
        calls.filter((call) => call.includes("/api/inventory/primitives")),
      ).toHaveLength(2),
    );
  });

  it("states the published tag in a toast once the Inventory is read", async () => {
    stubHarnessServer({
      read: { body: FETCHED },
      refresh: {
        body: FETCHED,
        afterPublish: {
          ...RELEASED,
          latestRelease: { known: true, version: "v1.3.0" },
        },
      },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
    });
    renderAtUrl(
      <StrictMode>
        <HarnessView written={null} />
        <InventoryProbe />
        <ToastHost />
      </StrictMode>,
      "/harness",
    );

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    // The dialog closes on success: the outcome is a toast, and the dialog
    // holds no result state (#849).
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("Published v1.3.0.")).toBeInTheDocument();
    expect(screen.queryByText("Release published")).not.toBeInTheDocument();
  });

  it("keeps the publication honest when the Inventory read afterwards failed", async () => {
    // The tag is atomic, so a refused re-read leaves half an outcome: the
    // release stands and the Inventory does not show it yet (#849).
    const calls = stubHarnessServer({
      read: { body: FETCHED },
      refresh: {
        body: FETCHED,
        afterPublish: {
          ...RELEASED,
          latestRelease: { known: true, version: "v1.3.0" },
        },
      },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
      inventory: { afterPublish: { brokenBody: {}, status: 500 } },
    });
    renderAtUrl(
      <StrictMode>
        <HarnessView written={null} />
        <InventoryProbe />
        <ToastHost />
      </StrictMode>,
      "/harness",
    );
    await waitFor(() =>
      expect(
        calls.filter((call) => call.includes("/api/inventory/primitives")),
      ).toHaveLength(1),
    );

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("Release published")).toBeInTheDocument();
    expect(
      screen.getByText(
        sentence(
          "Maestro tagged v1.3.0, but Inventory wasn't read. Select Re-read Skills to see the published skills.",
        ),
      ),
    ).toBeInTheDocument();

    // The action is the way back: it reads the Inventory again.
    await userEvent.click(
      screen.getByRole("button", { name: /^re-read skills$/i }),
    );
    await waitFor(() =>
      expect(
        calls.filter((call) => call.includes("/api/inventory/primitives")),
      ).toHaveLength(3),
    );
  });

  // Nothing is holding the Inventory open, so there is no query to invalidate.
  // The publication still has to read it, or "Re-read Skills" states a
  // read that never happened (#849).
  it("reads the Inventory when no screen is holding it open", async () => {
    const calls = stubHarnessServer({
      read: { body: FETCHED },
      refresh: {
        body: FETCHED,
        afterPublish: {
          ...RELEASED,
          latestRelease: { known: true, version: "v1.3.0" },
        },
      },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    await waitFor(() =>
      expect(
        calls.filter((call) => call.includes("/api/inventory/primitives")),
      ).toHaveLength(1),
    );
    expect(await screen.findByText("Published v1.3.0.")).toBeInTheDocument();
  });

  it("keeps the publication honest when an unheld Inventory read failed", async () => {
    stubHarnessServer({
      read: { body: FETCHED },
      refresh: {
        body: FETCHED,
        afterPublish: {
          ...RELEASED,
          latestRelease: { known: true, version: "v1.3.0" },
        },
      },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
      inventory: { afterPublish: { brokenBody: {}, status: 500 } },
    });
    renderAtUrl(
      <StrictMode>
        <HarnessView written={null} />
        <IdleInventoryProbe />
      </StrictMode>,
      "/harness",
    );

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    expect(
      await screen.findByText(
        sentence(
          "Maestro tagged v1.3.0, but Inventory wasn't read. Select Re-read Skills to see the published skills.",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("falls back to a plain read when the post-publish fetch cannot reach the remote", async () => {
    // The release is already on the remote; a fetch that fails afterwards is
    // never allowed to report the publish itself as failed (#520).
    stubHarnessServer({
      read: {
        body: FETCHED,
        afterPublish: {
          ...RELEASED,
          latestRelease: { known: true, version: "v1.3.0" },
        },
      },
      refresh: { rejects: true },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));

    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("v1.3.0")).toBeInTheDocument();
  });

  // The plan the server recomputes after refusing the one above: a release
  // further along, priced from the tag that appeared while the author decided.
  const RECOMPUTED = {
    ...PLAN,
    previousTag: "v1.3.0",
    previousTagCommit: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    proposedStep: "patch",
    reason: "Nothing has changed since the last release.",
    versions: { major: "v2.0.0", minor: "v1.4.0", patch: "v1.3.1" },
    revision: "89abcdef0123456789abcdef0123456789abcdef",
  } satisfies ReleasePlan;

  it("sends the previous tag and revision the plan was priced from", async () => {
    const confirmations: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN },
      publish: { body: { tag: "v1.3.0", revision: PLAN.revision } },
      confirmations,
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    await waitFor(() => expect(confirmations).toHaveLength(1));
    expect(confirmations[0]).toEqual({
      step: "minor",
      previousTag: "v1.2.3",
      previousTagCommit: PLAN.previousTagCommit,
      revision: PLAN.revision,
    });
  });

  it("shows the recomputed plan in place when the remote moved under the old one", async () => {
    stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN },
      publish: {
        body: {
          error: "plan-changed",
          plan: RECOMPUTED,
        },
        status: 409,
      },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("Release plan changed"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        sentence(
          plainText(
            publishReleaseNotice(refusal("plan-changed"))?.message ?? "",
          ),
        ),
      ),
    ).toBeInTheDocument();
    // The numbers the refusal replaced them with, and none of the old ones.
    expect(chosenStep()).toHaveAccessibleDescription("v1.3.1");
    expect(
      within(dialog).getByText("v1.3.0", { selector: "dd" }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(PLAN.revision)).not.toBeInTheDocument();
  });

  it("drops the author's old step choice with the plan it belonged to", async () => {
    // "major" against v1.2.3 is v2.0.0; against the recomputed v1.3.0 it is a
    // different release entirely. Carrying the choice over would confirm a
    // version the author never picked (#521).
    stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN },
      publish: {
        body: {
          error: "plan-changed",
          plan: RECOMPUTED,
        },
        status: 409,
      },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(screen.getByRole("radio", { name: /^major$/i }));
    expect(chosenStep()).toHaveAccessibleDescription("v2.0.0");

    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    // Back on the recomputed plan's own proposal, not the old choice's v2.0.0.
    await waitFor(() =>
      expect(chosenStep()).toHaveAccessibleDescription("v1.3.1"),
    );
    expect(screen.getByRole("dialog")).not.toHaveAccessibleDescription(
      /v2\.0\.0/,
    );
  });

  it("confirms the recomputed plan without reopening the dialog", async () => {
    const confirmations: Record<string, unknown>[] = [];
    stubHarnessServer({
      read: { body: FETCHED },
      refresh: {
        body: FETCHED,
        afterPublish: {
          ...RELEASED,
          latestRelease: { known: true, version: "v1.3.1" },
        },
      },
      plan: { body: PLAN },
      publish: {
        body: {
          error: "plan-changed",
          plan: RECOMPUTED,
        },
        status: 409,
        retry: { body: { tag: "v1.3.1", revision: RECOMPUTED.revision } },
      },
      confirmations,
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );
    await screen.findByText(sentence(/^Suggested: v1\.3\.1\./));

    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(confirmations[1]).toEqual({
      step: "patch",
      previousTag: "v1.3.0",
      previousTagCommit: RECOMPUTED.previousTagCommit,
      revision: RECOMPUTED.revision,
    });
  });

  it("plans again when a refusal carries no recomputed plan", async () => {
    // The recompute had no answer of its own. The old numbers must not stand:
    // the dialog asks for a new plan rather than showing a refused one.
    const calls = stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN },
      publish: {
        body: {
          error: "plan-changed",
        },
        status: 409,
      },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    await waitFor(() =>
      expect(
        calls.filter((call) => call.includes("/api/harness/release-plan")),
      ).toHaveLength(2),
    );
  });

  // Shapes the dialog would crash on or render blank. Each must read as
  // "no recomputed plan" and send the author back for a fresh one (#521).
  it.each([
    ["a missing version map", { versions: undefined }],
    ["a movement that isn't one", { delta: [null] }],
    [
      "a movement with no type",
      { delta: [{ kind: "added", name: "research", author: null }] },
    ],
    [
      "a movement with no change",
      {
        delta: [
          { type: "skill", kind: "added", name: "research", author: null },
        ],
      },
    ],
    [
      "a rename with no previous name",
      {
        delta: [
          {
            type: "skill",
            kind: "renamed",
            change: "rename",
            name: "research",
            author: null,
          },
        ],
      },
    ],
    ["a step the dialog has no version for", { proposedStep: "sideways" }],
    ["no word on whether it can be published", { blocked: undefined }],
    ["a block the dialog has no words for", { blocked: "sideways" }],
  ])("plans again rather than paint %s", async (_name, broken) => {
    const calls = stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN },
      publish: {
        brokenBody: {
          error: "plan-changed",
          plan: { ...RECOMPUTED, ...broken },
        },
        status: 409,
      },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    await waitFor(() =>
      expect(
        calls.filter((call) => call.includes("/api/harness/release-plan")),
      ).toHaveLength(2),
    );
  });

  it("keeps the dialog open and states a failed publish as a readable error", async () => {
    stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN },
      publish: {
        body: {
          error: "already-released",
        },
        status: 409,
      },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));

    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        /Maestro rebuilt the plan against the newest release/i,
      ),
    ).toBeInTheDocument();
  });

  it("says nothing was published when no change merged since the release", async () => {
    stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN },
      publish: { body: { error: "empty-delta" }, status: 409 },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    const alert = await within(await screen.findByRole("dialog")).findByRole(
      "alert",
    );
    expect(alert).toHaveTextContent("Nothing to release");
    expect(alert).toHaveTextContent(
      "Nothing was published. No change has merged since the latest release.",
    );
  });

  it("states a refusal over a root SKILL.md once, through the plan that says so", async () => {
    stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN },
      publish: {
        body: {
          error: "root-skill-file",
          plan: { ...PLAN, blocked: "root-skill-file" },
        },
        status: 409,
      },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    // The refusal and the recomputed plan state one block, so it shows once.
    const dialog = await screen.findByRole("dialog");
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: /^publish release$/i }),
      ).toHaveAttribute("aria-disabled", "true"),
    );
    const headings = within(dialog).getAllByText(
      "SKILL.md at the Harness root",
    );
    expect(headings).toHaveLength(1);
    expect(headings[0]?.closest('[role="status"]')).toHaveAttribute(
      "data-motion",
      "notice-in",
    );
    expect(
      within(dialog).getByText(
        sentence(/^Remove SKILL\.md from the root of main on GitHub\. /),
      ),
    ).toBeInTheDocument();
  });

  it("says nothing was published when a root SKILL.md refusal carries no plan", async () => {
    stubHarnessServer({
      read: { body: FETCHED },
      plan: { body: PLAN },
      publish: { body: { error: "root-skill-file" }, status: 409 },
    });
    renderHarness();

    const release = await screen.findByRole("button", {
      name: /^create a release$/i,
    });
    await waitFor(() => expect(release).toBeEnabled());
    await userEvent.click(release);
    await screen.findByText(sentence(/^Suggested: v1\.3\.0\./));
    await userEvent.click(
      screen.getByRole("button", { name: /^publish release$/i }),
    );

    const alert = await within(await screen.findByRole("dialog")).findByRole(
      "alert",
    );
    expect(alert).toHaveTextContent("SKILL.md at the Harness root");
    expect(alert).toHaveTextContent(
      "Nothing was published. Remove SKILL.md from the root of the default branch on GitHub.",
    );
  });
});
