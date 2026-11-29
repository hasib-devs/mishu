import { CORS_HEADERS, jsonError } from "../http.ts";
import { getPinState, hashPin, setPin } from "./pin.ts";
import type { PinState } from "./pin.ts";
import {
  getSessionSecret,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  sessionCookie,
  sessionFromRequest,
} from "./session.ts";
import type { SessionPayload } from "./session.ts";

export type AuthSessionResponse = { name: string; admin: boolean };

function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS, ...extraHeaders },
  });
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

function validPin(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}$/.test(value);
}

export async function requireSession(request: Request, env: Env): Promise<SessionPayload | null> {
  const payload = await sessionFromRequest(request, getSessionSecret(env));
  if (!payload) return null;
  const state = await getPinState(env.DB);
  return payload.pv === state.version ? payload : null;
}

export async function handleAuth(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === "/api/auth/login" && request.method === "POST") {
    const body = await readBody(request);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const pin = body?.pin;
    if (name.length < 1 || name.length > 40 || !validPin(pin)) {
      return jsonError("Name and a 4-digit PIN are required", 400);
    }

    const state: PinState = await getPinState(env.DB);
    if ((await hashPin(pin)) !== state.hash) return jsonError("Invalid PIN", 401);

    const admin = name === env.ADMIN_NAME;
    const payload: SessionPayload = {
      name,
      admin,
      pv: state.version,
      exp: Date.now() + SESSION_MAX_AGE * 1000,
    };
    const cookie = await sessionCookie(payload, getSessionSecret(env), url.protocol === "https:");
    return json({ name, admin } satisfies AuthSessionResponse, 200, { "Set-Cookie": cookie });
  }

  if (path === "/api/auth/session" && request.method === "GET") {
    const payload = await requireSession(request, env);
    if (!payload) return jsonError("Unauthorized", 401);
    return json({ name: payload.name, admin: payload.admin } satisfies AuthSessionResponse);
  }

  if (path === "/api/auth/change-pin" && request.method === "POST") {
    const payload = await requireSession(request, env);
    if (!payload) return jsonError("Unauthorized", 401);
    if (!payload.admin) return jsonError("Admin access required", 403);

    const body = await readBody(request);
    if (!body || !validPin(body.currentPin) || !validPin(body.newPin)) {
      return jsonError("Current PIN and a new 4-digit PIN are required", 400);
    }
    const state = await getPinState(env.DB);
    if ((await hashPin(body.currentPin)) !== state.hash) return jsonError("Invalid PIN", 401);

    const version = state.version + 1;
    await setPin(env.DB, await hashPin(body.newPin), version);
    const renewed: SessionPayload = { ...payload, pv: version };
    const cookie = await sessionCookie(renewed, getSessionSecret(env), url.protocol === "https:");
    return json({ success: true }, 200, { "Set-Cookie": cookie });
  }

  if (path === "/api/auth/logout" && request.method === "POST") {
    return new Response(null, {
      status: 204,
      headers: {
        ...CORS_HEADERS,
        "Set-Cookie": `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
      },
    });
  }

  return jsonError("Not found", 404);
}
