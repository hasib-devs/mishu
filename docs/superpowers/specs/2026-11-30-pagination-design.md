# Pagination for chithi and chithi links — design

## Intent

`GET /api/chithis` and `GET /api/chithi-links` returned unbounded arrays and
the client fetched all rows. Both SPA pages need paging, and the backend must
default to 20 items per page.

## Goals

- Both list endpoints accept `page` (default 1) and `limit` (default 20,
  1–100) and return `{ items, page, limit, total, totalPages }`.
- Both SPA pages (`/chithi`, `/chithi-links`) show Previous/Next and
  "Page X of Y" and keep the active page in their React Query key.
- Invalid `page`/`limit` returns 400 with the canonical `{ error, details }`.
- No schema migration.

## Non-goals

- No cursor/keyset pagination; offset paging is enough for these admin lists.
- No change to single-item endpoints, mutations, or the hourly pipeline.

## Constraints

- `src/` cannot import from `worker/`, so the small pagination types and the
  default page size are mirrored in `src/lib/pagination.ts`.
- The in-memory D1 fake used by tests had to learn SQL `OFFSET ?` for Drizzle
  chithi queries; the SQLite-shim targets already support `LIMIT ? OFFSET ?`.

## Approach

- `worker/pagination.ts` owns `paginationQuerySchema`, `pageOffset`,
  `paginated()` and `Paginated<T>`; `worker/chithi/validation.ts` reuses the
  same schema.
- `listChithis(db, limit, offset)` and `listTargets(db, limit, offset)` gain an
  additive offset argument; `countChithis` / `countTargets` provide `total`.
  Route handlers combine them into the envelope.
- Client API functions take `(page, limit)`; hooks/pages pass and display the
  page state. `totalPages` is at least 1 so an empty list shows "Page 1 of 1".

## Verification

Endpoint tests cover the 20-item default, page 2, totals and invalid params;
client tests pin the query string. RED → GREEN, then `pnpm check`.
