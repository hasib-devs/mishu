import { SESSION_COOKIE, signSession } from "../../worker/auth/session.ts";
import type { createFakeD1 } from "./fake-d1.ts";

export function testEnv(fake: ReturnType<typeof createFakeD1>): Env {
  return {
    DB: fake.db,
    SESSION_SECRET: "test-secret",
    ADMIN_NAME: "Aurtho",
    VITE_NVIDIA_API_KEY: "test-key",
  } as never;
}

export async function authedRequest(url: string, init?: RequestInit): Promise<Request> {
  const token = await signSession(
    { name: "Tester", admin: false, pv: 1, exp: Date.now() + 3_600_000 },
    "test-secret",
  );
  const headers = new Headers(init?.headers);
  headers.set("Cookie", `${SESSION_COOKIE}=${token}`);
  return new Request(url, { ...init, headers, duplex: "half" } as RequestInit);
}
