export const SESSION_COOKIE = "mishu_session";
export const SESSION_MAX_AGE = 604800;

export type SessionPayload = {
  name: string;
  admin: boolean;
  pv: number;
  exp: number;
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function signature(body: string, secret: string): Promise<string> {
  const key = await signingKey(secret);
  const bytes = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return toHex(new Uint8Array(bytes));
}

function isPayload(value: unknown): value is SessionPayload {
  if (typeof value !== "object" || value === null) return false;
  const payload = value as Record<string, unknown>;
  return (
    typeof payload.name === "string" &&
    typeof payload.admin === "boolean" &&
    typeof payload.pv === "number" &&
    typeof payload.exp === "number"
  );
}

export async function signSession(payload: SessionPayload, secret: string): Promise<string> {
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  return `${body}.${await signature(body, secret)}`;
}

export async function verifySession(token: string, secret: string): Promise<SessionPayload | null> {
  const [body, supplied] = token.split(".");
  if (!body || !supplied) return null;

  const expected = await signature(body, secret);
  if (supplied.length !== expected.length) return null;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= supplied.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  if (difference !== 0) return null;

  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(fromBase64Url(body)));
    if (!isPayload(parsed) || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function sessionFromRequest(
  request: Request,
  secret: string,
): Promise<SessionPayload | null> {
  const cookie = request.headers.get("Cookie");
  if (!cookie) return null;
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) {
      try {
        return await verifySession(rest.join("="), secret);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function sessionCookie(
  payload: SessionPayload,
  secret: string,
  secure: boolean,
): Promise<string> {
  const token = await signSession(payload, secret);
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    `Max-Age=${SESSION_MAX_AGE}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function getSessionSecret(env: Env): string {
  const secret = (env as Env & { SESSION_SECRET?: string }).SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  return secret;
}
