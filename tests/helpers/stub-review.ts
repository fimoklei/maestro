import type {
  HarnessReviewPort,
  HarnessReviewRead,
  NewReviewRequest,
  ReviewWriteOutcome,
  ViewerRead,
} from "@maestro/core";

// GitHub's answers are set by the test, not a live account (#827).
export type StubReview = HarnessReviewPort & {
  /** What the next read answers. */
  answer: (read: HarnessReviewRead) => void;
  /** Who the next sign-in read names. `fimoklei` by default. */
  answerViewer: (viewer: ViewerRead) => void;
  /** What the next write answers. Success by default. */
  answerWrite: (outcome: ReviewWriteOutcome) => void;
  /** Each origin the port was asked about, in order. */
  readonly asked: string[];
  /** Every write the port was asked to make, in order. */
  readonly created: NewReviewRequest[];
  readonly reopened: number[];
  readonly closed: number[];
  readonly edited: { number: number; title: string }[];
};

const EMPTY: HarnessReviewRead = { outcome: "read", requests: [] };

export const stubReview = (initial: HarnessReviewRead = EMPTY): StubReview => {
  let current = initial;
  let write: ReviewWriteOutcome = { ok: true };
  let viewer: ViewerRead = { outcome: "read", login: "fimoklei" };
  const asked: string[] = [];
  const created: NewReviewRequest[] = [];
  const reopened: number[] = [];
  const closed: number[] = [];
  const edited: { number: number; title: string }[] = [];
  return {
    asked,
    created,
    reopened,
    closed,
    edited,
    answer: (read) => {
      current = read;
    },
    answerViewer: (read) => {
      viewer = read;
    },
    answerWrite: (outcome) => {
      write = outcome;
    },
    readReviews: async (origin, branches) => {
      asked.push(origin.ownerRepo);
      return current.outcome === "read"
        ? {
            ...current,
            requests: current.requests.filter((request) =>
              branches.includes(request.headBranch),
            ),
          }
        : current;
    },
    readViewer: async () => viewer,
    // Numbers each opened request from 101 up, in the order it was asked.
    createRequest: async (origin, request) => {
      created.push(request);
      if (!write.ok) {
        return write;
      }
      const number = 100 + created.length;
      return {
        ok: true,
        number,
        url: `https://github.com/${origin.ownerRepo}/pull/${number}`,
      };
    },
    reopenRequest: async (_origin, number) => {
      reopened.push(number);
      return write;
    },
    closeRequest: async (_origin, number) => {
      closed.push(number);
      return write;
    },
    editRequest: async (_origin, number, { title }) => {
      edited.push({ number, title });
      return write;
    },
  };
};

// No gh capability at all, so a stage degrades instead of failing a read.
export const unavailableHarnessReview = (): HarnessReviewPort => ({
  readReviews: async () => ({ outcome: "unavailable", reason: "no-gh" }),
  readViewer: async () => ({ outcome: "unavailable" }),
  createRequest: async () => ({ ok: false, error: "unavailable" }),
  reopenRequest: async () => ({ ok: false, error: "unavailable" }),
  closeRequest: async () => ({ ok: false, error: "unavailable" }),
  editRequest: async () => ({ ok: false, error: "unavailable" }),
});
