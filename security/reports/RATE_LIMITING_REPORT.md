# RATE_LIMITING Security Report

## Status: PASS (remediated from HIGH)

## Findings

- Flask-Limiter was configured with default in-memory storage and `get_remote_address`.
- `app.py` wrapped the app in `ProxyFix(..., x_for=1, ...)`, trusting `X-Forwarded-For` from any direct client. An attacker could spoof a new IP per request and bypass IP rate limits.
- Login limits (`5/min` IP, `3/min` email) counted successful logins and used email-only keying, allowing victim-email lockout; they did not specifically limit failed attempts.
- Registration was only `3/min`; password reset endpoint does not exist.
- `POST /api/rebuild` had no rate limit.
- 429 responses were not customized for JSON API clients.

## What's at risk

Brute-force/deduplication bypass via spoofed `X-Forwarded-For`; unlimited expensive rebuild triggers; account lockout by email rotation; memory-only counters reset on restart and differ per worker.

## What's already secure

Auth and place/harvest endpoints already had limits; login error messages prevent user enumeration; limiter is applied as decorators before handlers.

## Recommendations

Implemented: `ProxyFix` only enabled when `TRUSTED_PROXY_HOPS > 0` (default `0`, ignores XFF); login failed-attempt limits `10/15min per IP` + `5/15min per IP+email` via `deduct_when=lambda r: r.status_code == 401`; registration `3/min` + `10/15min`; `/api/rebuild` limited `3/min`; `RATELIMIT_STORAGE_URI` env-configurable; JSON 429 handler. Tests verify spoofed XFF cannot bypass and register returns 429.
