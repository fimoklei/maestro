import type { Hono } from "hono";
import type { AppDeps } from "../app-deps";
import { countPrimitives } from "../count-primitives";
import { connectErrorResponses } from "../error-responses";
import { githubPageField } from "../github-page-response";
import { connectBodySchema, PATH_BODY, parseBody } from "../request-bodies";

type Deps = Pick<AppDeps, "inventory" | "connect">;

export function registerInventoryRoutes(app: Hono, deps: Deps) {
  app.get("/api/inventory/primitives", async (c) => {
    const result = await deps.inventory.read();
    if (!result.ok) {
      return c.json(
        { error: result.error },
        result.error === "unreadable" ? 503 : 409,
      );
    }
    return c.json({
      primitives: result.primitives,
      unreadTypes: result.unreadTypes,
    });
  });

  app.get("/api/inventory/config", async (c) => {
    const { github, ...location } = await deps.inventory.configuredLocation();
    return c.json({ ...location, ...githubPageField("github", github) });
  });

  app.post("/api/inventory/connect", async (c) => {
    const body = await parseBody(c, connectBodySchema, PATH_BODY);
    if (!body.ok) {
      return body.response;
    }

    const result = await deps.connect.connect(body.data.path, {
      localOnly: body.data.localOnly,
    });
    if (!result.ok) {
      const { status } = connectErrorResponses[result.error];
      if (result.error === "scaffoldable") {
        return c.json(
          { error: result.error, path: result.scaffoldPath },
          status,
        );
      }
      if (result.error === "destination-occupied") {
        return c.json(
          { error: result.error, path: result.occupiedPath },
          status,
        );
      }
      if (result.error === "clone-differs-from-github") {
        return c.json({ error: result.error, path: result.clonePath }, status);
      }
      return c.json({ error: result.error }, status);
    }

    return c.json({
      outcome: result.outcome,
      inventoryPath: result.inventoryPath,
      primitiveCount: await countPrimitives(deps.inventory),
    });
  });
}
