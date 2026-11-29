import assert from "node:assert/strict";
import test from "node:test";

import { listTargets, readLatestSnapshotTexts } from "../worker/chithi-links/db.ts";
import { runChithiLinkPipeline } from "../worker/chithi-links/pipeline.ts";
import { createSqliteD1 } from "./support/sqlite-d1.ts";

type D1 = Parameters<typeof runChithiLinkPipeline>[1];

const LETTERS = ["প্রথম চিঠি", "দ্বিতীয় চিঠি"];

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

test("generates and sends a distinct Bangla chithi for every active target", async () => {
  const { db, close } = setup([
    "chat https://chithi.me/A here",
    "https://chithi.me/B",
  ]);
  try {
    const sentItems: { username: string; content: string }[] = [];
    const avoidLists: string[][] = [];
    let call = 0;
    const result = await runChithiLinkPipeline({} as Env, db, {
      now: 1000,
      readTexts: readLatestSnapshotTexts,
      verify,
      generate: async (avoid: string[]) => {
        avoidLists.push([...avoid]);
        return LETTERS[call++];
      },
      send: async (items) => {
        sentItems.push(...items);
        return items.map((item) => ({ username: item.username, ok: true }));
      },
    });
    assert.deepEqual(result, { discovered: 2, verified: 2, rejected: 0, sent: 2, failed: 0 });
    assert.deepEqual(sentItems.map((item) => item.content).sort(), [...LETTERS].sort());
    assert.deepEqual(sentItems.map((item) => item.username).sort(), ["A", "B"]);
    assert.ok(avoidLists[1].includes(LETTERS[0]));
  } finally {
    close();
  }
});

test("a chithi already sent to another target in this run is not sent again", async () => {
  const { db, close } = setup(["https://chithi.me/A", "https://chithi.me/B"]);
  try {
    const result = await runChithiLinkPipeline({} as Env, db, {
      now: 1000,
      readTexts: readLatestSnapshotTexts,
      verify,
      generate: async () => "একই চিঠি",
      send: async (items) => items.map((item) => ({ username: item.username, ok: true })),
    });
    assert.deepEqual(result, { discovered: 2, verified: 2, rejected: 0, sent: 1, failed: 1 });
    const rows = await listTargets(db, 10);
    assert.ok(rows.some((row) => row.lastError === "duplicate chithi"));
  } finally {
    close();
  }
});

test("a generation failure is recorded and nothing is sent", async () => {
  const { db, close } = setup(["https://chithi.me/A"]);
  try {
    let sentCalls = 0;
    const result = await runChithiLinkPipeline({} as Env, db, {
      now: 1000,
      readTexts: readLatestSnapshotTexts,
      verify,
      generate: async () => {
        throw new Error("AI unavailable");
      },
      send: async (items) => {
        sentCalls += items.length;
        return items.map((item) => ({ username: item.username, ok: true }));
      },
    });
    assert.deepEqual(result, { discovered: 1, verified: 1, rejected: 0, sent: 0, failed: 1 });
    assert.equal(sentCalls, 0);
    const rows = await listTargets(db, 10);
    assert.equal(rows[0].lastError, "AI unavailable");
  } finally {
    close();
  }
});
