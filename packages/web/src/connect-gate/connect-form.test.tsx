import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { machine, phrase } from "../ui/phrase";
import type { FolderChooser } from "../ui/use-folder-chooser";
import { ConnectForm } from "./connect-form";

function chooser(overrides: Partial<FolderChooser> = {}): FolderChooser {
  return {
    available: true,
    busy: false,
    notice: null,
    browse: vi.fn(),
    ...overrides,
  };
}

const URL = "https://github.com/acme/harness";

function renderForm(props: Partial<ComponentProps<typeof ConnectForm>> = {}) {
  return render(
    <ConnectForm
      path=""
      onPathChange={vi.fn()}
      pathChooser={chooser()}
      onSubmit={vi.fn()}
      {...props}
    />,
  );
}

describe("ConnectForm", () => {
  it("opens with focus in its field", () => {
    renderForm();

    expect(screen.getByLabelText("Harness folder or GitHub URL")).toHaveFocus();
  });

  it("opens the system folder chooser on the typed path from Browse", async () => {
    const pathChooser = chooser();
    renderForm({ path: "/home/me", pathChooser });

    await userEvent.click(screen.getByRole("button", { name: "Browse" }));

    expect(pathChooser.browse).toHaveBeenCalledWith(
      "/home/me",
      expect.any(Function),
    );
  });

  it("offers no Browse where no chooser exists", () => {
    renderForm({ pathChooser: chooser({ available: false }) });

    expect(
      screen.queryByRole("button", { name: "Browse" }),
    ).not.toBeInTheDocument();
  });

  // A clone can run for minutes: the wait is stated in sentences (#554).
  it("states progress as a sentence while the connect is running", () => {
    renderForm({ path: URL, isPending: true });

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Cloning can take a minute.");
    expect(status).not.toHaveTextContent(/%/);
    expect(
      screen.queryByRole("button", { name: /cancel/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connecting…" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });

  it("states the clone wait under the button, which stays in place", () => {
    renderForm({ path: URL, isPending: true });

    const busy = screen.getByRole("button", { name: "Connecting…" });
    expect(
      busy.compareDocumentPosition(screen.getByRole("status")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it.each([
    "git@github.com:acme/harness.git",
    "ssh://github.com:22/acme/harness",
    "  https://GitHub.com/acme/harness  ",
  ])("states the clone wait for %s", (path) => {
    renderForm({ path, isPending: true });

    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("asks nothing about where a GitHub url is cloned", () => {
    renderForm({ path: URL });

    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(screen.getByLabelText("Harness folder or GitHub URL")).toHaveValue(
      URL,
    );
    expect(screen.getAllByRole("button", { name: "Browse" })).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: /folder/i }),
    ).not.toBeInTheDocument();
  });

  // Only a URL is cloned; the busy button carries a local connect alone.
  it("shows no clone wait while a local path is connecting", () => {
    renderForm({ path: "/home/me/harness", isPending: true });

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connecting…" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });

  it("shows no progress sentence when nothing is running", () => {
    renderForm();

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("reports edits to the path via onPathChange instead of owning the value", () => {
    const onPathChange = vi.fn();
    renderForm({ onPathChange });

    fireEvent.change(screen.getByLabelText("Harness folder or GitHub URL"), {
      target: { value: "/x" },
    });

    expect(onPathChange).toHaveBeenCalledWith("/x");
  });

  it("states a refusal as one notice under the field, with its action", async () => {
    const onAction = vi.fn();
    renderForm({
      path: "/home/me/skills-only-folder",
      notice: {
        level: "error",
        label: "No GitHub origin",
        message: "Point the clone's origin at GitHub, or choose another clone.",
        action: { label: "Choose another clone", onClick: onAction },
      },
    });

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("No GitHub origin");
    // Colour is never the only signal: the glyph travels with the heading.
    expect(alert.textContent).toMatch(/✕/);
    const submit = screen.getByRole("button", { name: "Connect Harness" });
    expect(
      alert.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Choose another clone" }),
    );
    expect(onAction).toHaveBeenCalledOnce();
  });

  it("marks a refused path invalid and ties the notice to the field", () => {
    renderForm({
      path: "/home/me/not-a-harness",
      notice: {
        level: "error",
        label: "Not a Harness",
        message: "The folder has no apm.yml.",
      },
    });

    const input = screen.getByLabelText("Harness folder or GitHub URL");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/not a harness/i);
  });

  it("returns focus to the refused field when a submit fails (#214)", () => {
    const { rerender } = renderForm({ path: "/home/me/not-an-inventory" });
    const input = screen.getByLabelText("Harness folder or GitHub URL");
    screen.getByRole("button", { name: "Connect Harness" }).focus();
    expect(input).not.toHaveFocus();

    rerender(
      <ConnectForm
        path="/home/me/not-an-inventory"
        onPathChange={vi.fn()}
        pathChooser={chooser()}
        onSubmit={vi.fn()}
        notice={{
          level: "error",
          label: "Not a Harness",
          message: "The folder has no apm.yml.",
        }}
      />,
    );

    expect(input).toHaveFocus();
  });

  it("leaves focus where the reader moved it while a refusal naming a folder stands", () => {
    const refusal = () =>
      ({
        level: "error",
        label: "Folder already in use",
        message: phrase`Move ${machine("/home/me/harness")}.`,
      }) as const;
    const props = {
      onPathChange: vi.fn(),
      pathChooser: chooser(),
      onSubmit: vi.fn(),
    };
    const { rerender } = render(
      <ConnectForm {...props} path={URL} notice={refusal()} />,
    );
    const submit = screen.getByRole("button", { name: "Connect Harness" });
    submit.focus();

    rerender(<ConnectForm {...props} path={URL} notice={refusal()} />);

    expect(submit).toHaveFocus();
  });

  // One offer on the same gate: no second screen, no mode button (#556).
  it("offers the scaffold in place, naming the folder it would write to", async () => {
    const onAccept = vi.fn();
    renderForm({
      path: "https://github.com/fimoklei/team-harness",
      notice: {
        level: "info",
        label: "Harness scaffold available",
        message: "That GitHub repository has no apm.yml.",
        detail: "/home/me/team-harness",
        action: { label: "Scaffold the Harness", onClick: onAccept },
      },
    });

    const offer = screen.getByRole("status");
    expect(offer).toHaveTextContent("Harness scaffold available");
    expect(offer).toHaveTextContent("/home/me/team-harness");
    // An offer is not a malformed field: the path stays valid and submittable.
    expect(
      screen.getByLabelText("Harness folder or GitHub URL"),
    ).not.toHaveAttribute("aria-invalid");
    expect(
      screen.getByRole("button", { name: "Connect Harness" }),
    ).toBeEnabled();

    await userEvent.click(
      screen.getByRole("button", { name: "Scaffold the Harness" }),
    );
    expect(onAccept).toHaveBeenCalledOnce();
  });

  it("locks the offer while the scaffold is running", async () => {
    const onClick = vi.fn();
    renderForm({
      notice: {
        level: "info",
        label: "Harness scaffold available",
        message: "That GitHub repository has no apm.yml.",
        action: { label: "Scaffold the Harness", onClick, busy: "scaffold" },
      },
      submitDisabled: true,
    });

    const busy = screen.getByRole("button", { name: "Scaffolding…" });
    expect(busy).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(busy);
    expect(onClick).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Scaffold the Harness" }),
    ).not.toBeInTheDocument();
  });

  // A connect beside a scaffold would race it for the one path (#556).
  it("takes submit down while a scaffold is running", () => {
    renderForm({ submitDisabled: true });

    expect(
      screen.getByRole("button", { name: "Connect Harness" }),
    ).toBeDisabled();
  });

  it("submits from the button and from Enter in the field", async () => {
    const onSubmit = vi.fn();
    renderForm({ path: "/home/me/harness", onSubmit });

    await userEvent.click(
      screen.getByRole("button", { name: "Connect Harness" }),
    );
    screen.getByLabelText("Harness folder or GitHub URL").focus();
    await userEvent.keyboard("{Enter}");

    expect(onSubmit).toHaveBeenCalledTimes(2);
  });
});
