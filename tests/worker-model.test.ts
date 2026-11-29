import assert from "node:assert/strict";
import test from "node:test";

import worker from "../worker/index.ts";
import { authedRequest, testEnv } from "./support/auth.ts";
import { createFakeD1 } from "./support/fake-d1.ts";

async function completion(body: unknown) {
  return authedRequest("https://example.test/api/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const env = testEnv(createFakeD1({ threads: [], messages: [] }));

test("an unknown model id is rejected with 400", async () => {
  const response = await worker.fetch(
    await completion({ modelId: "nvidia/nemotron-3-super-120b-a12b", messages: [] }),
    env,
  );
  assert.equal(response.status, 400);
});

test("an unsupported effort is rejected with 400", async () => {
  const response = await worker.fetch(
    await completion({ modelId: "nvidia/nemotron-3.5-bolt-e4b", reasoningEffort: "extreme", messages: [] }),
    env,
  );
  assert.equal(response.status, 400);
});
