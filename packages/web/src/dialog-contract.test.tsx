import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import type {
  CategoriesProposalPreview,
  CopyMode,
  CopyPreview,
  ReleasePlan,
  SkillFolderScan,
  UpdatePreview,
} from "@maestro/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps, ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CATEGORY_NOT_ADDED, renameBody } from "./categories/categories-copy";
import { ImportLocalEditsDialog } from "./deploy-state/import-local-edits-dialog";
import { deployNoticeFor } from "./deploy-state/notice-copy";
import { RemoveSkillDialog } from "./deploy-state/remove-skill-dialog";
import { outcomeProblem } from "./deploy-state/update-target-copy";
import { UpdateTargetDialog } from "./deploy-state/update-target-dialog";
import { targetsKeepSkills } from "./harness/deletion-copy";
import { DeletionDialog, type DeletionMode } from "./harness/deletion-dialog";
import { CLONE_CHECKING, unmergedChangeProblem } from "./harness/dialog-copy";
import { type DiscardCheck, DiscardDialog } from "./harness/discard-dialog";
import { EditPromptDialog } from "./harness/edit-prompt-dialog";
import type { ImportRow } from "./harness/import-checklist-groups";
import { localEditsProblem } from "./harness/import-notice-copy";
import {
  type PromptFileRefusal,
  promptFileProblem,
} from "./harness/import-prompts-copy";
import { ImportPromptsDialog } from "./harness/import-prompts-dialog";
import { skillFolderProblem } from "./harness/import-skills-copy";
import {
  ImportSkillsDialog,
  skillFolderRow,
} from "./harness/import-skills-dialog";
import { ITEM_WORDS } from "./harness/item-words";
import { promoteRefusals } from "./harness/notice-copy";
import {
  noGhNotice,
  PULL_REQUEST_MISSING_REASON,
} from "./harness/propose-batch-copy";
import { ProposeBatchDialog } from "./harness/propose-batch-dialog";
import { ReleaseDialog, type ReleasePlanLoad } from "./harness/release-dialog";
import {
  type ReleaseWithdrawalCheck,
  ReleaseWithdrawalDialog,
} from "./harness/release-withdrawal-dialog";
import { RestoreDialog } from "./harness/restore-dialog";
import type { ImportChecklist } from "./harness/use-import-checklist";
import { type WithdrawCheck, WithdrawDialog } from "./harness/withdraw-dialog";
import { RegisterRepositoryDialog } from "./registry/register-repository-dialog";
import {
  renderRepositories,
  stubRegistry,
} from "./registry/repositories-test-helpers";
import { UnregisterDialog } from "./registry/unregister-dialog";
import { AddCategoryDialog } from "./settings/add-category-dialog";
import { CopyHarnessCategoriesDialog } from "./settings/copy-harness-categories-dialog";
import { CreatePullRequestDialog } from "./settings/create-pull-request-dialog";
import { DeleteCategoryDialog } from "./settings/delete-category-dialog";
import { RenameCategoryDialog } from "./settings/rename-category-dialog";
import { SetLocationDialog } from "./settings/set-location-dialog";
import { BulkDeployDialog } from "./skills/bulk-deploy-dialog";
import { BulkRemoveDialog } from "./skills/bulk-remove-dialog";
import { heldDeployNotice } from "./skills/held-deploy-copy";
import { bulkDeployDescription } from "./skills/skills-copy";
import { sourceFileNames } from "./source-file-names";
import { expectTooltipCause, htmlElement, idleCategoryAdd } from "./test-utils";
import type { NoticeContent, Problem } from "./ui/notice";
import { plainText } from "./ui/phrase";
import { STATUS_TOKENS, WARNING_GLYPH } from "./ui/status-family";
import type { FolderChooser } from "./ui/use-folder-chooser";

// Proves each dialog runs on `Dialog`, and keeps the parts of the dialog rules
// each dialog decides for itself.

type FailedRow = {
  state: string;
  name: string;
  problem: Problem;
  render: () => ReactElement;
};

type Row = {
  /** The dialog's source, from `packages/web/src`. */
  file: string;
  heading: string;
  render: (state: { running: boolean; onClose: () => void }) => ReactElement;
  /** Renders the dialog and changes a field; null where it has no field. */
  changed: null | ((onClose: () => void) => Promise<void>);
  /** Opens on an empty text field; null where it has none. */
  emptyForm: null | {
    submit: string;
    render: (onRun: () => void) => ReactElement;
  };
  /** Shows its read under way; null where it reads nothing. */
  loading: null | { line: string; render: () => ReactElement };
  /** Shows its read failed; null where it reads nothing that can fail. */
  loadFailed: null | (() => ReactElement);
  /** Each notice the body can show, by its heading. */
  notices: {
    label: string;
    place?: "report-top";
    render: () => ReactElement;
  }[];
  failedRows: "none" | "in-bar" | readonly FailedRow[];
};

const NO_CHOOSER: FolderChooser = {
  available: false,
  busy: false,
  notice: null,
  browse: vi.fn(),
};

const FAILED: NoticeContent = {
  level: "error",
  label: "Read failed",
  message: "Select Close.",
};

const PLAN: ReleasePlan = {
  delta: [
    {
      type: "skill",
      kind: "changed",
      change: "edit",
      name: "tdd",
      author: "Ada",
    },
  ],
  previousTag: "v1.2.3",
  previousTagCommit: "fedcba9876543210fedcba9876543210fedcba98",
  proposedStep: "minor",
  reason: "A skill changed.",
  versions: { major: "v2.0.0", minor: "v1.3.0", patch: "v1.2.4" },
  revision: "0123456789abcdef0123456789abcdef01234567",
  defaultBranch: "main",
  findings: [],
  blocked: null,
};

const ROOT_SKILL_FILE_PLAN: ReleasePlanLoad = {
  kind: "ready",
  plan: { ...PLAN, blocked: "root-skill-file" },
};

const OPEN_REQUEST_DELETION: DeletionMode = {
  kind: "propose",
  branch: "maestro/research",
  seenRemoteTree: "0123456789abcdef0123456789abcdef01234567",
  openRequest: { number: 45, author: "Grace" },
};

const PREVIEW: UpdatePreview = {
  release: "v0.3.2",
  chosenRelease: "v0.3.4",
  counts: { changed: 1, removed: 0, unchanged: 0 },
  addedByThisDeploy: [],
  changed: [{ name: "tdd", url: null }],
  removed: [],
  unchanged: [],
  newInRelease: [],
  localEdits: { discard: [{ name: "tdd", tool: null }], unverified: [] },
  selection: { current: ["tdd"], desired: ["tdd"] },
  copyReceipt: "b".repeat(64),
  token: "a".repeat(64),
};

type Options = {
  running?: boolean;
  onClose?: () => void;
  onRun?: () => void;
};

const releaseDialog = (
  load: ReleasePlanLoad,
  {
    running = false,
    onClose = vi.fn(),
    inFlight = [],
  }: Options &
    Partial<Pick<ComponentProps<typeof ReleaseDialog>, "inFlight">> = {},
) => (
  <ReleaseDialog
    origin="github.com/acme/harness"
    inFlight={inFlight}
    load={load}
    onClose={onClose}
    onPublish={vi.fn()}
    publishing={running}
    publishError={null}
  />
);

const releaseWithdrawalDialog = (
  check: ReleaseWithdrawalCheck,
  over: { running?: boolean; onClose?: () => void } = {},
) => (
  <ReleaseWithdrawalDialog
    target={{
      type: "skill",
      name: "research",
      path: ".apm/skills/research",
      change: "edit",
      previousName: null,
      mergedRequest: null,
    }}
    check={check}
    onClose={over.onClose ?? vi.fn()}
    onConfirm={vi.fn()}
    withdrawing={over.running ?? false}
    withdrawError={null}
  />
);

const discardDialog = (
  check: DiscardCheck,
  over: { running?: boolean; onClose?: () => void } = {},
) => (
  <DiscardDialog
    type="skill"
    name="research"
    path=".apm/skills/research"
    check={check}
    onClose={over.onClose ?? vi.fn()}
    onConfirm={vi.fn()}
    discarding={over.running ?? false}
    discardError={null}
  />
);

const withdrawDialog = (
  check: WithdrawCheck,
  over: { running?: boolean; onClose?: () => void } = {},
) => (
  <WithdrawDialog
    type="skill"
    name="research"
    branch="maestro/research"
    number={45}
    check={check}
    onClose={over.onClose ?? vi.fn()}
    onConfirm={vi.fn()}
    withdrawing={over.running ?? false}
    withdrawError={null}
  />
);

const LOCAL_DELETION: DeletionMode = {
  kind: "local",
  screen: "harness",
  path: ".apm/skills/research",
  check: "ready",
  localOnly: false,
  ownChange: false,
};

const deletionDialog = (
  mode: DeletionMode,
  {
    running = false,
    onClose = vi.fn(),
    deleteError = null,
  }: Options & { deleteError?: NoticeContent | null } = {},
) => (
  <DeletionDialog
    type="skill"
    name="research"
    mode={mode}
    onClose={onClose}
    onConfirm={vi.fn()}
    deleting={running}
    deleteError={deleteError}
  />
);

const updateDialog = (
  props: Partial<ComponentProps<typeof UpdateTargetDialog>>,
) => (
  <UpdateTargetDialog
    targetName="harness"
    folders={null}
    preview={null}
    blocked={false}
    isLoading={false}
    error={null}
    isRunning={false}
    onCancel={vi.fn()}
    onConfirm={vi.fn()}
    {...props}
  />
);

