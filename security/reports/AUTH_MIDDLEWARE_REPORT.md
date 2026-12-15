# AUTH_MIDDLEWARE Security Report

## Status: PASS (remediated from MEDIUM)

## Findings

Routes investigated:

| Route | Protection |
|---|---|
| `GET /`, `/static/*`, `/data/<path>` | Public static/generated data |
| `GET /api/meta`, `/api/status` | Public map/build metadata |
| `POST /api/rebuild` | **Was public and CSRF-exempt**; now `@login_required` + `@auth.admin_required` + rate limit |
| `GET /api/me` | Public by design; returns current user or null + CSRF token |
| `POST /api/auth/register`, `/login` | Public auth endpoints with CSRF + rate limiting |
| `POST /api/auth/logout` | Now `@login_required` (was inline auth check) |
| `GET/POST /api/places` | `@login_required` before handler + CSRF on POST |
| `GET/PATCH/DELETE /api/places/<id>` | `@login_required` before handler + CSRF |
| `GET/POST /api/places/<id>/harvest` | `@login_required` + ownership + CSRF |
| `GET/PATCH/DELETE /api/places/<id>/harvest/<entry_id>` | `@login_required` + ownership + CSRF |

- Unauthenticated `@login_required` requests used Flask-Login's default HTML 401 instead of the documented JSON Czech 401.
- `/api/rebuild` had no authentication and could be triggered by anyone, consuming CPU/network/memory.
- No admin routes existed; `/api/rebuild` is now treated as an admin operation gated by `ADMIN_EMAILS`, returning 403 for authenticated non-admins.

## What's at risk

Anyone could trigger expensive rebuilds (DoS/Memory); inconsistent HTML error responses could break API clients; logout lacked middleware-level authentication.

## What's already secure

All user-data endpoints use `@login_required` as a decorator before the handler; passwords are never returned; `/api/me` returns only the current session's user.

## Recommendations

Implemented: JSON unauthorized handler, `@login_required` on logout, `/api/rebuild` requires login + admin role (403 non-admin) + CSRF + rate limit. Tests verify 401/403/200 behavior.
