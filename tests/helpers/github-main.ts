type Step = { name: string; conclusion: string | null };
type Part = {
  status: string;
  conclusion: string | null;
  steps: Step[];
  titles?: string[];
  ranInAttempt?: number;
};

export const passed: Part = {
  status: "completed",
  conclusion: "success",
  steps: [
    { name: "Run ./.github/actions/setup", conclusion: "success" },
    { name: "Test", conclusion: "success" },
  ],
};
export const failedTest = (...titles: string[]): Part => ({
  status: "completed",
  conclusion: "failure",
  steps: [
    { name: "Run ./.github/actions/setup", conclusion: "success" },
    { name: "Test", conclusion: "failure" },
  ],
  titles,
});
export const copiedFromAttempt = (attempt: number, part: Part): Part => ({
  ...part,
  titles: [],
  ranInAttempt: attempt,
});
export const noMachine: Part = {
  status: "completed",
  conclusion: "cancelled",
  steps: [],
};
export const failedInstall: Part = {
  status: "completed",
  conclusion: "failure",
  steps: [
    { name: "Run ./.github/actions/setup", conclusion: "failure" },
    { name: "Test", conclusion: "skipped" },
  ],
};
export const waiting: Part = { status: "queued", conclusion: null, steps: [] };

export const SHARED_SUITE = "full-suite.yml";
export const WINDOWS_SUITE = "windows-suite.yml";
export const MACOS_SUITE = "macos-suite.yml";

type Attempt = Record<string, Part>;
type Run = {
  id: number;
  commit: string;
  attempts: Attempt[];
  hour: number;
  workflow: string;
};

const runOf =
  (workflow: string) =>
  (id: number, commit: string, ...attempts: Attempt[]): Run => ({
    id,
    commit,
    attempts,
    hour: id,
    workflow,
  });

export const run = runOf(SHARED_SUITE);
export const windowsRun = runOf(WINDOWS_SUITE);
export const macosRun = runOf(MACOS_SUITE);

type Pull = { number: number; commit: string; merged?: boolean };

type Main = {
  runs: Run[];
  commits?: string[];
  pulls?: Pull[];
  workflows?: string[];
};

const day = (hour: number) =>
  new Date(Date.UTC(2026, 11, 27) + hour * 3_600_000).toISOString();

const page = <Item>(items: Item[], query: URLSearchParams) => {
  const size = Number(query.get("per_page") ?? 30);
  const start = (Number(query.get("page") ?? 1) - 1) * size;
  return items.slice(start, start + size);
};

const jobId = (runId: number, attempt: number, index: number) =>
  runId * 10_000 + attempt * 1_000 + index;

export function githubMain({
  runs,
  commits = [],
  pulls = [],
  workflows = [SHARED_SUITE, WINDOWS_SUITE, MACOS_SUITE],
}: Main) {
  const listedJobs = (id: number, attempt: number) =>
    Object.entries(
      runs.find((each) => each.id === id)?.attempts[attempt - 1] ?? {},
    ).map(([name, part], index) => ({
      id: jobId(id, attempt, index),
      name,
      status: part.status,
      conclusion: part.conclusion,
      started_at: day(id + (part.ranInAttempt ?? attempt) / 60),
      steps: part.steps,
    }));
  const runAnswer = ({ id, commit, attempts, hour }: Run) => {
    const parts = Object.values(attempts.at(-1) ?? {});
    const open = parts.some(({ status }) => status !== "completed");
    return {
      id,
      head_sha: commit,
      run_attempt: attempts.length,
      status: open ? "in_progress" : "completed",
      created_at: day(hour),
    };
  };
  const listedRuns = (file: string | undefined) =>
    runs
      .filter(({ workflow }) => workflow === file)
      .sort((a, b) => b.hour - a.hour)
      .map(runAnswer);
  const annotations = (id: number) => {
    const [runId, attempt, index] = [
      Math.floor(id / 10_000),
      Math.floor((id % 10_000) / 1_000),
      id % 1_000,
    ];
    const parts = Object.values(
      runs.find((each) => each.id === runId)?.attempts[attempt - 1] ?? {},
    );
    return [
      { annotation_level: "warning", title: "Failed to save a cache" },
      { annotation_level: "failure", title: "" },
      ...(parts[index]?.titles ?? []).map((title) => ({
        annotation_level: "failure",
        title,
      })),
    ];
  };

  return async (path: string): Promise<unknown> => {
    const url = new URL(path, "https://api.github.com/");
    const query = url.searchParams;
    const jobs = url.pathname.match(/runs\/(\d+)\/attempts\/(\d+)\/jobs$/);
    const notes = url.pathname.match(/check-runs\/(\d+)\/annotations$/);
    const since = url.pathname.match(/compare\/(.+)\.\.\.(.+)$/);
    if (jobs) {
      const all = listedJobs(Number(jobs[1]), Number(jobs[2]));
      return { total_count: all.length, jobs: page(all, query) };
    }
    const single = runs.find(({ id }) =>
      url.pathname.endsWith(`/actions/runs/${id}`),
    );
    if (single) return runAnswer(single);
    if (notes) return page(annotations(Number(notes[1])), query);
    if (since) {
      const base = commits.indexOf(since[1] ?? "");
      const end = since[2] === "main" ? -1 : commits.indexOf(since[2] ?? "");
      const later = commits
        .slice(base + 1, end === -1 ? undefined : end + 1)
        .map((sha) => ({ sha }));
      return {
        total_commits: later.length,
        base_commit: { commit: { committer: { date: day(base) } } },
        commits: page(later, query),
      };
    }
    if (url.pathname.endsWith("/pulls"))
      return page(
        pulls
          .map(({ number, commit, merged = true }) => ({
            number,
            merged_at: merged ? day(commits.indexOf(commit)) : null,
            merge_commit_sha: commit,
            updated_at: day(commits.indexOf(commit)),
          }))
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
        query,
      );
    const suite = url.pathname.match(/workflows\/([^/]+)\/runs$/)?.[1];
    if (suite !== undefined) {
      if (!workflows.includes(suite)) throw new Error("HTTP 404");
      const all = listedRuns(suite);
      return { total_count: all.length, workflow_runs: page(all, query) };
    }
    if (url.pathname.endsWith("/actions/workflows"))
      return {
        total_count: workflows.length,
        workflows: page(
          workflows.map((file) => ({ path: `.github/workflows/${file}` })),
          query,
        ),
      };
    throw new Error(`no answer for ${path}`);
  };
}
