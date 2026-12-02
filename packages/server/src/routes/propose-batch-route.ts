import type { Hono } from "hono";
import type { AppDeps } from "../app-deps";
import { proposeBatchErrorResponses } from "../error-responses";
import {
  PROPOSE_BATCH_BODY,
  parseBody,
  proposeBatchBodySchema,
  RESTART_REPORT_BODY,
  restartReportBodySchema,
} from "../request-bodies";

export function registerProposeBatchRoute(
  app: Hono,
  deps: Pick<AppDeps, "proposeBatch">,
) {
  app.post("/api/harness/promote/batch", async (c) => {
    const body = await parseBody(c, proposeBatchBodySchema, PROPOSE_BATCH_BODY);
    if (!body.ok) {
      return body.response;
    }
    const started = await deps.proposeBatch.start(body.data.items);
    if (!started.ok) {
      const { status } = proposeBatchErrorResponses[started.error];
      return c.json({ error: started.error }, status);
    }
    return c.json({ runId: started.runId, progress: started.progress }, 202);
  });

  app.post("/api/harness/promote/batch/restart-report", async (c) => {
    const body = await parseBody(
      c,
      restartReportBodySchema,
      RESTART_REPORT_BODY,
    );
    if (!body.ok) {
      return body.response;
    }
    return c.json(
      await deps.proposeBatch.restartReport(body.data.items, body.data.before),
    );
  });

  app.get("/api/harness/promote/batch", (c) =>
    c.json({ running: deps.proposeBatch.running() }, 200, {
      "cache-control": "no-store",
    }),
  );

  app.get("/api/harness/promote/batch/:runId", (c) => {
    const progress = deps.proposeBatch.read(c.req.param("runId"));
    if (progress === "no-such-run") {
      return c.json({ error: progress }, 404);
    }
    return c.json(progress, 200, { "cache-control": "no-store" });
  });
}
