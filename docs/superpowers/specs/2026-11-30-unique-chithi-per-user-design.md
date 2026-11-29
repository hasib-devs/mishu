# Fresh Bangla chithi per link target — design

## Intent

The first 2026-11-30 change replaced quote delivery with the single hourly
Bangla chithi, so every chithi.me target in a run received identical text. The
user wants a new letter generated for each user instead.

## Goals

- Generate one fresh Bangla letter per active target at send time.
- Guarantee uniqueness within a run: no two targets receive the same text.
- Keep discovery, verification, snapshot filtering, send cap, browser send
  path and the token-gated manual run unchanged.

## Non-goals

- No new DB history table. Uniqueness is enforced within a run; letters sent to
  targets are not stored in `chithis`, which keeps its one-row-per-hour rule.
- No change to the hourly chithi row or the frontend.

## Constraints

- `chithis` has a unique index on `generated_for`, so per-user letters cannot
  be stored there.
- The model is effectively deterministic for a fixed prompt; generation must
  vary the vibe and avoid texts already used in the run.

## Approach

- `worker/chithi/generate.ts`: add `generateTargetChithi(env, { avoid, complete })`.
  It reuses `letterPrompt(pickVibe())` and `defaultComplete` (2048-token budget
  for reasoning), trims, clamps to 600 chars, retries up to 3 times against the
  normalized avoid list, and throws on empty or always-duplicate output. It
  takes no DB and writes nothing.
- `worker/chithi-links/pipeline.ts`: restore an injectable `generate(avoid)`
  option; loop over active targets, add each normalized letter to a per-run
  avoid list, and record `duplicate chithi` / generation errors on the target
  instead of sending. `last_chithi` stores the exact text sent to that target.
- Tests cover per-target uniqueness, duplicate rejection, generation failure,
  and the letter generator itself (trim, avoid retry, empty/duplicate errors).

## Verification

RED → GREEN on the new tests, then `pnpm check` (lint + 136+ tests + build).
