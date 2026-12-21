import { render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { skillMark } from "../deploy-state/skill-mark";
import { type DriftStatus, driftViewModel } from "../drift/drift-view-model";
import { skillDeployments } from "../inventory/skill-deployments";
import { sentence } from "../test-utils";
import { ReachCard } from "./reach-card";

type Deployment = ComponentProps<typeof ReachCard>["deployments"][number];

const deployment = (
  label: string,
  status: DriftStatus = "up-to-date",
): Deployment => ({
  label,
  release: "v1.4.0",
  mark: skillMark(undefined, status),
});

describe("ReachCard", () => {
  it("expands the Targets number into each target, its release and its reading", () => {
    render(
      <ReachCard
        count={2}
        deployments={[deployment("Global"), deployment("maestro", "behind")]}
        state={null}
        unreadable={false}
      />,
    );

    expect(
      screen.getByText(sentence("Deployed to 2 targets.")),
    ).toBeInTheDocument();
    const [global, maestro] = screen.getAllByRole("listitem");
    expect(global).toHaveTextContent("Global");
    expect(global).toHaveTextContent("v1.4.0");
    expect(global).toHaveTextContent("Up to date");
    expect(maestro).toHaveTextContent("Behind");
  });

  it("reads Local edits for an edited copy, as the detail pane does", () => {
    render(
      <ReachCard
        count={1}
        deployments={[
          {
            label: "maestro",
            release: "v1.3.2",
            mark: skillMark("local-edits", "behind"),
          },
        ]}
        state={null}
        unreadable={false}
      />,
    );

    const [maestro] = screen.getAllByRole("listitem");
    expect(maestro).toHaveTextContent("Local edits");
    expect(maestro).not.toHaveTextContent("Behind");
  });

  it("names a Local edits target by its word and gives no removal step", () => {
    const deployments = skillDeployments("tdd", [
      {
        label: "maestro",
        target: { kind: "repo", repoPath: "/dev/maestro" },
        deployed: {
          status: "ready",
          names: ["tdd"],
          skippedCount: 0,
          attentionCount: 0,
          followsRelease: false,
        },
        primitives: [
          {
            type: "skill",
            name: "tdd",
            version: "v1.3.2",
            copy: "local-edits",
          },
        ],
        drift: driftViewModel({ data: { behind: [] }, isError: false }),
        pending: undefined,
      },
    ]);
    render(
      <ReachCard
        count={1}
        deployments={deployments}
        state={{ kind: "local-edits", count: 1, total: 1 }}
        unreadable={false}
      />,
    );

    const [maestro] = screen.getAllByRole("listitem");
    expect(maestro).toHaveTextContent("Local edits");
    expect(
      screen.queryByText(/restore the released files/),
    ).not.toBeInTheDocument();
  });

  it("lists three targets and counts the rest", () => {
    render(
      <ReachCard
        count={5}
        deployments={["a", "b", "c", "d", "e"].map((label) =>
          deployment(label),
        )}
        state={null}
        unreadable={false}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("And 2 more.")).toBeInTheDocument();
  });

  it("says a skill is deployed nowhere without an empty list", () => {
    render(
      <ReachCard count={0} deployments={[]} state={null} unreadable={false} />,
    );

    expect(screen.getByText("Not deployed to any target.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("says when a target could not be read, so Unknown has its reason", () => {
    render(
      <ReachCard
        count={1}
        deployments={[deployment("Global")]}
        state={null}
        unreadable
      />,
    );

    expect(
      screen.getByText("Some targets couldn't be read."),
    ).toBeInTheDocument();
  });

  it("sets its lines at full strength, as every card body", () => {
    render(
      <ReachCard
        count={5}
        deployments={["a", "b", "c", "d", "e"].map((label) =>
          deployment(label),
        )}
        state={null}
        unreadable
      />,
    );

    for (const line of [
      screen.getByText(sentence("Deployed to 5 targets.")).closest("p"),
      screen.getByText("And 2 more."),
      screen.getByText("Some targets couldn't be read."),
    ]) {
      expect(line).toHaveClass("text-gray-12");
    }
  });

  it("holds no control", () => {
    const { container } = render(
      <ReachCard
        count={1}
        deployments={[deployment("Global", "unknown")]}
        state={null}
        unreadable
      />,
    );

    expect(
      within(container).queryAllByRole("button").length +
        within(container).queryAllByRole("link").length,
    ).toBe(0);
  });
});
