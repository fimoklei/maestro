import { parseGitOrigin } from "../deploy/git-origin";

export type ConnectInputError = "not-a-github-url" | "url-carries-credentials";

export type GitHubAddress = { url: string; owner: string; repository: string };

export type ConnectInputRoute =
  | { ok: true; kind: "path" }
  | ({ ok: true; kind: "url" } & GitHubAddress)
  | { ok: false; error: ConnectInputError };

const scpLike = /^[^/\s@]+@[^/\s:]+:/;

const plainOwner = /^[a-z\d][a-z\d_-]*$/i;
const plainRepository = /^(?!\.+$)[a-z\d._-]+$/i;

const reservedOnWindows = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

const isFolderNameOn = (platform: NodeJS.Platform, name: string): boolean =>
  platform !== "win32" || !(name.endsWith(".") || reservedOnWindows.test(name));

const looksRemote = (input: string): boolean =>
  input.includes("://") || scpLike.test(input);

const carriesCredentials = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return parsed.username !== "" || parsed.password !== "";
  } catch {
    return false;
  }
};

export const classifyConnectInput = (
  input: string,
  platform: NodeJS.Platform,
): ConnectInputRoute => {
  const trimmed = input.trim();
  if (!looksRemote(trimmed)) {
    return { ok: true, kind: "path" };
  }
  if (trimmed.includes("://") && carriesCredentials(trimmed)) {
    return { ok: false, error: "url-carries-credentials" };
  }
  const origin = parseGitOrigin(trimmed);
  const [owner = "", repository = ""] = origin?.ownerRepo.split("/") ?? [];
  if (
    trimmed.includes("\\") ||
    !plainOwner.test(owner) ||
    !plainRepository.test(repository) ||
    repository.toLowerCase() === ".git" ||
    !isFolderNameOn(platform, owner) ||
    !isFolderNameOn(platform, repository)
  ) {
    return { ok: false, error: "not-a-github-url" };
  }
  return { ok: true, kind: "url", url: trimmed, owner, repository };
};