// Opened on review-pr, nothing changed yet.
const editPromptDialog = (
  props: Partial<ComponentProps<typeof EditPromptDialog>>,
) => (
  <EditPromptDialog
    draft={{
      name: "review-pr",
      description: "Review a pull request.",
      text: "Review $ARGUMENTS.",
      example: "",
    }}
    fieldErrors={{}}
    changed={false}
    phase="idle"
    outcome={false}
    failure={null}
    part="text"
    showPart={vi.fn()}
    edit={vi.fn()}
    paste={() => false}
    submit={vi.fn()}
    close={vi.fn()}
    unavailable={null}
    category={null}
    pickCategory={vi.fn()}
    suggested={null}
    categoryAdd={idleCategoryAdd}
    {...props}
  />
);

const importLocalEditsDialog = (
  props: Partial<ComponentProps<typeof ImportLocalEditsDialog>>,
) => (
  <ImportLocalEditsDialog
    targetName="…/me/project"
    skills={[{ name: "tdd", refusal: null }]}
    checked={new Set(["tdd"])}
    checksChanged={false}
    onToggle={vi.fn()}
    selections={new Map()}
    onSelect={vi.fn()}
    isRunning={false}
    outcomes={null}
    failure={null}
    onCancel={vi.fn()}
    onConfirm={vi.fn()}
    {...props}
  />
);

const SKILL_FOLDERS: SkillFolderScan = {
  folderBlocker: null,
  folder: "/home/me/.claude/skills",
  folders: [
    {
      entry: "tdd",
      name: "tdd",
      refusal: null,
      replaces: false,
      category: null,
      ownChange: false,
    },
  ],
};

// An import checklist frozen as listed, each given row checked.
const listedChecklist = <Refusal,>(
  rows: readonly ImportRow<Refusal>[] | null,
  { addFailed = false } = {},
): ImportChecklist<Refusal> => {
  const keys = (rows ?? []).map(({ key }) => key);
  return {
    rows,
    checked: new Set(keys),
    toggle: vi.fn(),
    picked: keys.map((key) => ({
      key,
      replace: false,
      replaceOwnChange: false,
    })),
    rowCategory: (row) =>
      addFailed && row.refusal === null
        ? {
            name: row.name,
            value: null,
            suggested: null,
            open: false,
            addRefusal: CATEGORY_NOT_ADDED,
            add: idleCategoryAdd,
            toggleMenu: vi.fn(),
            pick: vi.fn(),
            closeMenu: vi.fn(),
          }
        : null,
    categoryAdd: idleCategoryAdd,
    saveCategories: async () => [],
  };
};

// The checklist lists what the scan in `load` holds, every row checked.
const importSkillsDialog = ({
  load = { kind: "idle" },
  ...props
}: Partial<ComponentProps<typeof ImportSkillsDialog>>) => {
  const rows =
    load.kind === "ready" ? load.scan.folders.map(skillFolderRow) : null;
  return (
    <ImportSkillsDialog
      source={null}
      sourceText=""
      sourceError={undefined}
      onSourceChange={vi.fn()}
      onSourceCommit={vi.fn()}
      chooser={NO_CHOOSER}
      load={load}
      checklist={listedChecklist(rows)}
      isRunning={false}
      report={null}
      failure={null}
      onClose={vi.fn()}
      onImport={vi.fn()}
      onAnother={vi.fn()}
      {...props}
    />
  );
};

// Opened, before any file is chosen.
const importPromptsDialog = (
  props: Partial<ComponentProps<typeof ImportPromptsDialog>>,
) => (
  <ImportPromptsDialog
    source="files"
    switchSource={vi.fn()}
    pasted={{
      draft: {
        name: "",
        frontmatter: "",
        description: "",
        text: "",
        example: "",
      },
      fieldErrors: {},
      part: "text",
      showPart: vi.fn(),
      changed: false,
      leaveName: vi.fn(),
      paste: () => false,
      edit: vi.fn(),
      category: null,
      replace: null,
      failure: null,
    }}
    checklist={listedChecklist(null)}
    running={false}
    report={null}
    failure={null}
    chooseFiles={vi.fn()}
    submit={vi.fn()}
    startAnother={vi.fn()}
    close={vi.fn()}
    {...props}
  />
);

const registerDialog = (
  path: string,
  { running = false, onClose = vi.fn(), onRun = vi.fn() }: Options = {},
) => (
  <RegisterRepositoryDialog
    path={path}
    onPathChange={vi.fn()}
    onPicked={vi.fn()}
    chooser={NO_CHOOSER}
    error={undefined}
    phase={running ? "running" : "idle"}
    onRegister={onRun}
    onClose={onClose}
  />
);

const setLocationDialog = (
  path: string,
  { running = false, onClose = vi.fn(), onRun = vi.fn() }: Options = {},
) => (
  <SetLocationDialog
    path={path}
    onPathChange={vi.fn()}
    chooser={NO_CHOOSER}
    notice={null}
    busy={running}
    onSet={onRun}
    onClose={onClose}
  />
);

const addCategoryDialog = (
  name: string,
  { running = false, onClose = vi.fn(), onRun = vi.fn() }: Options = {},
) => (
  <AddCategoryDialog
    name={name}
    onNameChange={vi.fn()}
    error={undefined}
    failure={null}
    busy={running}
    onAdd={onRun}
    onClose={onClose}
  />
);

const renameCategoryDialog = (
  name: string,
  { running = false, onClose = vi.fn(), onRun = vi.fn() }: Options = {},
) => (
  <RenameCategoryDialog
    category={{ name: "Planning", skills: 3, prompts: 2 }}
    name={name}
    onNameChange={vi.fn()}
    error={undefined}
    failure={null}
    busy={running}
    onRename={onRun}
    onClose={onClose}
  />
);

const deleteCategoryDialog = ({
  running = false,
  onClose = vi.fn(),
}: Options = {}) => (
  <DeleteCategoryDialog
    category={{ name: "Planning", skills: 3, prompts: 2 }}
    moveTo={null}
    onMoveToChange={vi.fn()}
    moveToAdd={idleCategoryAdd}
    failure={null}
    busy={running}
    onDelete={vi.fn()}
    onClose={onClose}
  />
);

const COPY_PREVIEW: CopyPreview = {
  tag: "v1.5.0",
  count: 1,
  skipped: 0,
  choice: true,
  modes: {
    add: {
      added: ["Planning"],
      deleted: [],
      unchanged: ["Drafts"],
      respelled: [],
      moved: { skills: 0, prompts: 0 },
      uncategorised: { skills: 0, prompts: 0 },
    },
    replace: {
      added: ["Planning"],
      deleted: ["Drafts"],
      unchanged: [],
      respelled: [],
      moved: { skills: 0, prompts: 0 },
      uncategorised: { skills: 1, prompts: 0 },
    },
  },
  fresh: [],
};

const copyCategoriesDialog = (
  preview: CopyPreview | null,
  {
    running = false,
    onClose = vi.fn(),
    failure = null,
    mode = "add",
  }: Options & { failure?: NoticeContent | null; mode?: CopyMode } = {},
) => (
  <CopyHarnessCategoriesDialog
    preview={preview}
    mode={mode}
    onModeChange={vi.fn()}
    failure={failure}
    busy={running}
    onCopy={vi.fn()}
    onClose={onClose}
  />
);

const DELETES_A_CATEGORY: CategoriesProposalPreview = {
  kind: "changes",
  added: [],
  deleted: [{ name: "Debugging", skills: 2, prompts: 1 }],
  moved: [],
};

const createPullRequestDialog = (
  preview: CategoriesProposalPreview | null,
  {
    running = false,
    onClose = vi.fn(),
    failure = null,
    update = null,
  }: Options & { failure?: NoticeContent | null; update?: number | null } = {},
) => (
  <CreatePullRequestDialog
    update={update}
    closed={null}
    preview={preview}
    failure={failure}
    running={running}
    onCreate={vi.fn()}
    onClose={onClose}
  />
);

const NOT_REGISTERED: Problem = {
  tone: "failed",
  label: "Repository not registered",
  message: "Register it.",
};

const NO_GITHUB_ACCESS: Problem = {
  tone: "failed",
  ...deployNoticeFor({ error: "auth-required", names: ["tdd"] }, null),
};

const FOLDER_SHORT: Problem = {
  tone: "failed",
  label: "Skill missing",
  message: "Deploy it again.",
};

const DEPLOY_REPORT = (
  <BulkDeployDialog
    count={2}
    targets={[{ value: "global", label: "Global" }]}
    selected="global"
    skills={[]}
    writesTo={null}
    description={null}
    onSelect={vi.fn()}
    unavailable={null}
    fieldsChanged={true}
    busy={false}
    failure={null}
    report={{
      heading: "Deployed 1 of 2 skills to Global",
      notice: null,
      writtenTo: [
        {
          path: "~/.agents/skills",
          muted: false,
          fact: "0 skills",
          problem: FOLDER_SHORT,
        },
      ],
      stoppedHalfway: true,
      groups: [
        {
          tone: "failed",
          label: "Failed",
          landed: false,
          rows: [{ name: "tdd", problem: NO_GITHUB_ACCESS }],
        },
        {
          tone: "good",
          label: "Deployed",
          landed: true,
          rows: [{ name: "lint", version: "v1.0.0" }],
        },
      ],
      action: null,
    }}
    reportFailure={null}
    onDeploy={vi.fn()}
    onClose={vi.fn()}
  />
);

const { level: _level, ...INVALID_SKILL } = promoteRefusals(ITEM_WORDS.skill)[
  "invalid-skill"
];

const NOT_PROPOSED_PROBLEM: Problem = { tone: "failed", ...INVALID_SKILL };

