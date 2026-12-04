import assert from "node:assert/strict";
import test from "node:test";

import { runHourlyJobs } from "../worker/hourly.ts";

const env = {} as Env;
const scrape = { snapshotId: 1, totalRooms: 2, totalParticipants: 3 };
const links = { discovered: 4, verified: 4, rejected: 0, sent: 4, failed: 0 };
const visitUser = { success: true };

test("runs chithi, scrape, links and visitUser in order and returns each result", async () => {
  const calls: string[] = [];
  const result = await runHourlyJobs(env, {
    chithi: async () => {
      calls.push("chithi");
      return "chithi-7";
    },
    scrape: async () => {
      calls.push("scrape");
      return scrape;
    },
    links: async () => {
      calls.push("links");
      return links;
    },
    visitUser: async () => {
      calls.push("visitUser");
      return visitUser;
    },
  });
  assert.deepEqual(calls, ["chithi", "scrape", "links", "visitUser"]);
  assert.deepEqual(result.chithi, { ok: true, value: "chithi-7" });
  assert.deepEqual(result.scrape, { ok: true, value: scrape });
  assert.deepEqual(result.links, { ok: true, value: links });
  assert.deepEqual(result.visitUser, { ok: true, value: visitUser });
});

test("a chithi failure does not stop the scrape, the link pipeline or visitUser", async () => {
  const result = await runHourlyJobs(env, {
    chithi: async () => {
      throw new Error("AI down");
    },
    scrape: async () => scrape,
    links: async () => links,
    visitUser: async () => visitUser,
  });
  assert.deepEqual(result.chithi, { ok: false, error: "AI down" });
  assert.deepEqual(result.links, { ok: true, value: links });
  assert.deepEqual(result.visitUser, { ok: true, value: visitUser });
});

test("a scrape failure skips the link pipeline and reports why", async () => {
  let linksCalled = false;
  const result = await runHourlyJobs(env, {
    chithi: async () => null,
    scrape: async () => {
      throw new Error("browser down");
    },
    links: async () => {
      linksCalled = true;
      return links;
    },
    visitUser: async () => visitUser,
  });
  assert.equal(linksCalled, false);
  assert.deepEqual(result.scrape, { ok: false, error: "browser down" });
  assert.deepEqual(result.links, { ok: false, error: "scrape failed" });
  assert.deepEqual(result.visitUser, { ok: true, value: visitUser });
});

test("a visitUser failure does not stop other steps", async () => {
  const result = await runHourlyJobs(env, {
    chithi: async () => "chithi-7",
    scrape: async () => scrape,
    links: async () => links,
    visitUser: async () => {
      throw new Error("user visit failed");
    },
  });
  assert.deepEqual(result.chithi, { ok: true, value: "chithi-7" });
  assert.deepEqual(result.scrape, { ok: true, value: scrape });
  assert.deepEqual(result.links, { ok: true, value: links });
  assert.deepEqual(result.visitUser, { ok: false, error: "user visit failed" });
});
