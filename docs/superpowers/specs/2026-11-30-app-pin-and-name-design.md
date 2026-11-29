# App PIN gate + first-visit name — design

## Intent

The app is currently open to anyone: all four routes and every `/api/*` endpoint
are unauthenticated, and the chat thread list is shared. Add a PIN gate that
matches the supplied "Dashboard Access" mockup, ask each person for their name
on first visit, and give the named admin ("Aurtho") a Settings screen where the
PIN can be changed. Default PIN for now is the 4-digit value supplied in the
conversation; it is seeded as a hash, never committed in plaintext.

## Goals

- First visit asks for a name; after that the name is remembered in the browser.
- PIN gate: 4 digits, auto-submit on the fourth digit, Clear and backspace, dark
  "Dashboard Access" styling from the supplied image.
- Every `/api/*` request except the auth endpoints requires a valid session.
- Admin session (name `Aurtho`) can change the PIN from a Settings screen; the
  change requires the current PIN and takes effect immediately.
- Chat uses the session name as a label for the person chatting. No per-user
  history isolation in this change.

## Non-goals

- Per-user thread privacy, user accounts, signup, password reset, or role management.
- Hiding the empty SPA shell: assets stay served by Cloudflare before the Worker.
  The shell contains no data; the Worker is the real gate.
- Rate limiting / lockout after failed PIN attempts (see Risks).
- Changing chat completions, model settings, or any existing data endpoint contract.

## Anti-goals

- A React-only lock screen — it would leave the APIs callable by anyone.
- Writing the default PIN or any secret into source, docs, or git.
- Breaking existing threads or requiring a data migration for chat history.

## Constraints

- React 19 / Vite 8 SPA; Cloudflare Worker + D1; two separate TS projects
  (`src` and `worker`, no `@/*` imports from worker code).
- `wrangler.jsonc` currently serves SPA assets before the Worker
  (`not_found_handling: single-page-application`, no `run_worker_first`).
  Keep that arrangement; guard APIs in the Worker and render the gate in React.
- Generated `worker-configuration.d.ts` must be regenerated with
  `pnpm cf-typegen` after config changes, not hand-edited.
- `pnpm check` (lint + test + build) is the verification gate. Tests are
  `node --test tests/*.test.ts` and call handlers / `worker.fetch()` directly.

## Approaches considered

1. **Client-only gate** — store the PIN in localStorage and hide routes in React.
   Rejected: trivially bypassed; every `/api/*` endpoint stays open.
2. **Worker-enforced session + D1 PIN hash** *(chosen)* — Worker verifies a PIN
   hash from D1, issues an HMAC-signed cookie, and checks it on all APIs. Settings
   updates the same D1 row. Survives deploys and isolates, no redeploy needed to
   change the PIN.
3. **Worker secret as the PIN** — simplest to implement, but changing it from
   Settings would mean writing a secret / redeploying. Rejected: conflicts with
   the admin Settings requirement.

## Decided how

**Flow**

```
first visit  → "What's your name?" (once, remembered in localStorage)
             → PIN screen "Dashboard Access" (4 boxes, keypad, auto-submit)
             → app
Settings     → admin only; current PIN + new 4-digit PIN
```

My call: the name is collected on first visit, before the PIN screen, because
the Worker needs it at login to decide whether the session is admin. It is used
only as a chat label; the user's earlier "name only for Chat session" is read as
"the name is only used in Chat", not "skip the name on other routes". If that
reading is wrong, only the first screen changes.

**Worker** — new vertical slice `worker/auth/`: `routes.ts`, `pin.ts`, `session.ts`
plus a small test file.

- `POST /api/auth/login` `{ name, pin }`: trim/validate name (1–40 chars) and PIN
  (4 digits); compare SHA-256 hash against the D1 settings row; on success set
  `HttpOnly`, `SameSite=Lax`, `Secure` in prod, 7-day cookie `mishu_session`
  carrying `{ name, admin: name === ADMIN_NAME, exp }`, signed with HMAC-SHA-256.
- `GET /api/auth/session`: returns `{ name, admin }` or 401; drives the React gate.
- `POST /api/auth/change-pin`: requires an admin session and `{ currentPin, newPin }`;
  verifies current hash, writes the new hash, invalidates existing sessions by
  bumping a `pin_version` value included in the signed token.
- `POST /api/auth/logout`: clears the cookie.
- In `worker/index.ts`, allow `/api/auth/*` through, then check the session before
  any other `/api/*` route, including the legacy NVIDIA proxy. Scheduled jobs are
  untouched.
- `worker/config.ts` (or equivalent) exports the admin name and session-secret
  access; `ADMIN_NAME` is a Wrangler var (`Aurtho`), `SESSION_SECRET` is a Wrangler
  secret (`.dev.vars` locally, `wrangler secret put` deployed). Follow the existing
  `MANUAL_RUN_TOKEN` cast pattern if generated types omit the secret.

**Storage** — new migration `0008_app_pin.sql`: `app_settings(key TEXT PRIMARY KEY,
value TEXT NOT NULL)` seeded with `pin_hash` = SHA-256 hex of the agreed default
PIN and `pin_version` = 1. No plaintext PIN in SQL, source, or docs.

**Frontend** — new lock flow under `src/`:

- `src/lib/auth-api.ts`: typed login/session/change-pin/logout client.
- `src/components/app-gate.tsx`: wraps the router in `App.tsx`; calls session on
  mount, renders the name screen (first visit only, name in localStorage), then
  the PIN screen, then the app. Failed PIN shows inline error and clears the boxes.
- `src/routes/settings-route.tsx`: only navigable when `session.admin`; current PIN
  + new PIN form, inline success/error. Header link shown only for admins.
- PIN screen uses existing Tailwind/shadcn primitives and the image's dark navy
  palette; digits are keyboard-accessible and the keypad is a 3-column grid.
- Chat's name label comes from `/api/auth/session`; no header is sent by hand, so
  it cannot be spoofed from the browser.

## Left to the builder

- Exact Tailwind classes, focus states, and small-screen spacing for the gate.
- Where the admin link sits in each route header (small, consistent placement).
- Whether to show "Signed in as <name>" in the sidebar or only in the chat header.

## Risks

- A 4-digit PIN with no attempt limit is brute-forceable. Explicitly deferred;
  if the user wants it, add a D1-backed attempt counter before deploying publicly.
- Name-based admin means anyone who knows both the PIN and the name `Aurtho` can
  change the PIN. Accepted for now; the PIN check is the second factor.

## Verification

1. `pnpm cf-typegen` after adding `ADMIN_NAME`; `pnpm check` before declaring done.
2. Tests: login with right/wrong PIN; session cookie round-trip; unauthenticated
   `/api/*` returns 401 (including legacy proxy path); admin-only change PIN;
   non-admin rejected; PIN change invalidates old cookie.
3. Browser pass on `pnpm dev`: first visit asks name → PIN gate rejects `0000`,
   accepts the default → chat shows the name → Settings hidden for a normal name,
   visible for `Aurtho` → change PIN → old session rejected, new PIN works.
