import type { Meta, StoryObj } from "@storybook/react-vite";
import { HttpError } from "../api/http";
import type { DeployStateNotice } from "./notice-copy";
import { removeNotice } from "./removal-notice-copy";
import type { RemoveRowWarning } from "./remove-preflight-view";
import { RemoveSkillDialog } from "./remove-skill-dialog";
import { SKILL_MARKS } from "./skill-mark";

const noticeFor = (code: string): DeployStateNotice =>
  removeNotice(new HttpError(500, "unused", code), null);

const repoCheck = (warning: RemoveRowWarning) =>
  ({ kind: "offered", check: { kind: "repo", warning } }) as const;

const CLAUDE = "~/.claude/skills";
const AGENTS = "~/.agents/skills";

const folderChecks = (
  warnings: Partial<Record<"claude" | "codex", RemoveRowWarning>>,
  undetected: readonly string[] = [],
) => ({
  kind: "offered" as const,
  check: {
    kind: "per-folder" as const,
    folders: (["claude", "codex"] as const).flatMap((tool) => {
      const warning = warnings[tool];
      return warning === undefined
        ? []
        : [
            {
              tool,
              path: tool === "claude" ? CLAUDE : AGENTS,
              detected: !undetected.includes(tool),
              warning,
            },
          ];
    }),
  },
});

const CHECKING = {
  kind: "offered",
  check: { kind: "unanswered", warning: "checking" },
} as const;

const meta = {
  title: "DeployState/RemoveSkillDialog",
  component: RemoveSkillDialog,
  args: {
    skillName: "tdd",
    version: "v0.5.0",
    target: {
      kind: "repo",
      repoPath: "/Users/me/acme-web",
      name: "…/me/acme-web",
    },
    isRemoving: false,
    preflight: repoCheck("none"),
    error: null,
    restated: null,
    outcome: null,
    onCancel: () => undefined,
    onConfirm: () => undefined,
  },
} satisfies Meta<typeof RemoveSkillDialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Confirming: Story = {};

export const WithoutVersion: Story = { args: { version: null } };

export const LongSkillName: Story = {
  args: { skillName: "some-very-long-skill-name-that-keeps-going" },
};

export const LongRepoPath: Story = {
  args: {
    target: {
      kind: "repo",
      repoPath:
        "/Users/me/dev/clients/acme/platform/services/acme-web-frontend",
      name: "…/services/acme-web-frontend",
    },
  },
};

export const Removing: Story = { args: { isRemoving: true } };

export const KeptUnverified: Story = {
  args: {
    preflight: {
      ...repoCheck("none"),
      keptUnverified: [{ name: "commit-message-conventions", folders: [] }],
    },
  },
};

export const KeptUnverifiedInDifferentFolders: Story = {
  args: {
    target: { kind: "global", folders: [CLAUDE, AGENTS] },
    preflight: {
      ...folderChecks({ claude: "none", codex: "none" }),
      keptUnverified: [
        { name: "commit-message-conventions", folders: [CLAUDE] },
        { name: "prototype", folders: [CLAUDE, AGENTS] },
      ],
    },
  },
};

// A removal apm did not confirm; the footer offers it again.
export const Failed: Story = {
  args: {
    error: noticeFor("remove-failed"),
  },
};

// The server's own per-target probe after a failure, as a Report.
export const FailedPerTarget: Story = {
  args: {
    target: { kind: "global", folders: [CLAUDE, AGENTS] },
    preflight: folderChecks({ claude: "none", codex: "none" }),
    error: noticeFor("remove-failed"),
    outcome: {
      release: "v1.0.0",
      places: [
        {
          tool: "claude",
          path: "~/.claude/skills",
          detected: true,
          skills: [{ name: "tdd", state: "removed" }],
        },
        {
          tool: "codex",
          path: "~/.agents/skills",
          detected: true,
          skills: [{ name: "tdd", state: "not-removed" }],
        },
      ],
    },
  },
};

export const FailedOutcomeUnknown: Story = {
  args: {
    error: noticeFor("remove-failed"),
    outcome: {
      release: "v1.0.0",
      places: (["claude", "codex"] as const).map((tool) => ({
        tool,
        path: null,
        detected: true,
        skills: [{ name: "tdd", state: "not-confirmed" as const }],
      })),
    },
  },
};

