import type { ReportSkill } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { type CopyExample, expectCopyCatalogue } from "../copy-catalogue";
import {
  type FolderReport,
  folderLines,
  heldLine,
  updatedToLine,
  WRITTEN_TO,
  type WrittenToLine,
  writtenToLine,
} from "./written-to-copy";

const folder = (
  skills: ReportSkill[],
  options: Partial<FolderReport> = {},
): FolderReport => ({
  path: "~/.agents/skills",
  tool: "codex",
  detected: true,
  skills,
  ...options,
});

const written = (name: string): ReportSkill => ({ name, state: "written" });
const missing = (name: string): ReportSkill => ({ name, state: "missing" });

const notConfirmed = (name: string): ReportSkill => ({
  name,
  state: "not-confirmed",
});
const notUpdated = (name: string, stillAt: string | null): ReportSkill => ({
  name,
  state: "not-updated",
  stillAt,
});

const shown = ({ fact, details, step }: WrittenToLine) => [
  fact,
  ...details.map(({ label, value }) => `${label}: ${value}`),
  ...(step === null ? [] : [step]),
];

const SKIPPED = folder([], { detected: false, tool: "codex" });

const CATALOGUE: readonly CopyExample[] = [
  ["Written to", WRITTEN_TO],
  [
    "Deploy · all skills deployed",
    shown(
      writtenToLine(folder([written("code-review"), written("tdd")]), true),
    ),
  ],
  [
    "Deploy · one skill deployed",
    shown(writtenToLine(folder([written("tdd")]), true)),
  ],
  [
    "Deploy · one refused",
    shown(
      writtenToLine(
        folder([
          written("commit-message"),
          {
            name: "code-review",
            state: "refused",
            reason: "local-diverged-from-tag",
          },
        ]),
        false,
      ),
    ),
  ],
  [
    "Deploy · one missing · retry offered",
    shown(
      writtenToLine(
        folder([written("code-review"), missing("commit-message")]),
        true,
      ),
    ),
  ],
  [
    "Deploy · all missing · retry offered",
    shown(writtenToLine(folder([missing("tdd"), missing("review")]), true)),
  ],
  [
    "Deploy · one of one missing",
    shown(writtenToLine(folder([missing("tdd")]), false)),
  ],
  [
    "Deploy · not updated, with and without a release",
    shown(
      writtenToLine(
        folder([
          written("tdd"),
          notUpdated("code-review", "v1.1.0"),
          notUpdated("commit-message", null),
        ]),
        false,
      ),
    ),
  ],
  [
    "Deploy · not removed",
    shown(
      writtenToLine(
        folder([written("tdd"), { name: "review", state: "not-removed" }]),
        false,
      ),
    ),
  ],
  [
    "Deploy · nothing confirmed",
    shown(writtenToLine(folder([notConfirmed("tdd")]), true)),
  ],
  [
    "Deploy · one not confirmed",
    shown(
      writtenToLine(folder([written("tdd"), notConfirmed("review")]), false),
    ),
  ],
  ["Deploy · tool not detected", shown(writtenToLine(SKIPPED, true))],
  [
    "Update · all at the release",
    shown(
      updatedToLine(folder([written("code-review"), written("tdd")]), {
        release: "v2.0.0",
        retry: false,
      }),
    ),
  ],
  [
    "Update · one not updated · retry offered",
    shown(
      updatedToLine(
        folder([written("tdd"), notUpdated("code-review", "v1.1.0")]),
        {
          release: "v2.0.0",
          retry: true,
        },
      ),
    ),
  ],
  [
    "Update · two not updated",
    shown(
      updatedToLine(
        folder([notUpdated("code-review", null), notUpdated("tdd", "v1.0.0")]),
        { release: "v2.0.0", retry: false },
      ),
    ),
  ],
  [
    "Update · one missing · retry offered",
    shown(
      updatedToLine(
        folder([written("code-review"), missing("commit-message")]),
        {
          release: "v2.0.0",
          retry: true,
        },
      ),
    ),
  ],
  [
    "Update · mixed outcomes",
    shown(
      updatedToLine(
        folder([
          written("tdd"),
          missing("review"),
          notUpdated("code-review", "v1.1.0"),
        ]),
        { release: "v2.0.0", retry: false },
      ),
    ),
  ],
  [
    "Update · tool not detected",
    shown(updatedToLine(SKIPPED, { release: "v2.0.0", retry: true })),
  ],
  ["Held deploy · several skills", shown(heldLine(2))],
  ["Held deploy · one skill", shown(heldLine(1))],
];

describe("Written to copy", () => {
  it("renders every variant as its catalogue lists it", async () => {
    await expectCopyCatalogue(CATALOGUE);
  });
});

const level = ({ tone, details, step }: WrittenToLine) => ({
  tone,
  details: details.length,
  retry: step !== null,
});

