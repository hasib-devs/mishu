import assert from "node:assert/strict";
import test from "node:test";

import { getPinState, hashPin, setPin } from "../worker/auth/pin.ts";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  sessionCookie,
  sessionFromRequest,
  signSession,
  verifySession,
} from "../worker/auth/session.ts";
import { createFakeD1 } from "./support/fake-d1.ts";

const DEFAULT_HASH = "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4";
const secret = "test-secret";

test("hashPin returns the lowercase SHA-256 hex of the PIN", async () => {
  assert.equal(await hashPin("1234"), DEFAULT_HASH);
});

test("a signed session round-trips and rejects tampering, wrong secret, and expiry", async () => {
  const payload = { name: "Aurtho", admin: true, pv: 1, exp: Date.now() + 3_600_000 };
  const token = await signSession(payload, secret);

  assert.deepEqual(await verifySession(token, secret), payload);

  const tampered = token.slice(0, -1) + (token.endsWith("a") ? "b" : "a");
  assert.equal(await verifySession(tampered, secret), null);
  assert.equal(await verifySession(token, "other-secret"), null);

  const expired = await signSession({ ...payload, exp: Date.now() - 1000 }, secret);
  assert.equal(await verifySession(expired, secret), null);
});

test("sessionCookie sets HttpOnly, SameSite, path, max-age, and Secure only when asked", async () => {
  const payload = { name: "Tester", admin: false, pv: 1, exp: Date.now() + 3_600_000 };
  const plain = await sessionCookie(payload, secret, false);
  const secure = await sessionCookie(payload, secret, true);

  assert.ok(plain.startsWith(`${SESSION_COOKIE}=`));
  assert.match(plain, /HttpOnly/i);
  assert.match(plain, /SameSite=Lax/i);
  assert.match(plain, new RegExp(`Max-Age=${SESSION_MAX_AGE}`));
  assert.match(plain, /Path=\//);
  assert.doesNotMatch(plain, /;\s*Secure/);
  assert.match(secure, /;\s*Secure/);
});

test("sessionFromRequest reads the session cookie from a request", async () => {
  const payload = { name: "Tester", admin: false, pv: 1, exp: Date.now() + 3_600_000 };
  const token = await signSession(payload, secret);
  const request = new Request("https://example.test/", {
    headers: { Cookie: `${SESSION_COOKIE}=${token}` },
  });

  assert.deepEqual(await sessionFromRequest(request, secret), payload);
  assert.equal(
    await sessionFromRequest(new Request("https://example.test/"), secret),
    null,
  );
});

test("pin state reads the seeded hash and version and survives an update", async () => {
  const fake = createFakeD1({ threads: [], messages: [] });

  assert.deepEqual(await getPinState(fake.db), { hash: DEFAULT_HASH, version: 1 });

  await setPin(fake.db, "newhash", 2);
  assert.deepEqual(await getPinState(fake.db), { hash: "newhash", version: 2 });
});

test("sessionFromRequest returns null for a malformed percent-escaped cookie", async () => {
  const requestWithBadCookie = new Request("https://example.test/", {
    headers: { Cookie: "mishu_session=%ZZ" },
  });
  assert.equal(await sessionFromRequest(requestWithBadCookie, secret), null);
});