const PROPOSE_REPORT = (
  <ProposeBatchDialog
    items={[
      { type: "skill", name: "tdd", change: "edit", seenRemoteTree: null },
      { type: "skill", name: "lint", change: "edit", seenRemoteTree: null },
    ]}
    origin="acme/harness"
    step={{
      phase: "report",
      end: {
        kind: "ran",
        report: {
          proposed: [
            {
              type: "skill",
              name: "lint",
              branch: "maestro/lint",
              compareUrl:
                "https://github.com/acme/harness/compare/main...maestro/lint?expand=1",
              pullRequest: { state: "missing", gh: "available" },
            },
          ],
          failed: [
            {
              error: "invalid-skill",
              items: [{ type: "skill", name: "tdd" }],
            },
          ],
          gh: "available",
        },
      },
    }}
    onClose={vi.fn()}
  />
);

const PROMPT_ROW: ImportRow<PromptFileRefusal> = {
  key: "0",
  name: "standup",
  refusal: null,
  held: false,
  ownChange: false,
  fileCategory: null,
};

const ON_DIALOG: Row[] = [
  {
    file: "settings/create-pull-request-dialog.tsx",
    heading: "Create pull request",
    render: ({ running, onClose }) =>
      createPullRequestDialog(DELETES_A_CATEGORY, { running, onClose }),
    changed: null,
    emptyForm: null,
    loading: {
      line: "Comparing with the next release…",
      render: () => createPullRequestDialog(null),
    },
    loadFailed: () => createPullRequestDialog(null, { failure: FAILED }),
    notices: [
      {
        label: "Merging deletes 1 Harness category",
        render: () =>
          createPullRequestDialog(
            {
              kind: "update",
              number: 45,
              difference: DELETES_A_CATEGORY,
              deleted: [{ name: "Debugging", skills: 2, prompts: 1 }],
            },
            { update: 45 },
          ),
      },
      {
        label: "Your categories match the next release",
        render: () => createPullRequestDialog({ kind: "unchanged" }),
      },
      {
        label: "Couldn't compare with the next release",
        render: () => createPullRequestDialog({ kind: "uncompared" }),
      },
      {
        label: "Your categories match pull request #45",
        render: () =>
          createPullRequestDialog(
            {
              kind: "update",
              number: 45,
              difference: { kind: "unchanged" },
              deleted: [],
            },
            { update: 45 },
          ),
      },
      {
        label: "Couldn't compare with pull request #45",
        render: () =>
          createPullRequestDialog(
            {
              kind: "update",
              number: 45,
              difference: { kind: "uncompared" },
              deleted: [],
            },
            { update: 45 },
          ),
      },
    ],
    failedRows: "none",
  },
  {
    file: "deploy-state/remove-skill-dialog.tsx",
    heading: "Remove tdd v0.5.0",
    render: ({ running, onClose }) => (
      <RemoveSkillDialog
        skillName="tdd"
        version="v0.5.0"
        target={{
          kind: "repo",
          repoPath: "/Users/me/project",
          name: "…/me/project",
        }}
        isRemoving={running}
        preflight={{
          kind: "offered",
          check: { kind: "repo", warning: "none" },
        }}
        error={null}
        restated={null}
        outcome={null}
        onCancel={onClose}
        onConfirm={vi.fn()}
      />
    ),
    changed: null,
    emptyForm: null,
    loading: null,
    loadFailed: null,
    notices: [
      {
        label: "Removal costs more",
        render: () => (
          <RemoveSkillDialog
            skillName="tdd"
            version="v0.5.0"
            target={{
              kind: "repo",
              repoPath: "/Users/me/project",
              name: "…/me/project",
            }}
            isRemoving={false}
            preflight={{
              kind: "offered",
              check: { kind: "repo", warning: "none" },
            }}
            error={null}
            restated={{ label: "Removal costs more", message: "Read again." }}
            outcome={null}
            onCancel={vi.fn()}
            onConfirm={vi.fn()}
          />
        ),
      },
      {
        label: "Removal stopped",
        place: "report-top",
        render: () => (
          <RemoveSkillDialog
            skillName="tdd"
            version="v0.5.0"
            target={{
              kind: "repo",
              repoPath: "/Users/me/project",
              name: "…/me/project",
            }}
            isRemoving={false}
            preflight={{
              kind: "offered",
              check: { kind: "repo", warning: "none" },
            }}
            error={{ label: "Removal stopped", message: "Remove it again." }}
            restated={null}
            outcome={{
              release: "v1.0.0",
              places: [
                {
                  tool: "claude",
                  path: null,
                  detected: true,
                  skills: [{ name: "tdd", state: "not-removed" }],
                },
              ],
            }}
            onCancel={vi.fn()}
            onConfirm={vi.fn()}
          />
        ),
      },
    ],
    failedRows: "in-bar",
  },
  {
    file: "harness/release-dialog.tsx",
    heading: "Publish release for harness",
    render: ({ running, onClose }) =>
      releaseDialog({ kind: "loading" }, { running, onClose }),
    changed: async (onClose) => {
      render(releaseDialog({ kind: "ready", plan: PLAN }, { onClose }));
      await userEvent.click(screen.getByRole("radio", { name: "Major" }));
    },
    emptyForm: null,
    loading: {
      line: "Loading the release plan…",
      render: () => releaseDialog({ kind: "loading" }),
    },
    loadFailed: () => releaseDialog({ kind: "error", notice: FAILED }),
    notices: [
      {
        label: "Skill checks found issues",
        render: () =>
          releaseDialog({
            kind: "ready",
            plan: {
              ...PLAN,
              findings: [{ skill: "broken", problem: "missing-manifest" }],
            },
          }),
      },
      {
        label: "SKILL.md at the Harness root",
        render: () => releaseDialog(ROOT_SKILL_FILE_PLAN),
      },
    ],
    failedRows: [
      {
        state: "Pending release table",
        name: "tdd",
        problem: unmergedChangeProblem("skill"),
        render: () =>
          releaseDialog(
            { kind: "ready", plan: PLAN },
            { inFlight: [{ type: "skill", name: "tdd" }] },
          ),
      },
    ],
  },
  {
    file: "harness/deletion-dialog.tsx",
    heading: "Delete research",
    render: ({ running, onClose }) =>
      deletionDialog(LOCAL_DELETION, { running, onClose }),
    changed: null,
    emptyForm: null,
    loading: {
      line: "Checking your clone…",
      render: () => deletionDialog({ ...LOCAL_DELETION, check: "checking" }),
    },
    loadFailed: () =>
      deletionDialog(
        { ...LOCAL_DELETION, check: "failed" },
        { deleteError: FAILED },
      ),
    notices: [
      {
        label: "Pull request #45 will delete research instead",
        render: () => deletionDialog(OPEN_REQUEST_DELETION),
      },
      {
        label: "Change not yet proposed in research",
        render: () => deletionDialog({ ...LOCAL_DELETION, ownChange: true }),
      },
    ],
    failedRows: "none",
  },
  {
    file: "harness/restore-dialog.tsx",
    heading: "Restore research",
    render: ({ running, onClose }) => (
      <RestoreDialog
        type="skill"
        name="research"
        path=".apm/skills/research"
        commit="0123456789abcdef0123456789abcdef01234567"
        hasRequest={false}
        onClose={onClose}
        onConfirm={vi.fn()}
        restoring={running}
        restoreError={null}
      />
    ),
    changed: null,
    emptyForm: null,
    loading: null,
    loadFailed: null,
    notices: [],
    failedRows: "none",
  },
  {
    file: "harness/discard-dialog.tsx",
    heading: "Discard change for research",
    render: ({ running, onClose }) =>
      discardDialog({ kind: "read", effect: "replaced" }, { running, onClose }),
    changed: null,
    emptyForm: null,
    loading: {
      line: CLONE_CHECKING,
      render: () => discardDialog({ kind: "checking" }),
    },
    loadFailed: () =>
      discardDialog({
        kind: "refused",
        notice: FAILED,
      }),
    notices: [],
    failedRows: "none",
  },
  {
    file: "harness/propose-batch-dialog.tsx",
    heading: "Propose 2 changes",
    render: ({ running, onClose }) => (
      <ProposeBatchDialog
        items={[
          { type: "skill", name: "tdd", change: "edit", seenRemoteTree: null },
          {
            type: "prompt",
            name: "pr-review",
            change: "deletion",
            seenRemoteTree: "9f2c1b7a3d4e5f60718293a4b5c6d7e8f9012345",
          },
        ]}
        origin="acme/harness"
        // A deletion asks first; once running, the confirmation is past.
        step={
          running
            ? { phase: "running", outcomes: [] }
            : { phase: "confirming", onConfirm: () => {} }
        }
        onClose={onClose}
      />
    ),
    changed: null,
    emptyForm: null,
    loading: null,
    loadFailed: null,
    notices: [
      {
        label: noGhNotice(1).label,
        place: "report-top",
        render: () => (
          <ProposeBatchDialog
            items={[
              {
                type: "skill",
                name: "tdd",
                change: "edit",
                seenRemoteTree: null,
              },
            ]}
            origin="acme/harness"
            step={{
              phase: "report",
              end: {
                kind: "ran",
                report: {
                  proposed: [
                    {
                      type: "skill",
                      name: "tdd",
                      branch: "maestro/tdd",
                      compareUrl:
                        "https://github.com/acme/harness/compare/main...maestro/tdd?expand=1",
                      pullRequest: { state: "missing", gh: "absent" },
                    },
                  ],
                  failed: [],
                  gh: "absent",
                },
              },
            }}
            onClose={vi.fn()}
          />
        ),
      },
    ],
    failedRows: [
      {
        state: "running, not proposed",
        name: "tdd",
        problem: NOT_PROPOSED_PROBLEM,
        render: () => (
          <ProposeBatchDialog
            items={[
              {
                type: "skill",
                name: "tdd",
                change: "edit",
                seenRemoteTree: null,
              },
              {
                type: "skill",
                name: "lint",
                change: "edit",
                seenRemoteTree: null,
              },
            ]}
            origin="acme/harness"
            step={{
              phase: "running",
              outcomes: [
                {
                  type: "skill",
                  name: "tdd",
                  ok: false,
                  error: "invalid-skill",
                },
              ],
            }}
            onClose={vi.fn()}
          />
        ),
      },
      {
        state: "Report, not proposed",
        name: "tdd",
        problem: NOT_PROPOSED_PROBLEM,
        render: () => PROPOSE_REPORT,
      },
      {
        state: "Report, pull request missing",
        name: "lint",
        problem: { tone: "attention", ...PULL_REQUEST_MISSING_REASON },
        render: () => PROPOSE_REPORT,
      },
    ],
  },
  {
    file: "skills/bulk-deploy-dialog.tsx",
    heading: "Deploy 2 skills",
    render: ({ running, onClose }) => (
      <BulkDeployDialog
        count={2}
        targets={[{ value: "global", label: "Global" }]}
        selected="global"
        skills={[]}
        writesTo={null}
        description={null}
        onSelect={vi.fn()}
        unavailable={null}
        fieldsChanged={false}
        busy={running}
        failure={null}
        report={null}
        reportFailure={null}
        onDeploy={vi.fn()}
        onClose={onClose}
      />
    ),
    // The host says whether its target was picked.
    changed: async (onClose) => {
      render(
        <BulkDeployDialog
          count={2}
          targets={[{ value: "global", label: "Global" }]}
          selected="global"
          skills={[]}
          writesTo={null}
          description={null}
          onSelect={vi.fn()}
          unavailable={null}
          fieldsChanged={true}
          busy={false}
          failure={null}
          report={null}
          reportFailure={null}
          onDeploy={vi.fn()}
          onClose={onClose}
        />,
      );
    },
    emptyForm: null,
    loading: null,
    loadFailed: null,
    notices: [
      {
        // A Global run held whole by local edits states why in the Report.
        label: "Local edits",
        render: () => (
          <BulkDeployDialog
            count={2}
            targets={[{ value: "global", label: "Global" }]}
            selected="global"
            skills={[]}
            writesTo={null}
            description={null}
            onSelect={vi.fn()}
            unavailable={null}
            fieldsChanged={true}
            busy={false}
            failure={null}
            report={{
              heading: "Deployed 0 of 2 skills to Global",
              notice: {
                level: "warning",
                ...heldDeployNotice({
                  edited: ["commit-message"],
                  held: ["commit-message"],
                  nothingDeployed: true,
                }),
              },
              writtenTo: null,
              stoppedHalfway: false,
              groups: [],
              action: { label: "Deploy again", onRun: vi.fn() },
            }}
            reportFailure={null}
            onDeploy={vi.fn()}
            onClose={vi.fn()}
          />
        ),
      },
    ],
    failedRows: [
      {
        state: "Report, failed",
        name: "tdd",
        problem: NO_GITHUB_ACCESS,
        render: () => DEPLOY_REPORT,
      },
      {
        state: "Report, Written to",
        name: "~/.agents/skills",
        problem: FOLDER_SHORT,
        render: () => DEPLOY_REPORT,
      },
    ],
  },
  {
    file: "harness/withdraw-dialog.tsx",
    heading: "Withdraw proposal for research",
    render: ({ running, onClose }) =>
      withdrawDialog(
        { kind: "read", files: [], effect: "replaced" },
        { running, onClose },
      ),
    changed: null,
    emptyForm: null,
    loading: {
      line: "Checking for changes not yet proposed…",
      render: () => withdrawDialog({ kind: "checking" }),
    },
    loadFailed: () => withdrawDialog({ kind: "failed" }),
    notices: [
      {
        label: "Changes not yet proposed",
        render: () =>
          withdrawDialog({
            kind: "read",
            files: ["SKILL.md"],
            effect: "replaced",
          }),
      },
    ],
    failedRows: "none",
  },
  {
    file: "harness/release-withdrawal-dialog.tsx",
    heading: "Withdraw research from release",
    render: ({ running, onClose }) =>
      releaseWithdrawalDialog(
        {
          kind: "read",
          withdrawal: {
            type: "skill",
            effect: "reverts",
            pendingProposal: "edit",
          },
        },
        { running, onClose },
      ),
    changed: null,
    emptyForm: null,
    loading: {
      line: "Checking what GitHub holds…",
      render: () => releaseWithdrawalDialog({ kind: "checking" }),
    },
    loadFailed: () =>
      releaseWithdrawalDialog({ kind: "refused", notice: FAILED }),
    notices: [],
    failedRows: "none",
  },
  {
    file: "deploy-state/update-target-dialog.tsx",
    heading: "Update harness",
    render: ({ running, onClose }) =>
      updateDialog({ preview: PREVIEW, isRunning: running, onCancel: onClose }),
    changed: async (onClose) => {
      render(updateDialog({ preview: PREVIEW, onCancel: onClose }));
      await userEvent.click(
        screen.getByRole("checkbox", { name: /^Discard local edits/ }),
      );
    },
    emptyForm: null,
    loading: {
      line: "Loading the update preview…",
      render: () => updateDialog({ isLoading: true }),
    },
    loadFailed: () => updateDialog({ error: FAILED }),
    notices: [
      {
        label: "Linked skill folder",
        place: "report-top",
        render: () =>
          updateDialog({
            preview: PREVIEW,
            incomplete: true,
            outcome: {
              kind: "skills",
              cause: {
                label: "Linked skill folder",
                message: "Remove the link.",
              },
              rows: [{ name: "tdd", tool: null, state: "written" }],
            },
          }),
      },
    ],
    failedRows: [
      {
        state: "Report on a repository",
        name: "tdd",
        problem: outcomeProblem({
          state: "missing",
          stillAt: PREVIEW.release,
          release: PREVIEW.chosenRelease,
          retry: false,
          count: 1,
        }),
        render: () =>
          updateDialog({
            preview: {
              ...PREVIEW,
              changed: [...PREVIEW.changed, { name: "lint", url: null }],
            },
            outcome: {
              kind: "skills",
              cause: null,
              rows: [
                { name: "tdd", tool: null, state: "missing" },
                { name: "lint", tool: null, state: "written" },
              ],
            },
          }),
      },
    ],
  },
  {
    file: "registry/register-repository-dialog.tsx",
    heading: "Register a repository",
    render: ({ running, onClose }) =>
      registerDialog("/home/me/acme-web", { running, onClose }),
    changed: async (onClose) => {
      render(registerDialog("/home/me/acme-web", { onClose }));
    },
    emptyForm: {
      submit: "Register repository",
      render: (onRun) => registerDialog("", { onRun }),
    },
    loading: null,
    loadFailed: null,
    notices: [],
    failedRows: "none",
  },
  {
    file: "registry/unregister-dialog.tsx",
    heading: "Unregister …/me/old-site",
    render: ({ running, onClose }) => (
      <UnregisterDialog
        name="…/me/old-site"
        phase={running ? "running" : "idle"}
        failure={null}
        onConfirm={vi.fn()}
        onClose={onClose}
      />
    ),
    changed: null,
    emptyForm: null,
    loading: null,
    loadFailed: null,
    notices: [],
    failedRows: "none",
  },
  {
    file: "settings/add-category-dialog.tsx",
    heading: "Add a category",
    render: ({ running, onClose }) =>
      addCategoryDialog("Docs", { running, onClose }),
    changed: async (onClose) => {
      const { rerender } = render(addCategoryDialog("", { onClose }));
      rerender(addCategoryDialog("Docs", { onClose }));
    },
    emptyForm: {
      submit: "Add category",
      render: (onRun) => addCategoryDialog("", { onRun }),
    },
    loading: null,
    loadFailed: null,
    notices: [],
    failedRows: "none",
  },
  {
    file: "settings/rename-category-dialog.tsx",
    heading: "Rename Planning",
    render: ({ running, onClose }) =>
      renameCategoryDialog("Design", { running, onClose }),
    changed: async (onClose) => {
      render(renameCategoryDialog("Design", { onClose }));
    },
    emptyForm: {
      submit: "Rename category",
      render: (onRun) => renameCategoryDialog("", { onRun }),
    },
    loading: null,
    loadFailed: null,
    notices: [],
    failedRows: "none",
  },
  {
    file: "settings/copy-harness-categories-dialog.tsx",
    heading: "Copy Harness categories",
    render: ({ running, onClose }) =>
      copyCategoriesDialog(COPY_PREVIEW, { running, onClose }),
    changed: null,
    emptyForm: null,
    loading: {
      line: "Loading categories…",
      render: () => copyCategoriesDialog(null),
    },
    loadFailed: () => copyCategoriesDialog(null, { failure: FAILED }),
    notices: [
      {
        label: "Replace deletes 1 of your categories",
        render: () => copyCategoriesDialog(COPY_PREVIEW, { mode: "replace" }),
      },
    ],
    failedRows: "none",
  },
  {
    file: "settings/delete-category-dialog.tsx",
    heading: "Delete Planning",
    render: ({ running, onClose }) =>
      deleteCategoryDialog({ running, onClose }),
    changed: null,
    emptyForm: null,
    loading: null,
    loadFailed: null,
    notices: [],
    failedRows: "none",
  },
  {
    file: "settings/set-location-dialog.tsx",
    heading: "Set Harness location",
    render: ({ running, onClose }) =>
      setLocationDialog("/home/me/harness", { running, onClose }),
    changed: async (onClose) => {
      const { rerender } = render(
        setLocationDialog("/home/me/harness", { onClose }),
      );
      rerender(setLocationDialog("/home/me/other-harness", { onClose }));
    },
    emptyForm: {
      submit: "Set Harness location",
      render: (onRun) => setLocationDialog("", { onRun }),
    },
    loading: null,
    loadFailed: null,
    notices: [],
    failedRows: "none",
  },
  {
    file: "harness/edit-prompt-dialog.tsx",
    heading: "Edit review-pr",
    render: ({ running, onClose }) =>
      editPromptDialog({
        changed: true,
        phase: running ? "running" : "idle",
        close: onClose,
      }),
    changed: async (onClose) => {
      render(editPromptDialog({ changed: true, close: onClose }));
    },
    // Its fields sit in PromptBodyFields; a refusal is the dialog's own failure.
    emptyForm: null,
    loading: null,
    loadFailed: null,
    notices: [],
    failedRows: "none",
  },
  {
    file: "skills/bulk-remove-dialog.tsx",
    heading: "Remove tdd from 3 targets",
    render: ({ running, onClose }) => (
      <BulkRemoveDialog
        skillName="tdd"
        targetCount={3}
        view={{
          kind: "grouped",
          clean: {
            label: "3 targets without local edits",
            message: "Only the deployed files are removed.",
          },
          cost: [],
          refused: [],
          removableCount: 3,
          confirmLabel: "Remove from 3 targets",
        }}
        isRemoving={running}
        report={null}
        onCancel={onClose}
        onConfirm={vi.fn()}
      />
    ),
    changed: null,
    emptyForm: null,
    loading: {
      line: "Checking 3 targets…",
      render: () => (
        <BulkRemoveDialog
          skillName="tdd"
          targetCount={3}
          view={{ kind: "checking", line: "Checking 3 targets…" }}
          isRemoving={false}
          report={null}
          onCancel={vi.fn()}
          onConfirm={vi.fn()}
        />
      ),
    },
    loadFailed: null,
    notices: [
      {
        // Beside a cost and a refusal, so the notice's place is really checked.
        label: "3 targets without local edits",
        render: () => (
          <BulkRemoveDialog
            skillName="tdd"
            targetCount={5}
            view={{
              kind: "grouped",
              clean: {
                label: "3 targets without local edits",
                message: "Only the deployed files are removed.",
              },
              cost: [
                {
                  label: "/dev/acme-api",
                  version: "v1.0.0",
                  reason: "Nothing recorded. May lose work.",
                },
              ],
              refused: [
                {
                  label: "/dev/legacy-etl",
                  problem: {
                    tone: "failed",
                    label: "Repository not registered",
                    message: "Register it.",
                  },
                },
              ],
              removableCount: 4,
              confirmLabel: "Remove from 4 targets · 1 may lose work",
            }}
            isRemoving={false}
            report={null}
            onCancel={vi.fn()}
            onConfirm={vi.fn()}
          />
        ),
      },
    ],
    failedRows: [
      {
        state: "confirmation",
        name: "/dev/legacy-etl",
        problem: NOT_REGISTERED,
        render: () => (
          <BulkRemoveDialog
            skillName="tdd"
            targetCount={2}
            view={{
              kind: "grouped",
              clean: null,
              cost: [],
              refused: [{ label: "/dev/legacy-etl", problem: NOT_REGISTERED }],
              removableCount: 1,
              confirmLabel: "Remove from 1 target",
            }}
            isRemoving={false}
            report={null}
            onCancel={vi.fn()}
            onConfirm={vi.fn()}
          />
        ),
      },
      {
        state: "Report",
        name: "/dev/legacy-etl",
        problem: NOT_REGISTERED,
        render: () => (
          <BulkRemoveDialog
            skillName="tdd"
            targetCount={2}
            view={{ kind: "checking", line: "Checking 2 targets…" }}
            isRemoving={false}
            report={{
              kind: "report",
              heading: "Removed from 1 of 2 targets",
              removed: ["/dev/acme-web"],
              leftAlone: [
                {
                  label: "/dev/legacy-etl",
                  outcome: "refused",
                  problem: NOT_REGISTERED,
                },
              ],
            }}
            onCancel={vi.fn()}
            onConfirm={vi.fn()}
          />
        ),
      },
    ],
  },
  {
    file: "deploy-state/import-local-edits-dialog.tsx",
    heading: "Import local edits from …/me/project",
    render: ({ running, onClose }) =>
      importLocalEditsDialog({ isRunning: running, onCancel: onClose }),
    // The host says whether a check moved.
    changed: async (onClose) => {
      render(
        importLocalEditsDialog({ checksChanged: true, onCancel: onClose }),
      );
    },
    emptyForm: null,
    loading: {
      line: "Checking for local edits…",
      render: () => importLocalEditsDialog({ skills: null }),
    },
    loadFailed: () => importLocalEditsDialog({ skills: null, failure: FAILED }),
    notices: [],
    failedRows: [
      {
        state: "checklist",
        name: "review",
        problem: localEditsProblem("replaces-own-change"),
        render: () =>
          importLocalEditsDialog({
            skills: [{ name: "review", refusal: "replaces-own-change" }],
          }),
      },
      {
        state: "Report",
        name: "review",
        problem: localEditsProblem("replaces-own-change"),
        render: () =>
          importLocalEditsDialog({
            outcomes: [
              { name: "tdd", refusal: null },
              { name: "review", refusal: "replaces-own-change" },
            ],
          }),
      },
    ],
  },
  {
    file: "harness/import-skills-dialog.tsx",
    heading: "Import skills",
    render: ({ running, onClose }) =>
      importSkillsDialog({
        sourceText: "/home/me/.claude/skills",
        load: { kind: "ready", scan: SKILL_FOLDERS },
        isRunning: running,
        onClose,
      }),
    changed: async (onClose) => {
      render(
        importSkillsDialog({ sourceText: "/home/me/.claude/skills", onClose }),
      );
    },
    emptyForm: {
      submit: "Import skills",
      render: (onRun) => importSkillsDialog({ onImport: onRun }),
    },
    // The scan checks the field: its failure
    // stands beside Folder path and the press asks again.
    loading: {
      line: "Reading the folder…",
      render: () =>
        importSkillsDialog({
          sourceText: "/home/me/.claude/skills",
          load: { kind: "loading" },
        }),
    },
    loadFailed: null,
    notices: [
      {
        label: "No skills in this folder",
        render: () =>
          importSkillsDialog({
            sourceText: "/home/me/empty",
            load: {
              kind: "ready",
              scan: {
                folderBlocker: null,
                folder: "/home/me/empty",
                folders: [],
              },
            },
          }),
      },
    ],
    failedRows: [
      {
        state: "checklist",
        name: "lint",
        problem: skillFolderProblem("name-taken"),
        render: () =>
          importSkillsDialog({
            load: {
              kind: "ready",
              scan: {
                ...SKILL_FOLDERS,
                folders: SKILL_FOLDERS.folders.map((folder) => ({
                  ...folder,
                  entry: "lint",
                  name: "lint",
                  refusal: "name-taken" as const,
                })),
              },
            },
          }),
      },
      {
        state: "refused category",
        name: "tdd",
        problem: { tone: "failed", ...CATEGORY_NOT_ADDED },
        render: () =>
          importSkillsDialog({
            load: { kind: "ready", scan: SKILL_FOLDERS },
            checklist: listedChecklist(
              SKILL_FOLDERS.folders.map(skillFolderRow),
              { addFailed: true },
            ),
          }),
      },
      {
        state: "Report",
        name: "lint",
        problem: skillFolderProblem("name-taken"),
        render: () =>
          importSkillsDialog({
            report: {
              outcomes: [
                { entry: "tdd", name: "tdd", refusal: null, replaces: false },
                {
                  entry: "lint",
                  name: "lint",
                  refusal: "name-taken",
                  replaces: false,
                },
              ],
              unsavedCategories: [],
            },
          }),
      },
    ],
  },
  {
    file: "harness/import-prompts-dialog.tsx",
    heading: "Import prompts",
    render: ({ running, onClose }) =>
      importPromptsDialog({ running, close: onClose }),
    // Chosen files are the dialog's input: a click outside keeps them.
    changed: async (onClose) => {
      render(
        importPromptsDialog({
          checklist: listedChecklist<PromptFileRefusal>([
            {
              key: "0",
              name: "release-notes",
              refusal: null,
              held: false,
              ownChange: false,
              fileCategory: null,
            },
          ]),
          close: onClose,
        }),
      );
    },
    emptyForm: null,
    loading: null,
    loadFailed: null,
    notices: [],
    failedRows: [
      {
        state: "checklist",
        name: "standup",
        problem: promptFileProblem("prompt-taken"),
        render: () =>
          importPromptsDialog({
            checklist: listedChecklist<PromptFileRefusal>([
              { ...PROMPT_ROW, refusal: "prompt-taken" },
            ]),
          }),
      },
      {
        state: "refused category",
        name: "standup",
        problem: { tone: "failed", ...CATEGORY_NOT_ADDED },
        render: () =>
          importPromptsDialog({
            checklist: listedChecklist([PROMPT_ROW], { addFailed: true }),
          }),
      },
      {
        state: "Report",
        name: "standup",
        problem: promptFileProblem("prompt-taken"),
        render: () =>
          importPromptsDialog({
            report: {
              outcomes: [
                { name: "release-notes", imported: true, mode: "add" },
                { name: "standup", imported: false, refusal: "prompt-taken" },
              ],
              unsavedCategories: [],
            },
          }),
      },
    ],
  },
];

