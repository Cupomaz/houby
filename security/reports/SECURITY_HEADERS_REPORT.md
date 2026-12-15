# SECURITY_HEADERS Security Report

## Status: PASS (remediated from MEDIUM)

## Findings

- No `after_request` middleware or framework header config existed.
- All five required headers were missing on every response:
  - `Content-Security-Policy`
  - `Strict-Transport-Security`
  - `X-Frame-Options`
  - `X-Content-Type-Options`
  - `Referrer-Policy`
- `static/app.js` used inline `onerror` handlers, which would violate a strict `script-src` CSP.

## What's at risk

Clickjacking, MIME sniffing, missing HTTPS enforcement hints, referrer leakage, and no browser-side mitigation against injected scripts/content.

## What's already secure

No user-controlled raw HTML rendering was found; Leaflet loads over HTTPS.

## Recommendations

Implemented a single global `@app.after_request` in `app.py` setting all five headers. CSP allows `'self'`, Leaflet from `https://unpkg.com`, OpenStreetMap tile images, `data:` images for Leaflet, and inline styles required by Leaflet/UI. Inline `onerror` handlers were replaced with JS event listeners. Tests assert headers on `/`, `/api/me`, and `/api/places`.
