# CORS Fix Plan

## Changes

- No changes required.

## New files

- None.

## Verification goals

- [x] No wildcard CORS origin exists
- [x] No dynamic origin reflection exists
- [x] `credentials: true` is not paired with wildcard
- [x] No `Access-Control-Allow-Origin: *` header is emitted

## Manual verification (for the human)

- If a separate frontend domain is introduced, configure an explicit allowlist instead of `*`.