const SRC = import.meta.dirname;

const sources = sourceFileNames(SRC)
  .filter(
    (file) => /\.tsx?$/.test(file) && !/\.(test|stories)\.tsx?$/.test(file),
  )
  .sort()
  .map((file) => ({ file, text: readFileSync(join(SRC, file), "utf8") }));

// Builds Harness confirmations on `Dialog`; each caller is the dialog, and its
// source includes this module's.
const CONFIRMATION = "harness/harness-confirmation.tsx";
const USES_CONFIRMATION = /from "\.\/harness-confirmation"/;

const textOf = (file: string) =>
  sources.find((source) => source.file === file)?.text ?? "";

const sourceOf = (file: string) => {
  const text = textOf(file);
  return USES_CONFIRMATION.test(text) ? text + textOf(CONFIRMATION) : text;
};

// A dialog's source with each component it renders from outside `ui/`, followed
// through their own imports, so a field moved into a component still counts.
const followedSourceOf = (
  file: string,
  follows: (path: string) => boolean,
  seen: Set<string>,
): string => {
  if (seen.has(file)) return "";
  seen.add(file);
  const text = sourceOf(file);
  const components = [
    ...text.matchAll(/^import (?!type )[^;]*?from "(\.[^"]+)";/gm),
  ]
    .map(([, path]) => posix.join(posix.dirname(file), `${path}.tsx`))
    .filter((path) => follows(path) && textOf(path) !== "");
  return [
    text,
    ...components.map((path) => followedSourceOf(path, follows, seen)),
  ].join("\n");
};

