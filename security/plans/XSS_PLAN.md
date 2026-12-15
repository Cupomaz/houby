# XSS Fix Plan

## Changes

- `static/app.js` — escape quotes in `escapeHtml`; replace inline `onerror` with `addEventListener("error", ...)`.
- `static/auth.js` — escape quotes in `escapeHtml`; use plain `textContent` for user display.

## New files

- None.

## Verification goals

After implementation, ALL of these must be true:

- [x] No dangerous raw HTML APIs with unsanitized user content
- [x] Dynamic values escaped for both text and attribute contexts
- [x] CSP blocks inline scripts/handlers
- [x] JS passes syntax validation (`node --check`)

## Manual verification (for the human)

- In browser, create a place with a name containing `<script>` / quotes and verify it renders as text and no script executes.