describe("Written to line", () => {
  it("reads a clean folder as good, with no fold", () => {
    expect(
      level(
        writtenToLine(folder([written("code-review"), written("tdd")]), true),
      ),
    ).toEqual({ tone: "good", details: 0, retry: false });
  });

  it("counts a skill already at the release before the run as deployed", () => {
    expect(
      writtenToLine(
        folder([
          written("tdd"),
          { name: "code-review", state: "already-at-release" },
        ]),
        true,
      ),
    ).toEqual(
      writtenToLine(folder([written("code-review"), written("tdd")]), true),
    );
  });

  it("reads a refused skill as failed, one detail, no retry", () => {
    expect(
      level(
        writtenToLine(
          folder([
            written("commit-message"),
            {
              name: "code-review",
              state: "refused",
              reason: "local-diverged-from-tag",
            },
          ]),
          false,
        ),
      ),
    ).toEqual({ tone: "failed", details: 1, retry: false });
  });

  it("offers the retry step for missing skills only when a retry is offered", () => {
    const deviating = folder([written("code-review"), missing("tdd")]);
    expect(level(writtenToLine(deviating, true))).toEqual({
      tone: "failed",
      details: 1,
      retry: true,
    });
    expect(writtenToLine(deviating, false).step).toBeNull();
  });

  it("asks to retry several deviating skills with the same step", () => {
    expect(
      writtenToLine(folder([missing("code-review"), missing("tdd")]), true)
        .step,
    ).toBe(writtenToLine(folder([missing("tdd")]), true).step);
  });

  it("reads not updated skills as failed, one detail each", () => {
    expect(
      level(
        writtenToLine(
          folder([
            written("tdd"),
            notUpdated("code-review", "v1.1.0"),
            notUpdated("commit-message", null),
          ]),
          false,
        ),
      ),
    ).toEqual({ tone: "failed", details: 2, retry: false });
  });

  it("reads a folder nothing could confirm as unknown, with no fold", () => {
    expect(level(writtenToLine(folder([notConfirmed("tdd")]), true))).toEqual({
      tone: "unknown",
      details: 0,
      retry: false,
    });
  });

  it("reads a skill it could not confirm beside written ones as unknown", () => {
    expect(
      level(
        writtenToLine(folder([written("tdd"), notConfirmed("review")]), false),
      ),
    ).toEqual({ tone: "unknown", details: 1, retry: false });
  });

  it("reads a folder the deploy skipped as neutral, with no fold", () => {
    expect(level(writtenToLine(SKIPPED, true))).toEqual({
      tone: "neutral",
      details: 0,
      retry: false,
    });
  });
});

describe("Written to line after Update target", () => {
  const update = (retry: boolean) => ({ release: "v2.0.0", retry });

  it("reads a clean folder as good, with no fold", () => {
    expect(
      level(
        updatedToLine(
          folder([written("code-review"), written("tdd")]),
          update(false),
        ),
      ),
    ).toEqual({ tone: "good", details: 0, retry: false });
  });

  it("reads skills not updated as failed, retry only when offered", () => {
    expect(
      level(
        updatedToLine(
          folder([written("tdd"), notUpdated("code-review", "v1.1.0")]),
          update(true),
        ),
      ),
    ).toEqual({ tone: "failed", details: 1, retry: true });
    expect(
      level(
        updatedToLine(
          folder([
            notUpdated("code-review", null),
            notUpdated("tdd", "v1.0.0"),
          ]),
          update(false),
        ),
      ),
    ).toEqual({ tone: "failed", details: 2, retry: false });
  });

  it("uses Deploy's fact and detail for a missing skill", () => {
    const deviating = folder([
      written("code-review"),
      missing("commit-message"),
    ]);
    const updated = updatedToLine(deviating, update(true));
    const deployed = writtenToLine(deviating, true);
    expect(updated.fact).toBe(deployed.fact);
    expect(updated.details).toEqual(deployed.details);
    expect(updated.step).not.toBeNull();
  });

  it("reads a folder nothing could confirm as Deploy does", () => {
    expect(
      updatedToLine(folder([notConfirmed("tdd")]), update(true)).fact,
    ).toBe(writtenToLine(folder([notConfirmed("tdd")]), true).fact);
  });

  it("reads a folder the update skipped as Deploy does", () => {
    expect(updatedToLine(SKIPPED, update(true))).toEqual(
      writtenToLine(SKIPPED, true),
    );
  });
});

describe("Written to line of a held deploy", () => {
  it("reads the held folder as neutral, with no fold", () => {
    expect(level(heldLine(2))).toEqual({
      tone: "neutral",
      details: 0,
      retry: false,
    });
  });

  it("leaves out a former Claude Code folder, which no write reaches", () => {
    expect(
      folderLines(
        [
          { path: "~/.claude-work/skills", tool: "claude", detected: true },
          {
            path: "~/.claude/skills",
            tool: "claude",
            detected: false,
            former: true,
          },
        ],
        () => heldLine(2),
      ).map((line) => line.name),
    ).toEqual(["~/.claude-work/skills"]);
  });

  it("shows the undetected tool of a folder Global does not write, muted", () => {
    expect(
      folderLines(
        [{ path: "~/.agents/skills", tool: "codex", detected: false }],
        () => heldLine(2),
      ),
    ).toEqual([
      {
        key: "~/.agents/skills",
        name: "~/.agents/skills",
        muted: true,
        ...writtenToLine(SKIPPED, true),
      },
    ]);
  });
});