const renderedSourceOf = (file: string) =>
  followedSourceOf(file, (path) => !path.startsWith("ui/"), new Set());

const everySourceOf = (file: string) =>
  followedSourceOf(file, () => true, new Set());

// Only `Dialog` opens a modal layer.
const OPENS_A_DIALOG =
  /@radix-ui\/react-dialog|role="(alert)?dialog"|aria-modal|<dialog\b/;

const DRAWS_A_FRAME =
  /\b(bg-backdrop|shadow-float|rounded-float)\b|\bfixed inset-0\b/;

const LISTS = 'ul, ol, table, [role="list"], [role="table"], [role="grid"]';

function expectDescriptionBeforeLists() {
  const dialog = screen.getByRole("dialog");
  const [first = ""] = (dialog.getAttribute("aria-describedby") ?? "").split(
    " ",
  );
  const description = document.getElementById(first);
  expect(description, "the dialog has a description").not.toBeNull();
  expect(description?.textContent?.trim()).not.toBe("");
  const whatChanges = htmlElement(description?.cloneNode(true) as Element);
  whatChanges.querySelector("[data-stays]")?.remove();
  expect(
    (whatChanges.textContent ?? "").split(/(?<=[.!?])\s+/).filter(Boolean)
      .length,
    "the description states what changes in at most two sentences",
  ).toBeLessThanOrEqual(2);
  for (const list of dialog.querySelectorAll(LISTS)) {
    expect(description?.contains(list)).toBe(false);
    expect(
      (description?.compareDocumentPosition(list) ?? 0) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  }
}

// What the reader can change in a dialog.
const RENDERS_A_FIELD =
  /<(PathField|Field|Select|SegmentedControl|ChoiceCards)\b|checklist=\{\{|\bconsent=\{(?!\[\]\})/;
const RENDERS_A_TEXT_FIELD = /<(PathField|Field)\b/;

const CAN_FAIL_A_ROW = /<(Report|DialogTable)\b|\btone: "failed"/;

const LIVE_REGION = '[role="alert"], [role="status"], [aria-live]';

const PROBLEM_MARKS: Record<Problem["tone"], string> = {
  failed: STATUS_TOKENS.failed.glyph,
  attention: WARNING_GLYPH,
};

const inlineNoticeText = ({ tone, label, message, detail }: Problem) =>
  [
    PROBLEM_MARKS[tone],
    label,
    plainText(message),
    detail === undefined ? "" : plainText(detail),
  ].join("");

const textOfRow = (parts: readonly Element[]) =>
  parts.map((part) => part.textContent).join("");

function dialogRows(): Element[][] {
  const dialog = screen.getByRole("dialog");
  const rows: Element[][] = [...dialog.querySelectorAll("li")].map((row) => [
    row,
  ]);
  for (const line of dialog.querySelectorAll("tbody tr")) {
    const above = rows.at(-1);
    if (line.children.length === 1 && above !== undefined) above.push(line);
    else rows.push([line]);
  }
  return rows;
}

const statesOf = (
  row: Row,
): { state: string; render: () => ReactElement }[] => [
  ...[false, true].map((running) => ({
    state: running ? "running" : "opened",
    render: () => row.render({ running, onClose: vi.fn() }),
  })),
  ...(row.loading === null
    ? []
    : [{ state: "loading", render: row.loading.render }]),
  ...(row.loadFailed === null
    ? []
    : [{ state: "read failed", render: row.loadFailed }]),
  ...row.notices.map(({ label, render }) => ({ state: label, render })),
  ...(typeof row.failedRows === "string" ? [] : row.failedRows),
  ...REPORTS.filter(({ file }) => file === row.file).map(({ render }) => ({
    state: "its Report",
    render,
  })),
];

// Radix registers its outside listener on the next tick, and dismisses on
// pointerdown.
const clickOutside = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  fireEvent.pointerDown(document.body);
  fireEvent.click(document.body);
};

// The words that follow `element` in the dialog's body, leaving out other
// notices and status lines and the footer.
function bodyTextAfter(element: Element): string[] {
  const footer = screen
    .getAllByRole("button", { name: /^(Cancel|Close)$/ })
    .at(-1)?.parentElement;
  const walker = document.createTreeWalker(
    screen.getByRole("dialog"),
    NodeFilter.SHOW_TEXT,
  );
  const after: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? "";
    if (
      text === "" ||
      element.contains(node) ||
      footer?.contains(node) === true ||
      !(
        element.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING
      )
    ) {
      continue;
    }
    if (node.parentElement?.closest('[role="alert"], [role="status"]')) {
      continue;
    }
    after.push(text);
  }
  return after;
}

describe("every dialog", () => {
  it("is in the guard table", () => {
    const dialogs = sources
      .filter(
        ({ file, text }) =>
          (!file.startsWith("ui/") &&
            file !== CONFIRMATION &&
            /from "(\.\.\/)+ui\/dialog"/.test(text)) ||
          USES_CONFIRMATION.test(text),
      )
      .map(({ file }) => file);

    expect(dialogs).toEqual(ON_DIALOG.map((row) => row.file).sort());
  });

  it("opens only through Dialog", () => {
    const openers = sources
      .filter(({ text }) => OPENS_A_DIALOG.test(text))
      .map(({ file }) => file);

    expect(openers).toEqual(["ui/dialog.tsx"]);
  });

  it("declares a changed state for each dialog with a field", () => {
    const withField = ON_DIALOG.filter((row) =>
      RENDERS_A_FIELD.test(renderedSourceOf(row.file)),
    ).map((row) => row.file);

    expect(
      ON_DIALOG.filter((row) => row.changed !== null).map((row) => row.file),
    ).toEqual(withField);
  });

  it("declares an empty form for each dialog with a text field", () => {
    const withTextField = ON_DIALOG.filter((row) =>
      RENDERS_A_TEXT_FIELD.test(sourceOf(row.file)),
    ).map((row) => row.file);

    expect(
      ON_DIALOG.filter((row) => row.emptyForm !== null).map((row) => row.file),
    ).toEqual(withTextField);
  });

  it("declares the notices of each dialog whose body shows one", () => {
    // A confirmation caller shows the module's notice unless it passes none.
    const showsNotice = (file: string) =>
      USES_CONFIRMATION.test(textOf(file))
        ? !/loadNotice=\{null\}/.test(textOf(file))
        : /<Notice\b|\bbar=\{(?!null\})/.test(textOf(file));
    const withNotice = ON_DIALOG.filter((row) => showsNotice(row.file)).map(
      (row) => row.file,
    );

    expect(
      ON_DIALOG.filter((row) => row.notices.length > 0).map((row) => row.file),
    ).toEqual(withNotice);
  });

  it("declares the failed rows of each dialog whose rows can fail", () => {
    const canFailARow = ON_DIALOG.filter((row) =>
      CAN_FAIL_A_ROW.test(renderedSourceOf(row.file)),
    ).map((row) => row.file);

    expect(
      ON_DIALOG.filter(
        ({ failedRows }) => failedRows !== "none" && failedRows.length > 0,
      ).map((row) => row.file),
    ).toEqual(canFailARow);
  });

  it("states a failure its rows leave out in a bar at the top of the Report", () => {
    const withoutBar = ON_DIALOG.filter(
      ({ failedRows, notices }) =>
        failedRows === "in-bar" &&
        !notices.some(({ place }) => place === "report-top"),
    ).map((row) => row.file);

    expect(withoutBar).toEqual([]);
  });

  it("names no describer beside its description", () => {
    const withDescribedBy = ON_DIALOG.filter((row) =>
      /\bdescribedBy=/.test(sourceOf(row.file)),
    ).map((row) => row.file);

    expect(withDescribedBy).toEqual([]);
  });

  it("draws no frame of its own", () => {
    const framed = ON_DIALOG.filter((row) =>
      DRAWS_A_FRAME.test(renderedSourceOf(row.file)),
    ).map((row) => row.file);

    expect(framed).toEqual([]);
  });

  it("folds a group through DialogGroupHeading, never a native fold", () => {
    const withNativeFold = ON_DIALOG.filter((row) =>
      /<(details|summary)\b/.test(everySourceOf(row.file)),
    ).map((row) => row.file);

    expect(withNativeFold).toEqual([]);
  });

  it("opens at the one width, choosing none of its own", () => {
    const withWidth = ON_DIALOG.filter((row) =>
      /\bwidth=\{/.test(sourceOf(row.file)),
    ).map((row) => row.file);

    expect(withWidth).toEqual([]);
  });

  describe.each(ON_DIALOG)("$file", (row) => {
    it("has a heading, no ✕, and one leave control that closes it", async () => {
      const onClose = vi.fn();
      render(row.render({ running: false, onClose }));

      expect(
        screen.getByRole("heading", { level: 2, name: row.heading }),
      ).toBeInTheDocument();
      const [leave, ...more] = screen.getAllByRole("button", {
        name: /^(Cancel|Close)$/,
      });
      expect(more).toEqual([]);
      const crosses = within(screen.getByRole("dialog"))
        .queryAllByRole("button")
        .filter((button) => /^[✕✖×]$/.test(button.textContent?.trim() ?? ""));
      expect(crosses).toEqual([]);
      await userEvent.click(leave as HTMLElement);

      expect(onClose).toHaveBeenCalledOnce();
    });

    it.runIf(row.changed === null)(
      "states a description before any list, as a confirmation",
      () => {
        render(row.render({ running: false, onClose: vi.fn() }));

        expectDescriptionBeforeLists();
      },
    );

    it.each(typeof row.failedRows === "string" ? [] : row.failedRows)(
      "states a failure on a row as an inline Notice, $state",
      ({ name, problem, render: renderFailed }) => {
        render(renderFailed());

        const failed = dialogRows()
          .map(textOfRow)
          .find((text) => text.startsWith(name));
        expect(
          failed,
          `the row of ${name} has a mark, a heading and a message under its name`,
        ).toContain(inlineNoticeText(problem));
      },
    );

    it.each(statesOf(row))(
      "puts no bar in a row, $state",
      ({ render: renderState }) => {
        render(renderState());

        expect(
          dialogRows()
            .filter((parts) =>
              parts.some((part) => part.querySelector(LIVE_REGION) !== null),
            )
            .map(textOfRow),
          "the rows that contain a bar",
        ).toEqual([]);
      },
    );

    it("states each fact as a label and a value, and none its title names", () => {
      render(row.render({ running: false, onClose: vi.fn() }));

      const titleWords = row.heading.split(" ");
      for (const list of screen.getByRole("dialog").querySelectorAll("dl")) {
        const textOfAll = (selector: string) =>
          [...list.querySelectorAll(selector)].map((part) => part.textContent);
        expect(list.textContent).toBe(textOfAll("dt, dd").join(""));
        for (const value of textOfAll("dd")) {
          expect(titleWords).not.toContain(value);
        }
      }
    });

    it("closes on Escape while idle", async () => {
      const onClose = vi.fn();
      render(row.render({ running: false, onClose }));

      await userEvent.keyboard("{Escape}");

      expect(onClose).toHaveBeenCalledOnce();
    });

    it("does not close on Escape while its action runs", async () => {
      const onClose = vi.fn();
      render(row.render({ running: true, onClose }));

      await userEvent.keyboard("{Escape}");

      expect(onClose).not.toHaveBeenCalled();
      const leave = screen.getByRole("button", { name: /^(Cancel|Close)$/ });
      expect(leave).toHaveAttribute("aria-disabled", "true");
      expectTooltipCause(leave, /^\S.*…$/);
    });

    it.runIf(/tone: "danger"/.test(sourceOf(row.file)))(
      "opens its focus on Cancel",
      async () => {
        render(row.render({ running: false, onClose: vi.fn() }));

        await waitFor(() =>
          expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus(),
        );
      },
    );

    it.runIf(row.changed !== null)(
      "ignores a click outside once a field changed",
      async () => {
        const onClose = vi.fn();
        await row.changed?.(onClose);

        await clickOutside();

        expect(onClose).not.toHaveBeenCalled();
      },
    );

    it.runIf(row.emptyForm !== null)(
      "keeps its submit enabled on an empty field, and submits",
      async () => {
        const onRun = vi.fn();
        const form = row.emptyForm;
        if (form === null) return;
        render(form.render(onRun));

        const submit = screen.getByRole("button", { name: form.submit });
        expect(submit).not.toHaveAttribute("aria-disabled");
        await userEvent.click(submit);

        expect(onRun).toHaveBeenCalledOnce();
      },
    );

    it.runIf(row.loading !== null)(
      "states its read under way as a status line",
      () => {
        const loading = row.loading;
        if (loading === null) return;
        render(loading.render());

        expect(screen.getByText(loading.line)).toHaveAttribute(
          "role",
          "status",
        );
      },
    );

    it.runIf(row.loadFailed !== null)(
      "offers Close, not Cancel, once its read failed",
      () => {
        if (row.loadFailed === null) throw new Error("runIf skips this row");
        render(row.loadFailed());

        expect(
          screen.queryByRole("button", { name: "Cancel" }),
        ).not.toBeInTheDocument();
        expect(
          screen.getAllByRole("button", { name: "Close" }).at(-1),
        ).toHaveTextContent("Close");
      },
    );

    it.runIf(/tone: "danger"/.test(sourceOf(row.file))).each(row.notices)(
      "states what changes beside the $label notice",
      ({ render: renderNotice }) => {
        render(renderNotice());

        expectDescriptionBeforeLists();
      },
    );

    it.each(row.notices.filter(({ place }) => place === "report-top"))(
      "states the $label notice above the rows of the Report",
      ({ label, render: renderNotice }) => {
        render(renderNotice());

        const notice = htmlElement(
          screen.getByText(label).closest('[role="alert"], [role="status"]'),
        );
        const rows = screen.getAllByRole("listitem");
        for (const listed of rows) {
          expect(
            notice.compareDocumentPosition(listed) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ).not.toBe(0);
        }
      },
    );

    it.each(row.notices.filter(({ place }) => place === undefined))(
      "states the $label notice above the footer",
      ({ label, render: renderNotice }) => {
        render(renderNotice());

        const notice = screen
          .getByText(label)
          .closest('[role="alert"], [role="status"]');
        expect(notice).not.toBeNull();
        expect(bodyTextAfter(htmlElement(notice))).toEqual([]);
      },
    );
  });
});

const onDialog = (file: string) => () => {
  const row = ON_DIALOG.find((entry) => entry.file === file);
  if (row === undefined) throw new Error(`${file} is not in the guard table`);
  return row.render({ running: false, onClose: vi.fn() });
};

const WHAT_CHANGES: {
  file: string;
  state: string;
  render: () => ReactElement;
  sentence: string;
}[] = [
  {
    file: "deploy-state/remove-skill-dialog.tsx",
    state: "confirming",
    render: onDialog("deploy-state/remove-skill-dialog.tsx"),
    sentence:
      "The skill is only removed from these targets. To add it back, select Deploy skill.",
  },
  {
    file: "skills/bulk-remove-dialog.tsx",
    state: "confirming",
    render: onDialog("skills/bulk-remove-dialog.tsx"),
    sentence:
      "The skill is only removed from these targets. To add it back, select Deploy skill.",
  },
  {
    file: "registry/unregister-dialog.tsx",
    state: "confirming",
    render: onDialog("registry/unregister-dialog.tsx"),
    sentence:
      "Maestro stops tracking this folder and no longer shows it on Deploy-state.",
  },
  {
    file: "harness/deletion-dialog.tsx",
    state: "over an open pull request",
    render: () => deletionDialog(OPEN_REQUEST_DELETION),
    sentence: `Delete skill proposes this deletion to the Harness for review. ${targetsKeepSkills(1)}`,
  },
  {
    file: "harness/release-dialog.tsx",
    state: "blocked by a root SKILL.md",
    render: () => releaseDialog(ROOT_SKILL_FILE_PLAN),
    sentence:
      "This publishes the next release as v1.3.0 on GitHub. Your targets keep their skills until you update them.",
  },
];

describe.each(WHAT_CHANGES)(
  "$file, $state",
  ({ render: renderState, sentence }) => {
    it("states what changes as its description, before any other body text", () => {
      render(renderState());

      const dialog = screen.getByRole("dialog");
      const [first] = (dialog.getAttribute("aria-describedby") ?? "").split(
        " ",
      );
      const description = htmlElement(document.getElementById(first ?? ""));
      expect(description.textContent).toBe(sentence);
      const [firstText = ""] = bodyTextAfter(
        screen.getByRole("heading", { level: 2 }),
      );
      expect(firstText).not.toBe("");
      expect(sentence.startsWith(firstText)).toBe(true);
    });
  },
);

const IMPORTED_NEXT =
  "On the Harness screen, check it under Pending proposal, then select Propose changes.";

const IMPORT_REPORTS = [
  {
    file: "deploy-state/import-local-edits-dialog.tsx",
    landed: () =>
      importLocalEditsDialog({
        outcomes: [
          { name: "tdd", refusal: null },
          { name: "review", refusal: "replaces-own-change" },
        ],
      }),
    landedSummary: "Imported 1 of 2 skills.",
    none: () =>
      importLocalEditsDialog({
        outcomes: [{ name: "review", refusal: "replaces-own-change" }],
      }),
    noneSummary: "Imported 0 of 1 skill.",
  },
  {
    file: "harness/import-skills-dialog.tsx",
    landed: () =>
      importSkillsDialog({
        report: {
          outcomes: [
            { entry: "tdd", name: "tdd", refusal: null, replaces: false },
            {
              entry: "lint",
              name: "lint",
              refusal: "name-taken",
              replaces: false,
            },
          ],
          unsavedCategories: [],
        },
      }),
    landedSummary: "Imported 1 of 2 skills.",
    none: () =>
      importSkillsDialog({
        report: {
          outcomes: [
            {
              entry: "lint",
              name: "lint",
              refusal: "name-taken",
              replaces: false,
            },
          ],
          unsavedCategories: [],
        },
      }),
    noneSummary: "Imported 0 of 1 skill.",
  },
  {
    file: "harness/import-prompts-dialog.tsx",
    landed: () =>
      importPromptsDialog({
        report: {
          outcomes: [
            { name: "release-notes", imported: true, mode: "add" },
            { name: "standup", imported: false, refusal: "prompt-taken" },
          ],
          unsavedCategories: [],
        },
      }),
    landedSummary: "Imported 1 of 2 prompts.",
    none: () =>
      importPromptsDialog({
        report: {
          outcomes: [
            { name: "standup", imported: false, refusal: "prompt-taken" },
          ],
          unsavedCategories: [],
        },
      }),
    noneSummary: "Imported 0 of 1 prompt.",
  },
];

describe.each(IMPORT_REPORTS)("$file Report", (row) => {
  it("states the summary, then the next step, as its description only", () => {
    render(row.landed());

    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      `${row.landedSummary} ${IMPORTED_NEXT}`,
    );
    expect(screen.getAllByText(IMPORTED_NEXT, { exact: false })).toHaveLength(
      1,
    );
  });

  it("states the summary alone when nothing landed", () => {
    render(row.none());

    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      row.noneSummary,
    );
  });
});

