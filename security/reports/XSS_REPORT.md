# XSS Security Report

## Status: PASS (hardened)

## Findings

- Rendering uses `innerHTML` in `static/app.js` and `static/places.js`, but all dynamic values (`name`, `private_note`, `species`, harvest `note`, date/labels) are passed through `escapeHtml`.
- `escapeHtml` serialized via a div's `innerHTML` and escaped `<`, `>`, `&` but did not escape quotes, which is unsafe if ever used inside an HTML attribute. It was used in `src`/`alt` attributes for `mushrooms.json` data.
- `static/auth.js` set `userDisplay.textContent = "... " + escapeHtml(email)` which double-escaped display text.
- `static/app.js` used inline `onerror="..."` attributes.
- No `dangerouslySetInnerHTML`, `v-html`, `document.write`, or user-supplied raw HTML exists; no DOMPurify needed.

## What's at risk

Potential attribute-context injection only if static `mushrooms.json` were replaced by untrusted data; inline handlers conflict with strict CSP and could become an injection sink if values were interpolated.

## What's already secure

All user-entered place and harvest fields are escaped before insertion; server responses are JSON; no server-side HTML template renders user input.

## Recommendations

Implemented: `escapeHtml` in `app.js` and `auth.js` now also escapes `"` and `'`; removed inline `onerror` attributes and attached JS error listeners; `userDisplay` uses safe `textContent` directly. JS syntax checks pass.
