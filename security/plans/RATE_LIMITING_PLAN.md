# RATE_LIMITING Fix Plan

## Changes

- `app.py` — make `ProxyFix` opt-in via `TRUSTED_PROXY_HOPS` (default 0); configure `RATELIMIT_STORAGE_URI` from env; limit `/api/rebuild` `3 per minute`; add JSON 429 error handler.
- `auth.py` — IP+email login key; failed-attempt-only login limits (`10/15min` IP, `5/15min` IP+email); registration `3/min` + `10/15min`.
- `.env.example`, `docker-compose.yml`, `README.md` — document new env vars and limits.
- `tests/test_security.py` — XFF spoof bypass test and registration 429 test.

## New files

- None beyond tests.

## Verification goals

After implementation, ALL of these must be true:

- [x] Login, registration have rate limiting; password reset does not exist (N/A)
- [x] Rate limit triggers after failed attempts (10 per 15 minutes per IP for login)
- [x] Rate limiter cannot be bypassed by spoofing `X-Forwarded-For` with default config
- [x] Rate-limited requests return 429 (JSON for `/api/*`)
- [x] Expensive `/api/rebuild` requires admin and is rate-limited

## Manual verification (for the human)

- For multi-worker/production deployments, set a shared `RATELIMIT_STORAGE_URI` (e.g. Redis) since default `memory://` is per-process.
- If deploying behind a reverse proxy, set `TRUSTED_PROXY_HOPS` to the exact proxy count and ensure the proxy overwrites/spoofs-safe `X-Forwarded-For`.