const REPORTS: { file: string; render: () => ReactElement }[] = [
  ...IMPORT_REPORTS.map(({ file, landed }) => ({ file, render: landed })),
  {
    file: "harness/propose-batch-dialog.tsx",
    render: () => (
      <ProposeBatchDialog
        items={[
          { type: "skill", name: "tdd", change: "edit", seenRemoteTree: null },
        ]}
        origin="acme/harness"
        step={{
          phase: "report",
          end: {
            kind: "ran",
            report: {
              proposed: [
                {
                  type: "skill",
                  name: "tdd",
                  branch: "maestro/tdd",
                  compareUrl: "",
                  pullRequest: {
                    state: "opened",
                    number: 214,
                    url: "https://github.com/acme/harness/pull/214",
                  },
                },
              ],
              failed: [],
              gh: "available",
            },
          },
        }}
        onClose={vi.fn()}
      />
    ),
  },
  {
    file: "skills/bulk-deploy-dialog.tsx",
    render: () => (
      <BulkDeployDialog
        count={2}
        targets={[{ value: "global", label: "Global" }]}
        selected="global"
        skills={[]}
        writesTo={null}
        description={null}
        onSelect={vi.fn()}
        unavailable={null}
        fieldsChanged={true}
        busy={false}
        failure={null}
        report={{
          heading: "Deployed 2 of 2 skills to Global",
          notice: null,
          writtenTo: null,
          stoppedHalfway: false,
          groups: [
            {
              tone: "good",
              label: "Deployed",
              landed: true,
              rows: [{ name: "tdd" }, { name: "lint" }],
            },
          ],
          action: null,
        }}
        reportFailure={null}
        onDeploy={vi.fn()}
        onClose={vi.fn()}
      />
    ),
  },
  {
    file: "skills/bulk-remove-dialog.tsx",
    render: () => (
      <BulkRemoveDialog
        skillName="tdd"
        targetCount={3}
        view={{ kind: "checking", line: "Checking 3 targets…" }}
        isRemoving={false}
        report={{
          kind: "report",
          heading: "Removed from 2 of 3 targets",
          removed: ["/dev/acme-web", "/dev/acme-api"],
          leftAlone: [
            {
              label: "/dev/legacy-etl",
              outcome: "refused",
              problem: {
                tone: "failed",
                label: "Repository not registered",
                message: "Register it.",
              },
            },
          ],
        }}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />
    ),
  },
  {
    file: "deploy-state/update-target-dialog.tsx",
    render: () =>
      updateDialog({
        preview: PREVIEW,
        outcome: {
          kind: "skills",
          cause: null,
          rows: [{ name: "tdd", tool: null, state: "written" }],
        },
      }),
  },
  {
    file: "deploy-state/remove-skill-dialog.tsx",
    render: () => (
      <RemoveSkillDialog
        skillName="tdd"
        version="v0.5.0"
        target={{
          kind: "repo",
          repoPath: "/Users/me/project",
          name: "…/me/project",
        }}
        isRemoving={false}
        preflight={{
          kind: "offered",
          check: { kind: "repo", warning: "none" },
        }}
        error={{ label: "Removal failed", message: "Select Close." }}
        restated={null}
        outcome={{
          release: "v0.5.0",
          places: [
            {
              tool: "claude",
              path: "/Users/me/project/.claude/skills",
              detected: true,
              skills: [{ name: "tdd", state: "not-removed" }],
            },
          ],
        }}
        onCancel={vi.fn()}
        onConfirm={vi.fn()}
      />
    ),
  },
];

