# CSRF Security Report

## Status: PASS (remediated from MEDIUM)

## Findings

- Flask-WTF `CSRFProtect` is globally enabled in `extensions.py`; frontend sends `X-CSRFToken` from `/api/me` on all mutating requests.
- Session cookie had `SameSite=Lax` and `HttpOnly`, but `SESSION_COOKIE_SECURE` defaulted to `false`, violating `AGENTS.md`.
- `POST /api/rebuild` was decorated with `@ext.csrf.exempt` and required no login, so a cross-origin form could trigger a resource-intensive rebuild.
- No custom CSRF error response existed.

## What's at risk

Without CSRF protection or SameSite cookies, cross-site pages could submit authenticated state-changing requests; the exempt rebuild endpoint allowed unauthenticated cross-site DoS.

## What's already secure

Global CSRF protection covers all other POST/PATCH/DELETE endpoints; cookies are `HttpOnly` and `SameSite=Lax`; frontend obtains tokens from `/api/me` and sends them via header.

## Recommendations

Implemented: removed `@csrf.exempt` from `/api/rebuild` (now login + admin + rate limited), added JSON CSRF error handler, changed `SESSION_COOKIE_SECURE` default to `true` (env override for local HTTP dev). Tests verify missing token fails 400.
