import { render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { skillMark } from "../deploy-state/skill-mark";
import type { DriftStatus } from "../drift/drift-view-model";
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
  step: null,
});

describe("ReachCard", () => {
  it("expands the Targets number into each target, its release and its reading", () => {
    render(
      <ReachCard
        count={2}
        deployments={[deployment("Global"), deployment("maestro", "behind")]}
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
            step: null,
          },
        ]}
        unreadable={false}
      />,
    );

    const [maestro] = screen.getAllByRole("listitem");
    expect(maestro).toHaveTextContent("Local edits");
    expect(maestro).not.toHaveTextContent("Behind");
  });

  it("names the next step under the rows whose reading has one, once per run", () => {
    const restore = "First select Deploy skill to restore the released files.";
    render(
      <ReachCard
        count={3}
        deployments={[
          {
            label: "Global",
            release: "v1.3.2",
            mark: skillMark("local-edits", "up-to-date"),
            step: restore,
          },
          {
            label: "maestro",
            release: "v1.3.2",
            mark: skillMark("edits-in-harness", "up-to-date"),
            step: restore,
          },
          deployment("beta", "behind"),
        ]}
        unreadable={false}
      />,
    );

    const steps = screen.getAllByText(restore);
    expect(steps).toHaveLength(1);
    const [, maestro, beta] = screen.getAllByRole("listitem");
    expect(
      (maestro as HTMLElement).compareDocumentPosition(
        steps[0] as HTMLElement,
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    expect(
      (steps[0] as HTMLElement).compareDocumentPosition(beta as HTMLElement) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    expect(steps[0]).toHaveClass("text-gray-12");
  });

  it("lists three targets and counts the rest", () => {
    render(
      <ReachCard
        count={5}
        deployments={["a", "b", "c", "d", "e"].map((label) =>
          deployment(label),
        )}
        unreadable={false}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("And 2 more.")).toBeInTheDocument();
  });

  it("says a skill is deployed nowhere without an empty list", () => {
    render(<ReachCard count={0} deployments={[]} unreadable={false} />);

    expect(screen.getByText("Not deployed to any target.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("says when a target could not be read, so Unknown has its reason", () => {
    render(
      <ReachCard count={1} deployments={[deployment("Global")]} unreadable />,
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
        unreadable
      />,
    );

    expect(
      within(container).queryAllByRole("button").length +
        within(container).queryAllByRole("link").length,
    ).toBe(0);
  });
});
