# SECRETS_EXPOSURE Fix Plan

## Changes

- `app.py` — require `SECRET_KEY` to be at least 32 characters.
- `.gitignore` — ignore `.env.*` variants and allow `.env.example`.
- `.dockerignore` — exclude `.env` and `.env.*` from Docker build context.

## New files

- `.env.example` — placeholder values only (`SECRET_KEY`, `DATABASE_URL`, `SESSION_COOKIE_SECURE`, `TRUSTED_PROXY_HOPS`, `RATELIMIT_STORAGE_URI`, `ADMIN_EMAILS`, `FLASK_DEBUG`).

## Verification goals

After implementation, ALL of these must be true:

- [x] `git ls-files .env` returns nothing
- [x] `grep -rn` for secret patterns across source files returns only code identifiers / examples, not real credentials
- [x] No `NEXT_PUBLIC_`, `VITE_`, or `REACT_APP_` variable exists
- [x] `.env.example` exists with placeholder values only
- [x] `.env` and `.env.*` are ignored by git and Docker

## Manual verification (for the human)

- Generate a real `SECRET_KEY` into your local `.env` or deployment environment and confirm it is never committed.