describe("every dialog with a Report", () => {
  it("is in the Report table", () => {
    const withReport = ON_DIALOG.filter((row) =>
      /<Report\b/.test(sourceOf(row.file)),
    ).map((row) => row.file);

    expect(REPORTS.map((row) => row.file).sort()).toEqual(withReport.sort());
  });
});

describe.each(REPORTS)("$file, its Report", (row) => {
  it("states a description before any list", () => {
    render(row.render());

    expectDescriptionBeforeLists();
  });
});

/** A dialog that adds a row, run on its screen up to a successful add. */
type AddsARow = {
  file: string;
  add: () => Promise<void>;
  /** Text the new row shows. */
  row: string;
};

// A dialog that adds a row opens its pane; a screen
// without a pane focuses the row itself.
const ADDS_A_ROW: AddsARow[] = [
  {
    file: "registry/register-repository-dialog.tsx",
    add: async () => {
      stubRegistry({
        repos: [{ path: "/home/me/payments-api", status: "ready" }],
      });
      renderRepositories();
      const [band1] = await screen.findAllByRole("button", {
        name: "Register repository",
      });
      await userEvent.click(htmlElement(band1));
      const dialog = await screen.findByRole("dialog");
      await userEvent.type(
        within(dialog).getByRole("textbox", { name: "Folder path" }),
        "/home/me/acme-web{Enter}",
      );
    },
    row: "/home/me/acme-web",
  },
];

