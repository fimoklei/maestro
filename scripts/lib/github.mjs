import { execFileSync } from "node:child_process";

export const REPO = "repos/{owner}/{repo}";

const reasonOf = ({ code, status, stderr }) => {
  const refused = String(stderr ?? "").match(/\(HTTP (\d{3})\)/)?.[1];
  if (refused !== undefined) return `GitHub answered HTTP ${refused}`;
  return Number.isInteger(status)
    ? `gh failed with exit code ${status}`
    : `gh gave no answer (${code})`;
};

export const gh = (args, input = "") => {
  try {
    return execFileSync("gh", args, {
      encoding: "utf8",
      input,
      maxBuffer: 64 * 1024 * 1024,
      stdio: "pipe",
    });
  } catch (error) {
    throw new Error(reasonOf(error));
  }
};

export const ghJson = (args) => {
  const answer = gh(args);
  try {
    return JSON.parse(answer);
  } catch {
    throw new Error("GitHub's answer is not JSON");
  }
};

export const readGitHub = async (path) => ghJson(["api", path]);
