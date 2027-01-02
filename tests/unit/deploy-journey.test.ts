import type { DeployTarget, WriteReport } from "@maestro/core";
import { describe, expect, it } from "vitest";
import { deployOne } from "../helpers/deploy-one";
import { deployWorld } from "../helpers/deploy-world";
import { homesWith } from "../helpers/homes";

const HOMES = homesWith({
  macos: {
    typedRepo: "/Users/me/project/",
    moved: "/Volumes/work/claude",
    movedForm: "/Volumes/work/claude",
  },
  windows: {
    typedRepo: "c:\\Users\\me\\project\\",
    moved: "d:\\work\\claude\\",
    movedForm: "D:/work/claude",
  },
});

const PLACES = HOMES.flatMap(
  ({ system, platform, env, home, native, typedRepo, ...folders }) => {
    const repo = `${home}/project`;
    const base = { platform, home: env.HOME, repo };
    const global: DeployTarget = { kind: "global" };
    return [
      {
        ...base,
        place: `a Repository, with ${system}`,
        target: { kind: "repo", repoPath: repo } satisfies DeployTarget,
        claudeConfigDir: undefined,
        copies: [`${repo}/.claude/skills`, `${repo}/.agents/skills`],
        named: [null, null],
      },
      {
        ...base,
        place: `a Repository typed in another form, with ${system}`,
        target: { kind: "repo", repoPath: typedRepo } satisfies DeployTarget,
        claudeConfigDir: undefined,
        copies: [`${repo}/.claude/skills`, `${repo}/.agents/skills`],
        named: [null, null],
      },
      {
        ...base,
        place: `Global, with ${system}`,
        target: global,
        claudeConfigDir: undefined,
        copies: [`${home}/.claude/skills`, `${home}/.agents/skills`],
        named: ["~/.claude/skills", "~/.agents/skills"],
      },
      {
        ...base,
        place: `Global, with ${system} and the Claude folder moved outside it`,
        target: global,
        claudeConfigDir: folders.moved,
        copies: [`${folders.movedForm}/skills`, `${home}/.agents/skills`],
        named: [`${folders.movedForm}/skills`, "~/.agents/skills"],
      },
      {
        ...base,
        place: `Global, with ${system} and the Claude folder moved inside it`,
        target: global,
        claudeConfigDir: native(`${home}/.claude-work`),
        copies: [`${home}/.claude-work/skills`, `${home}/.agents/skills`],
        named: ["~/.claude-work/skills", "~/.agents/skills"],
      },
    ];
  },
);

const RELEASED = "v0.5.1";
const NEWER = "v0.6.0";
const EDITED = "# edited\n";

const manifest = (name: string) =>
  `---\nname: ${name}\ndescription: ${name} skill\n---\n`;

const reportOf = async (response: Response) =>
  ((await response.json()) as { report: WriteReport }).report.places.map(
    (place) => place.path,
  );

