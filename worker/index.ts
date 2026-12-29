import { handleAuth, requireSession } from "./auth/routes.ts";
import {
  CHAT_COMPLETIONS_PATH,
  NVIDIA_BASE,
  handleChatCompletions,
} from "./chat.ts";
import { chithiLinksApp } from "./chithi-links/routes.ts";
import { chithiApp } from "./chithi/routes.ts";
import { rollupAndPrune } from "./free4talk/db.ts";
import { free4talkApp } from "./free4talk/routes.ts";
import { runHalfHourlyJobs, runHourlyJobs } from "./hourly.ts";
import { CORS_HEADERS, jsonError } from "./http.ts";
import { handleSchedule } from "./schedule-route.ts";
import { CRON_DAILY, CRON_HALF_HOURLY, CRON_HOURLY } from "./schedule.ts";
import {
  handleAddMessage,
  handleCreateThread,
  handleDeleteThread,
  handleGetThread,
  handleListThreads,
  handleSaveMessages,
} from "./threads.ts";

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      if (
        url.pathname === "/api/chithis" ||
        url.pathname.startsWith("/api/chithis/") ||
        url.pathname === "/api/free4talk" ||
        url.pathname.startsWith("/api/free4talk/") ||
        url.pathname === "/api/chithi-links" ||
        url.pathname.startsWith("/api/chithi-links/")
      ) {
        if (
          url.pathname === "/api/chithi-links" ||
          url.pathname.startsWith("/api/chithi-links/")
        ) {
          return chithiLinksApp.fetch(request, env, ctx);
        }
        if (
          url.pathname === "/api/free4talk" ||
          url.pathname.startsWith("/api/free4talk/")
        ) {
          return free4talkApp.fetch(request, env, ctx);
        }
        return chithiApp.fetch(request, env, ctx);
      }
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // Auth endpoints are public; every other API route needs a valid session.
    if (url.pathname.startsWith("/api/auth/")) {
      return handleAuth(request, env);
    }
    if (url.pathname.startsWith("/api/")) {
      const session = await requireSession(request, env);
      if (!session) return jsonError("Unauthorized", 401);
    }

    if (
      url.pathname === "/api/chithis" ||
      url.pathname.startsWith("/api/chithis/")
    ) {
      return chithiApp.fetch(request, env, ctx);
    }

    if (
      url.pathname === "/api/free4talk" ||
      url.pathname.startsWith("/api/free4talk/")
    ) {
      return free4talkApp.fetch(request, env, ctx);
    }

    if (
      url.pathname === "/api/chithi-links" ||
      url.pathname.startsWith("/api/chithi-links/")
    ) {
      return chithiLinksApp.fetch(request, env, ctx);
    }

    if (url.pathname === "/api/schedule" && request.method === "GET") {
      return handleSchedule();
    }

    // Thread management API
    if (url.pathname === "/api/threads" && request.method === "GET") {
      return handleListThreads(env);
    }
    if (url.pathname === "/api/threads" && request.method === "POST") {
      return handleCreateThread(request, env);
    }
    if (
      url.pathname.match(/^\/api\/threads\/[^/]+$/) &&
      request.method === "GET"
    ) {
      const threadId = url.pathname.split("/").pop()!;
      return handleGetThread(threadId, env);
    }
    if (
      url.pathname.match(/^\/api\/threads\/[^/]+$/) &&
      request.method === "DELETE"
    ) {
      const threadId = url.pathname.split("/").pop()!;
      return handleDeleteThread(threadId, env);
    }
    if (
      url.pathname.match(/^\/api\/threads\/[^/]+\/messages$/) &&
      request.method === "POST"
    ) {
      const threadId = url.pathname.split("/")[3];
      return handleAddMessage(threadId, request, env);
    }

    if (
      url.pathname.match(/^\/api\/threads\/[^/]+\/messages$/) &&
      request.method === "PUT"
    ) {
      const threadId = url.pathname.split("/")[3];
      return handleSaveMessages(threadId, request, env);
    }

    if (url.pathname === CHAT_COMPLETIONS_PATH && request.method === "POST") {
      return handleChatCompletions(request, env);
    }

    // Preserve the legacy proxy behaviour for any other /api/* routes.
    if (url.pathname.startsWith("/api/")) {
      const upstreamUrl =
        NVIDIA_BASE + url.pathname.replace(/^\/api/, "/v1") + url.search;
      const upstreamHeaders = new Headers(request.headers);
      upstreamHeaders.delete("cookie");
      upstreamHeaders.delete("authorization");
      const upstream = await fetch(upstreamUrl, {
        method: request.method,
        headers: upstreamHeaders,
        body:
          request.method === "GET" || request.method === "HEAD"
            ? undefined
            : request.body,
      });
      const responseHeaders = new Headers(upstream.headers);
      for (const [k, v] of Object.entries(CORS_HEADERS))
        responseHeaders.set(k, v);
      return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
      });
    }

    return new Response(null, { status: 404 });
  },
  async scheduled(
    controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    // Half-hourly jobs are run every 30 minutes, including the hourly jobs.
    if (controller.cron === CRON_HALF_HOURLY) {
      ctx.waitUntil(
        runHalfHourlyJobs(env).then((result) => {
          console.log("half-hourly: visitUser", result.visitUser);
        }),
      );
      return;
    }

    // Hourly jobs are run every hour, including the half-hourly jobs.
    if (controller.cron === CRON_HOURLY) {
      ctx.waitUntil(
        runHourlyJobs(env).then((result) => {
          console.log("hourly: chithi", result.chithi);
          console.log("hourly: scrape", result.scrape);
          console.log("hourly: links", result.links);
        }),
      );
      return;
    }

    // Daily jobs are run once a day, including the hourly and half-hourly jobs.
    if (controller.cron === CRON_DAILY) {
      const yesterdayUtcDate = new Date(Date.now() - 86_400_000)
        .toISOString()
        .slice(0, 10);
      ctx.waitUntil(
        rollupAndPrune(env.DB, yesterdayUtcDate).catch((err) => {
          console.error("free4talk: rollup failed", err);
        }),
      );
      return;
    }
    console.warn("scheduled: unhandled cron", controller.cron);
  },
} satisfies ExportedHandler<Env>;
