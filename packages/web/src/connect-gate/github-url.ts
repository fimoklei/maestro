const GITHUB_URL = /^(?:(?:https|ssh):\/\/|[^/\s@]+@)github\.com[:/]/i;

export const isGitHubUrl = (input: string): boolean =>
  GITHUB_URL.test(input.trim());