describe.each(PLACES)("on $place", (at) => {
  const { target, copies } = at;

  const world = async () => {
    const w = deployWorld({
      released: ["tdd", "review"],
      platform: at.platform,
      home: at.home,
      ...(at.claudeConfigDir === undefined
        ? {}
        : { claudeConfigDir: at.claudeConfigDir }),
    });
    w.answers.releasedFiles = "as-installed";
    await w.register(at.repo);

    const deploy = (extra: { confirmedCopyReceipt?: string } = {}) =>
      deployOne(w, { name: "tdd", target, ...extra });
    const retry = () => w.post("/api/deploy/retry", { target });
    const state = async () => {
      const response = await w.app.request(
        target.kind === "repo"
          ? `/api/deploy-state?repo=${encodeURIComponent(target.repoPath)}`
          : "/api/deploy-state/global",
      );
      const { primitives, pendingOperation } = (await response.json()) as {
        primitives: { name: string; version: string; copy?: string }[];
        pendingOperation?: { kind: string; release: string };
      };
      return {
        skills: primitives.map(({ name, version, copy }) =>
          [name, version, copy].filter(Boolean).join(" "),
        ),
        unfinished: pendingOperation?.kind,
      };
    };
    const release = () => {
      w.harness.tags = [
        ...(w.harness.tags ?? []),
        {
          name: NEWER,
          commit: w.harness.commit("newer", {
            tdd: `${manifest("tdd")}more\n`,
          }),
        },
      ];
    };
    const update = async () => {
      const priced = await w.post("/api/deploy/update/preflight", { target });
      const { preview } = (await priced.json()) as {
        preview: { token: string };
      };
      return w.post("/api/deploy/update", { target, token: preview.token });
    };
    const remove = async () => {
      const input = { type: "skill", name: "tdd", target };
      const checked = await w.post("/api/deploy/remove/preflight", input);
      const { receipt } = (await checked.json()) as { receipt: string };
      return w.post("/api/deploy/remove", {
        ...input,
        confirmedRemovalReceipt: receipt,
      });
    };
    const skillFiles = () =>
      w.disk.filePaths().filter((path) => path.endsWith("/tdd/SKILL.md"));
    return { ...w, deploy, retry, state, release, update, remove, skillFiles };
  };

  const targetInForm =
    target.kind === "repo" ? { kind: "repo", repoPath: at.repo } : target;
  const everyCopy = copies.map((folder) => `${folder}/tdd/SKILL.md`).sort();

  it("deploys a skill into both tools and reads it back", async () => {
    const w = await world();

    const { body, refused } = await w.deploy();

    expect(refused).toBeNull();
    expect(body.report?.places.map((place) => place.path)).toEqual(at.named);
    expect(w.skillFiles()).toEqual(everyCopy);
    expect(await w.state()).toEqual({ skills: [`tdd ${RELEASED}`] });
    expect(w.installs[0]?.target).toEqual(targetInForm);
  });

  it("resets an edited copy when the operator deploys again", async () => {
    const w = await world();
    await w.deploy();
    const [edited = ""] = everyCopy;
    w.disk.write(edited, EDITED);
    expect(await w.state()).toEqual({
      skills: [`tdd ${RELEASED} local-edits`],
    });

    const { refused, body } = await w.deploy();
    expect(refused?.error).toBe("deployed-diverged-from-lock");
    const again = await w.deploy({
      confirmedCopyReceipt: body.attention[0]?.copyReceipt,
    });

    expect(again.refused).toBeNull();
    expect(w.disk.read(edited)?.toString()).toBe(manifest("tdd"));
    expect(w.skillFiles()).toEqual(everyCopy);
    expect(await w.state()).toEqual({ skills: [`tdd ${RELEASED}`] });
  });

  it("leaves a hand-made skill folder alone and names it", async () => {
    const w = await world();
    const [made = ""] = everyCopy;
    w.disk.write(made, EDITED);

    expect((await w.deploy()).refused).toEqual({
      error: "hand-made-skill-folder",
      handMade: [made.replace("/SKILL.md", "")],
    });

    expect(w.disk.read(made)?.toString()).toBe(EDITED);
  });

  it("updates to a newer release", async () => {
    const w = await world();
    await w.deploy();
    w.release();

    const response = await w.update();

    expect(response.status).toBe(200);
    expect(await reportOf(response)).toEqual(at.named);
    expect(w.skillFiles()).toEqual(everyCopy);
    expect(await w.state()).toEqual({ skills: [`tdd ${NEWER}`] });
    expect(w.installs.at(-1)?.target).toEqual(targetInForm);
  });

  it("removes the last skill from both tools", async () => {
    const w = await world();
    await w.deploy();

    expect((await w.remove()).status).toBe(200);

    expect(w.uninstalls[0]?.target).toEqual(targetInForm);
    expect(w.skillFiles()).toEqual([]);
    expect(await w.state()).toEqual({ skills: [] });
  });

  it("removes a skill in a bulk run and names the target in one form", async () => {
    const w = await world();
    await w.deploy();
    const checked = await w.post("/api/deploy/remove/preflight", {
      type: "skill",
      name: "tdd",
      target,
    });
    const { receipt } = (await checked.json()) as { receipt: string };

    const response = await w.post("/api/deploy/remove/bulk", {
      name: "tdd",
      targets: [
        { target, confirmedRemovalReceipt: receipt },
        { target, refused: "repo-not-registered" },
      ],
    });

    expect(await response.json()).toMatchObject({
      removed: [{ target: targetInForm }],
      refused: [{ target: targetInForm }],
      failed: [],
    });
    expect(w.skillFiles()).toEqual([]);
  });

  it("retries a deploy that failed", async () => {
    const w = await world();
    w.answers.installRefusal = { ok: false, reason: "failed" };
    expect((await w.deploy()).refused).toEqual({ error: "deploy-failed" });
    expect(await w.state()).toEqual({ skills: [], unfinished: "deploy" });
    w.answers.installRefusal = null;

    expect((await w.retry()).status).toBe(200);
    expect(w.installs.at(-1)?.target).toEqual(targetInForm);

    expect(w.skillFiles()).toEqual(everyCopy);
    expect(await w.state()).toEqual({ skills: [`tdd ${RELEASED}`] });
  });

  it("retries an update that failed", async () => {
    const w = await world();
    await w.deploy();
    w.release();
    w.answers.installRefusal = { ok: false, reason: "failed" };
    expect((await w.update()).status).toBe(502);
    expect(await w.state()).toEqual({
      skills: [`tdd ${RELEASED}`],
      unfinished: "update",
    });
    w.answers.installRefusal = null;

    expect((await w.retry()).status).toBe(200);
    expect(w.installs.at(-1)?.target).toEqual(targetInForm);

    expect(w.skillFiles()).toEqual(everyCopy);
    expect(await w.state()).toEqual({ skills: [`tdd ${NEWER}`] });
  });

  it("retries a removal that failed", async () => {
    const w = await world();
    await w.deploy();
    w.answers.uninstallAnswer = () => "unproven";
    expect((await w.remove()).status).toBe(502);
    expect(await w.state()).toMatchObject({ unfinished: "remove" });
    w.answers.uninstallAnswer = () => "removed";

    expect((await w.retry()).status).toBe(200);
    expect(w.uninstalls.at(-1)?.target).toEqual(targetInForm);

    expect(w.skillFiles()).toEqual([]);
    expect(await w.state()).toEqual({ skills: [] });
  });
});