export const Retrying: Story = {
  args: {
    isRemoving: true,
    error: noticeFor("remove-failed"),
  },
};

// The copy changed between the check and the click; nothing ran (#364).
export const CostRestated: Story = {
  args: {
    preflight: repoCheck("cannot-verify"),
    restated: noticeFor("cost-not-acknowledged"),
  },
};

export const RemovalRefused: Story = {
  args: {
    error: noticeFor("deployed-unreadable"),
  },
};

// A failure after warnings: the failure replaces the ledger.
export const FailedWithWarnings: Story = {
  args: {
    target: { kind: "global", folders: [AGENTS] },
    preflight: folderChecks({ codex: "cannot-verify" }),
    error: noticeFor("remove-failed"),
  },
};

export const Checking: Story = { args: { preflight: CHECKING } };

export const WithUnverifiableCopy: Story = {
  args: { preflight: repoCheck("cannot-verify") },
};

export const Unverifiable: Story = {
  args: { preflight: repoCheck("cannot-verify") },
};

export const CheckFailed: Story = {
  args: { preflight: repoCheck("check-failed") },
};

export const CheckRefused: Story = {
  args: {
    preflight: {
      kind: "refused" as const,
      code: "repo-not-registered" as const,
      notice: noticeFor("repo-not-registered"),
    },
  },
};

export const CheckRefusedLocalEdits: Story = {
  args: {
    preflight: {
      kind: "refused" as const,
      code: "deployed-diverged-from-lock" as const,
      notice: noticeFor("deployed-diverged-from-lock"),
    },
  },
};

export const GlobalScope: Story = {
  args: {
    target: { kind: "global", folders: [CLAUDE, AGENTS] },
    preflight: folderChecks({ claude: "none", codex: "none" }),
  },
};

// Global's last skill: apm's named uninstall also deletes the copy in an
// undetected tool's folder, so that folder is listed, muted.
export const GlobalLastSkill: Story = {
  args: {
    target: { kind: "global", folders: [CLAUDE] },
    preflight: folderChecks({ claude: "none", codex: "none" }, ["codex"]),
  },
};

export const GlobalRefusedLocalEdits: Story = {
  args: {
    target: { kind: "global", folders: [CLAUDE] },
    preflight: {
      kind: "refused" as const,
      code: "deployed-diverged-from-lock" as const,
      notice: removeNotice(
        new HttpError(409, "unused", "deployed-diverged-from-lock", {
          folders: [AGENTS],
        }),
        SKILL_MARKS["local-edits"],
      ),
    },
  },
};

export const CheckRefusedKeptSkillEdits: Story = {
  args: {
    target: { kind: "global", folders: [CLAUDE, AGENTS] },
    preflight: {
      kind: "refused" as const,
      code: "kept-diverged-from-lock" as const,
      notice: removeNotice(
        new HttpError(409, "unused", "kept-diverged-from-lock", {
          error: "kept-diverged-from-lock",
          blockingCopies: [
            {
              name: "workflow-commit",
              verdict: "local-edits",
              folders: [CLAUDE, AGENTS],
            },
            {
              name: "workflow-ship",
              verdict: "local-edits",
              folders: [CLAUDE, AGENTS],
            },
          ],
        }),
        SKILL_MARKS["up-to-date"],
      ),
    },
  },
};

export const CheckRefusedEditsInHarness: Story = {
  args: {
    preflight: {
      kind: "refused" as const,
      code: "deployed-diverged-from-lock" as const,
      notice: removeNotice(
        new HttpError(409, "unused", "deployed-diverged-from-lock"),
        SKILL_MARKS["edits-in-harness"],
      ),
    },
  },
};

export const CheckRefusedPinnedPerSkill: Story = {
  args: {
    preflight: {
      kind: "refused" as const,
      code: "deployed-diverged-pinned-per-skill" as const,
      notice: removeNotice(
        new HttpError(409, "unused", "deployed-diverged-pinned-per-skill"),
        SKILL_MARKS["local-edits"],
      ),
    },
  },
};
