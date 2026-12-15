# SSRF Fix Plan

## Changes

- No changes required (no user-supplied URL fetching exists).

## New files

- None.

## Verification goals

- [x] No route accepts a user-controlled URL for server-side fetching
- [x] Outbound requests use fixed HTTPS URLs from `config.py`
- [x] Only `http`/`https` fixed upstream services are contacted

## Manual verification (for the human)

- None.
