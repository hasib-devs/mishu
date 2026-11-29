import assert from "node:assert/strict";
import test from "node:test";

import worker from "../worker/index.ts";
import { createFakeD1 } from "./support/fake-d1.ts";

const base = "https://example.test";
const defaultPin = "1234";

function envFor(fake: ReturnType<typeof createFakeD1>) {
  return {
    DB: fake.db,
    SESSION_SECRET: "test-secret",
    ADMIN_NAME: "Aurtho",
    VITE_NVIDIA_API_KEY: "test-key",
  } as never;
}

function request(path: string, options: { method?: string; body?: object; cookie?: string } = {}) {
  const headers: Record<string, string> = {};
  if (options.body) headers["Content-Type"] = "application/json";
  if (options.cookie) headers.Cookie = options.cookie;
  return new Request(`${base}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    duplex: "half",
  } as RequestInit);
}

function cookieOf(response: Response): string {
  return (response.headers.get("set-cookie") ?? "").split(";")[0];
}

test("login rejects a wrong PIN without issuing a session", async () => {
  const fake = createFakeD1({ threads: [], messages: [] });
  const response = await worker.fetch(
    request("/api/auth/login", { method: "POST", body: { name: "Tester", pin: "0000" } }),
    envFor(fake),
  );

  assert.equal(response.status, 401);
  assert.equal(response.headers.get("set-cookie"), null);
});

test("admin login trims the name, issues a cookie, and the session endpoint reads it", async () => {
  const fake = createFakeD1({ threads: [], messages: [] });
  const login = await worker.fetch(
    request("/api/auth/login", {
      method: "POST",
      body: { name: "  Aurtho  ", pin: defaultPin },
    }),
    envFor(fake),
  );

  assert.equal(login.status, 200);
  assert.deepEqual(await login.json(), { name: "Aurtho", admin: true });
  const cookie = cookieOf(login);
  assert.ok(cookie.startsWith("mishu_session="));

  const session = await worker.fetch(request("/api/auth/session", { cookie }), envFor(fake));
  assert.equal(session.status, 200);
  assert.deepEqual(await session.json(), { name: "Aurtho", admin: true });
});

test("a near-miss admin name is not an admin", async () => {
  const fake = createFakeD1({ threads: [], messages: [] });
  const login = await worker.fetch(
    request("/api/auth/login", { method: "POST", body: { name: "aurtho", pin: defaultPin } }),
    envFor(fake),
  );

  assert.equal(login.status, 200);
  assert.deepEqual(await login.json(), { name: "aurtho", admin: false });
});

test("change-pin requires an admin session and the current PIN", async () => {
  const fake = createFakeD1({ threads: [], messages: [] });
  const normal = await worker.fetch(
    request("/api/auth/login", { method: "POST", body: { name: "Tester", pin: defaultPin } }),
    envFor(fake),
  );
  const normalCookie = cookieOf(normal);
  const denied = await worker.fetch(
    request("/api/auth/change-pin", {
      method: "POST",
      cookie: normalCookie,
      body: { currentPin: defaultPin, newPin: "5678" },
    }),
    envFor(fake),
  );
  assert.equal(denied.status, 403);

  const admin = await worker.fetch(
    request("/api/auth/login", { method: "POST", body: { name: "Aurtho", pin: defaultPin } }),
    envFor(fake),
  );
  const wrongCurrent = await worker.fetch(
    request("/api/auth/change-pin", {
      method: "POST",
      cookie: cookieOf(admin),
      body: { currentPin: "9999", newPin: "5678" },
    }),
    envFor(fake),
  );
  assert.equal(wrongCurrent.status, 401);
});

test("changing the PIN invalidates old sessions and accepts the new PIN", async () => {
  const fake = createFakeD1({ threads: [], messages: [] });
  const admin = await worker.fetch(
    request("/api/auth/login", { method: "POST", body: { name: "Aurtho", pin: defaultPin } }),
    envFor(fake),
  );
  const oldCookie = cookieOf(admin);
  const changed = await worker.fetch(
    request("/api/auth/change-pin", {
      method: "POST",
      cookie: oldCookie,
      body: { currentPin: defaultPin, newPin: "5678" },
    }),
    envFor(fake),
  );
  assert.equal(changed.status, 200);

  const stale = await worker.fetch(request("/api/auth/session", { cookie: oldCookie }), envFor(fake));
  assert.equal(stale.status, 401);

  const relogin = await worker.fetch(
    request("/api/auth/login", { method: "POST", body: { name: "Aurtho", pin: "5678" } }),
    envFor(fake),
  );
  assert.equal(relogin.status, 200);
});

test("malformed auth bodies are rejected with 400", async () => {
  const fake = createFakeD1({ threads: [], messages: [] });
  const cases = [
    { name: "  ", pin: defaultPin },
    { name: "Tester", pin: "123" },
    { name: "Tester" },
  ];
  for (const body of cases) {
    const response = await worker.fetch(
      request("/api/auth/login", { method: "POST", body }),
      envFor(fake),
    );
    assert.equal(response.status, 400);
  }
});

test("unauthenticated API requests are rejected before any route or proxy runs", async () => {
  const fake = createFakeD1({ threads: [], messages: [] });
  const originalFetch = globalThis.fetch;
  let upstreamCalled = false;
  globalThis.fetch = (async () => {
    upstreamCalled = true;
    throw new Error("upstream fetch must not run for an unauthenticated request");
  }) as typeof fetch;

  try {
    const threads = await worker.fetch(request("/api/threads"), envFor(fake));
    assert.equal(threads.status, 401);

    const legacy = await worker.fetch(request("/api/nvidia-proxy-legacy"), envFor(fake));
    assert.equal(legacy.status, 401);
    assert.equal(upstreamCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("the legacy proxy never forwards session or authorization headers upstream", async () => {
  const fake = createFakeD1({ threads: [], messages: [] });
  const login = await worker.fetch(
    request("/api/auth/login", { method: "POST", body: { name: "Tester", pin: defaultPin } }),
    envFor(fake),
  );
  const cookie = cookieOf(login);
  const originalFetch = globalThis.fetch;
  let forwarded: Headers | null = null;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    forwarded = new Headers(input instanceof Request ? input.headers : init?.headers);
    return new Response(null, { status: 404 });
  }) as typeof fetch;

  try {
    const response = await worker.fetch(
      new Request(`${base}/api/nvidia-proxy-legacy`, {
        headers: { Cookie: cookie, Authorization: "Bearer should-not-leak" },
      }),
      envFor(fake),
    );
    assert.equal(response.status, 404);
    assert.equal(forwarded?.get("cookie"), null);
    assert.equal(forwarded?.get("authorization"), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
