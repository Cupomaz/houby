# CSRF Fix Plan

## Changes

- `app.py` — remove CSRF exemption from `/api/rebuild`; add `CSRFError` handler returning JSON 400 for `/api/*`; default `SESSION_COOKIE_SECURE` to `true`.
- `docker-compose.yml`, `README.md` — update secure cookie default and rebuild usage.
- `tests/test_security.py` — test missing CSRF token rejection on mutating API.

## New files

- None beyond tests.

## Verification goals

After implementation, ALL of these must be true:

- [x] Session cookies have `SameSite=Lax` (strictly same-site)
- [x] All state-changing endpoints validate a CSRF token
- [x] A cross-origin form POST to a state-changing endpoint fails
- [x] Session cookie flags include `HttpOnly` and `Secure` by default

## Manual verification (for the human)

- For plain-HTTP local development, set `SESSION_COOKIE_SECURE=false` explicitly; keep `true` in HTTPS production.
