# Send the hourly Bangla chithi to chithi links instead of quotes — design

## Intent

The hourly job already generates one Bangla chithi (`source = 'ai'` in
`chithis`) before it scrapes free4talk and runs the link pipeline. Today the
link pipeline generates a separate AI quote per discovered profile and sends
that. The user wants those profiles to receive the already-generated Bangla
chithi instead, and all quote-generation code removed.

## Goals

- Send the newest AI-generated Bangla chithi to every active chithi.me target
  in the run. One chithi per hour, shared across targets.
- Remove per-target AI generation, avoid-list de-duplication, and the quote
  history table from the links slice.
- Keep discovery, profile verification, present-in-snapshot filtering, the
  per-run send cap, the browser send path, and the token-gated manual trigger
  unchanged.

## Non-goals

- No change to how the hourly chithi itself is written to `chithis`.
- No change to scraping, chat, or other surfaces.
- No deploy as part of this change.

## Constraints

- D1 time values stay epoch-ms; chithi-links uses raw fully-parameterized SQL
  and is not part of the Drizzle config.
- Existing migrations are history; this change adds a new migration rather
  than editing older ones.
- `@cloudflare/playwright` stays lazily imported.

## Approaches

Chosen: the pipeline reads the newest AI chithi from D1 through an injectable
`readChithi(db)` step and sends that one text to all active targets. This keeps
the pipeline independent of the return value of step 1: if chithi generation
hits a slot clash or fails, the last good chithi is still sent. If no AI chithi
exists at all, no sends are attempted and every active target records
`no AI chithi available`.

Rejected: passing step 1's generated text straight into the pipeline. That
couples the two steps and drops sends entirely when step 1 returns `null`
(slot already taken for the hour).

## Design

- `worker/chithi-links/db.ts`: add `readLatestAiChithi(db): Promise<string | null>`
  (`SELECT content FROM chithis WHERE source = 'ai' ORDER BY generated_for
  DESC, created_at DESC, id DESC LIMIT 1`); remove `listUsedQuotes`; rename
  `lastQuote`/`last_quote` to `lastChithi`/`last_chithi`; `markSent` writes only
  the target row and no history row.
- `worker/chithi-links/pipeline.ts`: replace the `generate` option with
  `readChithi`; drop the avoid list, per-target generation loop and duplicate
  check; build one `items` batch from the shared chithi text; record failures
  when the chithi is missing or unreadable.
- Delete `worker/chithi-links/quote.ts` and `tests/chithi-links-quote.test.ts`.
- New `migrations/0007_send_chithi_instead_of_quotes.sql`: rename the column,
  drop the history table and its index. Old migrations stay untouched.
- Frontend: `ChithiTarget.lastChithi`, "Chithis sent", "Last chithi",
  countdown label "chithis", run message "N chithis sent".
- README and GLOSSARY updated to describe chithi delivery; this spec is the
  record for the change, the 2026-11-27 quote spec stays as history.

## Verification

Tests first (RED → GREEN), with the SQLite D1 fake loading the new migration;
then `pnpm check` (lint + full `node --test` suite + build).
