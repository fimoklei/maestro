import { describe, expect, it } from "vitest";
import { forgedCommits } from "../../scripts/apm-bot-commits.mjs";

const FIXTURES_BOT = "41898282+github-actions[bot]@users.noreply.github.com";
const RENOVATE = "29139614+renovate[bot]@users.noreply.github.com";

const commit = (
  sha: string,
  author: string,
  committer: { email: string; login: string | null },
  verification: { verified: boolean; reason: string },
) => ({
  sha,
  commit: {
    author: { email: author },
    committer: { email: committer.email },
    verification,
  },
  committer: committer.login === null ? null : { login: committer.login },
});

const bots = [FIXTURES_BOT, RENOVATE];
const webFlow = { email: "noreply@github.com", login: "web-flow" };
const signed = { verified: true, reason: "valid" };

describe("forgedCommits", () => {
  it("trusts a fixture commit the CI job made through the API, signed by GitHub", () => {
    expect(
      forgedCommits(bots, [commit("a1", FIXTURES_BOT, webFlow, signed)]),
    ).toEqual([]);
  });

  it("trusts Renovate's own commit, signed by GitHub", () => {
    expect(
      forgedCommits(bots, [commit("b2", RENOVATE, webFlow, signed)]),
    ).toEqual([]);
  });

  it("leaves a commit by anyone else to Renovate, which never automerges it", () => {
    const agent = { email: "agent@example.com", login: null };
    expect(
      forgedCommits(bots, [
        commit("c3", "agent@example.com", agent, {
          verified: false,
          reason: "unsigned",
        }),
      ]),
    ).toEqual([]);
  });

  it("names an unsigned commit that claims the fixtures bot's email", () => {
    const local = { email: FIXTURES_BOT, login: "github-actions[bot]" };
    expect(
      forgedCommits(bots, [
        commit("d4", FIXTURES_BOT, local, {
          verified: false,
          reason: "unsigned",
        }),
      ]),
    ).toEqual(["d4"]);
  });

  it("names a commit that claims Renovate's email with a signature GitHub cannot verify", () => {
    expect(
      forgedCommits(bots, [
        commit("e5", RENOVATE, webFlow, { verified: false, reason: "invalid" }),
      ]),
    ).toEqual(["e5"]);
  });

  it("names a commit that claims the fixtures bot as committer only", () => {
    const local = { email: FIXTURES_BOT, login: "github-actions[bot]" };
    expect(
      forgedCommits(bots, [
        commit("f6", "agent@example.com", local, {
          verified: false,
          reason: "unsigned",
        }),
      ]),
    ).toEqual(["f6"]);
  });

  it("names a bot commit signed by someone other than GitHub", () => {
    const signer = { email: FIXTURES_BOT, login: "github-actions[bot]" };
    expect(
      forgedCommits(bots, [commit("g7", FIXTURES_BOT, signer, signed)]),
    ).toEqual(["g7"]);
  });

  it("matches the bot emails whatever their case", () => {
    expect(
      forgedCommits(bots, [
        commit("h8", FIXTURES_BOT.toUpperCase(), webFlow, {
          verified: false,
          reason: "unsigned",
        }),
      ]),
    ).toEqual(["h8"]);
  });
});
