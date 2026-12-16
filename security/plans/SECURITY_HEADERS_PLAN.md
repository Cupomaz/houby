# SECURITY_HEADERS Fix Plan

## Changes

- `app.py` — add global `@app.after_request` setting all five headers on every response.
- `static/app.js` — replace inline `onerror` attributes with `addEventListener("error", ...)` to satisfy CSP.
- `tests/test_security.py` — assert headers on multiple response types.

## New files

- None beyond tests.

## Verification goals

After implementation, ALL of these must be true:

- [x] All five headers present on every response
- [x] Headers set via a single global middleware (not per-route)
- [x] CSP allows required app assets without `unsafe-inline` for scripts

## Manual verification (for the human)

- Open the app in a browser and confirm map tiles, Leaflet JS/CSS, fonts, and mushroom images still load with no CSP console violations.
