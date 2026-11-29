import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { cors } from "hono/cors";

import { runHourlyJobs, type HourlyRunResult } from "../hourly.ts";
import { pageOffset, paginated, paginationQuerySchema } from "../pagination.ts";
import { countTargets, listTargets } from "./db.ts";

export type HourlyRunner = (env: Env) => Promise<HourlyRunResult>;

// Per-isolate guard: a second click while a run is in flight is rejected.
let manualRunInFlight = false;

export function createChithiLinksApp(runJob: HourlyRunner = runHourlyJobs) {
  const app = new Hono<{ Bindings: Env }>();

  app.use(
    "*",
    cors({
      origin: "*",
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "Accept", "X-Run-Token"],
    }),
  );

  app.get(
    "/api/chithi-links",
    zValidator("query", paginationQuerySchema, (result, c) => {
      if (!result.success) {
        return c.json({ error: "Invalid request", details: result.error.issues }, 400);
      }
    }),
    async (c) => {
      const { page, limit } = c.req.valid("query");
      const [items, total] = await Promise.all([
        listTargets(c.env.DB, limit, pageOffset(page, limit)),
        countTargets(c.env.DB),
      ]);
      return c.json(paginated(items, { page, limit }, total));
    },
  );

  app.post("/api/chithi-links/run", async (c) => {
    const expected = (c.env as Env & { MANUAL_RUN_TOKEN?: string }).MANUAL_RUN_TOKEN;
    if (!expected) return c.json({ error: "manual trigger is not configured" }, 503);
    if (c.req.header("X-Run-Token") !== expected) {
      return c.json({ error: "unauthorized" }, 401);
    }
    if (manualRunInFlight) {
      return c.json({ error: "run already in progress" }, 409);
    }
    manualRunInFlight = true;
    try {
      return c.json(await runJob(c.env));
    } finally {
      manualRunInFlight = false;
    }
  });

  app.notFound((c) => c.json({ error: "Not found" }, 404));

  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "Internal server error" }, 500);
  });

  return app;
}

export const chithiLinksApp = createChithiLinksApp();
