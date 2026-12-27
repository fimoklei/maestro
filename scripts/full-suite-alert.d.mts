export const MARKER: string;

type FailedJob = { name: string; cause: string };

export function failedJobs(
  jobs: {
    id: number;
    name: string;
    conclusion: string | null;
    steps: { name: string; conclusion: string | null }[];
  }[],
  messagesOf: (jobId: number) => string[],
): FailedJob[];

export function alertBody(run: {
  failed: FailedJob[];
  sha: string;
  runUrl: string;
}): string;

export function ownAlert(listed: unknown): number | null;
