import assert from "node:assert/strict";
import test from "node:test";
import worker from "../worker/index.ts";
import { createFakeD1 } from "./support/fake-d1.ts";
import { authedRequest, testEnv } from "./support/auth.ts";

const base = "https://example.test";
async function json(path: string, method: string, body?: object) {
  return authedRequest(`${base}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test("POST creates a letter and GET list/get-id return it", async () => {
  const fake = createFakeD1({ threads: [], messages: [], chithis: [] });
  const created = await worker.fetch(await json("/api/chithis", "POST", { content: "চিঠি" }), testEnv(fake));
  assert.equal(created.status, 201);
  const row = await created.json() as { id: string; content: string; source: string };
  assert.equal(row.content, "চিঠি");
  assert.equal(row.source, "manual");
  const list = await worker.fetch(await authedRequest(`${base}/api/chithis`), testEnv(fake));
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json() as { items: { id: string }[] }).items.map((r) => r.id), [row.id]);
  const one = await worker.fetch(await authedRequest(`${base}/api/chithis/${row.id}`), testEnv(fake));
  assert.equal((await one.json() as { content: string }).content, "চিঠি");
});


test("GET /api/chithis paginates 20 items per page by default", async () => {
  const fake = createFakeD1({ threads: [], messages: [], chithis: [] });
  for (let i = 0; i < 21; i += 1) {
    const created = await worker.fetch(await json("/api/chithis", "POST", { content: `letter ${i}` }), testEnv(fake));
    assert.equal(created.status, 201);
  }
  type Page = { items: { content: string }[]; page: number; limit: number; total: number; totalPages: number };
  const first = await (await worker.fetch(await authedRequest(`${base}/api/chithis`), testEnv(fake))).json() as Page;
  assert.equal(first.items.length, 20);
  assert.equal(first.page, 1);
  assert.equal(first.limit, 20);
  assert.equal(first.total, 21);
  assert.equal(first.totalPages, 2);
  const second = await (await worker.fetch(await authedRequest(`${base}/api/chithis?page=2`), testEnv(fake))).json() as Page;
  assert.equal(second.items.length, 1);
  assert.equal(second.page, 2);
  const bad = await worker.fetch(await authedRequest(`${base}/api/chithis?page=0`), testEnv(fake));
  assert.equal(bad.status, 400);
});

test("PATCH returns the updated row and DELETE removes it", async () => {
  const fake = createFakeD1({ threads: [], messages: [], chithis: [] });
  const created = await worker.fetch(await json("/api/chithis", "POST", { content: "old" }), testEnv(fake));
  const { id } = await created.json() as { id: string };
  const patched = await worker.fetch(await json(`/api/chithis/${id}`, "PATCH", { content: "new" }), testEnv(fake));
  assert.equal(patched.status, 200);
  assert.equal((await patched.json() as { content: string }).content, "new");
  const deleted = await worker.fetch(await authedRequest(`${base}/api/chithis/${id}`, { method: "DELETE" }), testEnv(fake));
  assert.equal(deleted.status, 200);
  assert.deepEqual(await deleted.json(), { success: true });
  const missing = await worker.fetch(await authedRequest(`${base}/api/chithis/${id}`), testEnv(fake));
  assert.equal(missing.status, 404);
});

test("validation and unknown paths return JSON errors without hitting the proxy", async () => {
  const fake = createFakeD1({ threads: [], messages: [], chithis: [] });
  const bad = await worker.fetch(await json("/api/chithis", "POST", { content: " " }), testEnv(fake));
  assert.equal(bad.status, 400);
  assert.equal(typeof (await bad.json() as { error: string }).error, "string");
  const unknown = await worker.fetch(await authedRequest(`${base}/api/chithis/nope/extra`), testEnv(fake));
  assert.equal(unknown.status, 404);
  assert.equal(typeof (await unknown.json() as { error: string }).error, "string");
});

test("malformed JSON body returns 400 without leaking parser internals", async () => {
  const fake = createFakeD1({ threads: [], messages: [], chithis: [] });
  const response = await worker.fetch(await authedRequest(`${base}/api/chithis`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{not json",
    duplex: "half",
  } as RequestInit), testEnv(fake));
  assert.equal(response.status, 400);
  const body = await response.json() as { error: string };
  assert.ok(!body.error.toLowerCase().includes("json"));
});

test("client-supplied generatedFor and source are ignored; CORS headers are present", async () => {
  const fake = createFakeD1({ threads: [], messages: [], chithis: [] });
  const hour = 1_760_000_000_000 - (1_760_000_000_000 % 3_600_000);
  const response = await worker.fetch(await json("/api/chithis", "POST", {
    content: "test", source: "ai", generatedFor: hour, paperStyle: "other",
  }), testEnv(fake));
  assert.equal(response.status, 201);
  const row = await response.json() as { source: string; generated_for: number | null; paper_style: string };
  assert.equal(row.source, "manual");
  assert.equal(row.generated_for, null);
  assert.equal(row.paper_style, "classic");
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "*");
  const preflight = await worker.fetch(await authedRequest(`${base}/api/chithis`, { method: "OPTIONS" }), testEnv(fake));
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("Access-Control-Allow-Methods") ?? "", /PATCH/);
});

const hour = 1_760_000_000_000 - (1_760_000_000_000 % 3_600_000);

test("POST persists paper_style and generated_for; a duplicate hour returns 409", async () => {
  const fake = createFakeD1({ threads: [], messages: [], chithis: [] });
  const created = await worker.fetch(await json("/api/chithis", "POST", {
    content: "styled letter", paper_style: "minimal", generated_for: hour,
  }), testEnv(fake));
  assert.equal(created.status, 201);
  const row = await created.json() as { paper_style: string; generated_for: number | null };
  assert.equal(row.paper_style, "minimal");
  assert.equal(row.generated_for, hour);

  const duplicate = await worker.fetch(await json("/api/chithis", "POST", {
    content: "other letter", generated_for: hour,
  }), testEnv(fake));
  assert.equal(duplicate.status, 409);
  assert.equal(typeof (await duplicate.json() as { error: string }).error, "string");
});

test("invalid paper style and non-hour-aligned slot return 400", async () => {
  const fake = createFakeD1({ threads: [], messages: [], chithis: [] });
  const badStyle = await worker.fetch(await json("/api/chithis", "POST", {
    content: "hi", paper_style: "fancy",
  }), testEnv(fake));
  assert.equal(badStyle.status, 400);
  const badSlot = await worker.fetch(await json("/api/chithis", "POST", {
    content: "hi", generated_for: hour + 1,
  }), testEnv(fake));
  assert.equal(badSlot.status, 400);
  const list = await worker.fetch(await authedRequest(`${base}/api/chithis`), testEnv(fake));
  assert.deepEqual(await list.json(), { items: [], page: 1, limit: 20, total: 0, totalPages: 1 });
});

test("PATCH with paper_style only updates the style and keeps the content", async () => {
  const fake = createFakeD1({ threads: [], messages: [], chithis: [] });
  const created = await worker.fetch(await json("/api/chithis", "POST", { content: "keep me" }), testEnv(fake));
  const { id } = await created.json() as { id: string };
  const patched = await worker.fetch(await json(`/api/chithis/${id}`, "PATCH", {
    paper_style: "modern",
  }), testEnv(fake));
  assert.equal(patched.status, 200);
  const row = await patched.json() as { content: string; paper_style: string };
  assert.equal(row.content, "keep me");
  assert.equal(row.paper_style, "modern");
});
