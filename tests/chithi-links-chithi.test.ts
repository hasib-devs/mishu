import assert from "node:assert/strict";
import test from "node:test";

import { readLatestSnapshotTexts } from "../worker/chithi-links/db.ts";
import { runChithiLinkPipeline } from "../worker/chithi-links/pipeline.ts";
import { createSqliteD1 } from "./support/sqlite-d1.ts";

type D1 = Parameters<typeof runChithiLinkPipeline>[1];

const BANGLA_CHITHI = "আজ তোমার সাথে কথা বলে ভালো লাগলো, বন্ধু।";

function setup(topics: string[]) {
  const { db, sqlite, close } = createSqliteD1();
  const d1 = db as unknown as D1;
  sqlite
    .prepare("INSERT INTO f4t_snapshots (scraped_at, total_rooms, total_participants) VALUES (?, ?, ?)")
    .run("2026-11-30T10:00:00Z", topics.length, 0);
  const snapshot = sqlite.prepare("SELECT id FROM f4t_snapshots LIMIT 1").get() as { id: number };
  topics.forEach((topic, i) => {
    sqlite
      .prepare("INSERT INTO f4t_rooms (snapshot_id, room_id, topic, language, current_people, owner_id, owner_name) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(snapshot.id, `r${i}`, topic, "en", 1, "o", "Owner");
  });
  return { db: d1, sqlite, close };
}

function verify(username: string) {
  return Promise.resolve({ id: `pid-${username}`, username, paused: false });
}

test("sends the hourly Bangla chithi to every active target", async () => {
  const { db, close } = setup([
    "chat https://chithi.me/A here",
    "https://chithi.me/B",
  ]);
  try {
    const sentItems: { username: string; content: string }[] = [];
    const result = await runChithiLinkPipeline({} as Env, db, {
      now: 1000,
      readTexts: readLatestSnapshotTexts,
      verify,
      readChithi: async () => BANGLA_CHITHI,
      send: async (items) => {
        sentItems.push(...items);
        return items.map((item) => ({ username: item.username, ok: true }));
      },
    });
    assert.deepEqual(result, { discovered: 2, verified: 2, rejected: 0, sent: 2, failed: 0 });
    assert.deepEqual(sentItems.map((item) => item.content), [BANGLA_CHITHI, BANGLA_CHITHI]);
    assert.deepEqual(sentItems.map((item) => item.username).sort(), ["A", "B"]);
  } finally {
    close();
  }
});

test("no AI chithi means nothing is sent and targets record the reason", async () => {
  const { db, close } = setup(["https://chithi.me/A"]);
  try {
    let sentCalls = 0;
    const result = await runChithiLinkPipeline({} as Env, db, {
      now: 1000,
      readTexts: readLatestSnapshotTexts,
      verify,
      readChithi: async () => null,
      send: async (items) => {
        sentCalls += items.length;
        return items.map((item) => ({ username: item.username, ok: true }));
      },
    });
    assert.deepEqual(result, { discovered: 1, verified: 1, rejected: 0, sent: 0, failed: 1 });
    assert.equal(sentCalls, 0);
  } finally {
    close();
  }
});