describe.each(ADDS_A_ROW)("$file", ({ add, row }) => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("selects and focuses the new row once the add succeeds", async () => {
    await add();

    await waitFor(() => {
      const grid = screen.getByRole("grid");
      expect(grid).toHaveFocus();
      expect(
        document.getElementById(
          grid.getAttribute("aria-activedescendant") ?? "",
        ),
      ).toHaveTextContent(row);
    });
  });
});

const DESCRIPTIONS: {
  file: string;
  render: () => ReactElement;
  description: string | null;
}[] = [
  {
    file: "settings/add-category-dialog.tsx",
    render: () => addCategoryDialog("Docs"),
    description: null,
  },
  {
    file: "deploy-state/import-local-edits-dialog.tsx",
    render: () => importLocalEditsDialog({}),
    description: "Copies the edits into your clone, under Pending proposal.",
  },
  {
    file: "harness/import-skills-dialog.tsx",
    render: () => importSkillsDialog({}),
    description: "Copies the skills into your clone, under Pending proposal.",
  },
  {
    file: "harness/import-prompts-dialog.tsx",
    render: () => importPromptsDialog({}),
    description: "Adds the prompts to your clone, under Pending proposal.",
  },
  {
    file: "settings/rename-category-dialog.tsx",
    render: () => renameCategoryDialog("Design"),
    description: renameBody(3, 2),
  },
  {
    file: "settings/set-location-dialog.tsx",
    render: () => setLocationDialog("/home/me/harness"),
    description: null,
  },
  {
    file: "settings/delete-category-dialog.tsx",
    render: () => deleteCategoryDialog(),
    description:
      "Its 3 skills and 2 prompts move to the category you choose. They stay in the Harness.",
  },
  {
    file: "settings/create-pull-request-dialog.tsx",
    render: () => createPullRequestDialog(DELETES_A_CATEGORY),
    description:
      "This creates a pull request on GitHub that replaces the Harness categories with your list.",
  },
  {
    file: "settings/copy-harness-categories-dialog.tsx",
    render: () => copyCategoriesDialog(COPY_PREVIEW),
    description: "Harness release v1.5.0 has 1 category.",
  },
  {
    file: "harness/release-dialog.tsx",
    render: () => releaseDialog({ kind: "ready", plan: PLAN }),
    description:
      "This publishes the next release as v1.3.0 on GitHub. Your targets keep their skills until you update them.",
  },
  {
    file: "skills/bulk-deploy-dialog.tsx",
    render: () => (
      <BulkDeployDialog
        count={2}
        targets={[{ value: "maestro", label: "maestro" }]}
        selected="maestro"
        skills={[]}
        writesTo={null}
        description={bulkDeployDescription(2, "maestro")}
        onSelect={vi.fn()}
        unavailable={null}
        fieldsChanged={true}
        busy={false}
        failure={null}
        report={null}
        reportFailure={null}
        onDeploy={vi.fn()}
        onClose={vi.fn()}
      />
    ),
    description:
      "Deploys 2 skills to maestro. Deploy skips skills that are already up to date.",
  },
  {
    file: "deploy-state/update-target-dialog.tsx",
    render: () => updateDialog({ preview: PREVIEW }),
    description: "Updates 1 skill, from release v0.3.2 to v0.3.4.",
  },
  {
    file: "registry/register-repository-dialog.tsx",
    render: () => registerDialog("/home/me/acme-web"),
    description: "Registering changes no files.",
  },
  {
    file: "harness/edit-prompt-dialog.tsx",
    render: () => editPromptDialog({}),
    description:
      "Editing changes the prompt file in your clone. Prompts shows the released text until you propose the change and release it.",
  },
];

describe("every dialog with a field", () => {
  it("declares its description, or that it has none", () => {
    const declared = DESCRIPTIONS.map((row) => row.file);
    const forms = ON_DIALOG.filter((row) => row.changed !== null).map(
      (row) => row.file,
    );

    expect(forms.filter((file) => !declared.includes(file))).toEqual([]);
  });
});

describe.each(DESCRIPTIONS)(
  "$file states what it changes under its title",
  (row) => {
    it("as the description slot, or has none", () => {
      render(row.render());

      const dialog = screen.getByRole("dialog");
      if (row.description === null) {
        expect(dialog).not.toHaveAccessibleDescription();
      } else {
        const [first = ""] = (
          dialog.getAttribute("aria-describedby") ?? ""
        ).split(" ");
        expect(document.getElementById(first)?.textContent).toBe(
          row.description,
        );
      }
    });
  },
);
