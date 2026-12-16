# AUTH_MIDDLEWARE Fix Plan

## Changes

- `auth.py` — add `@login_manager.unauthorized_handler` returning JSON 401; add `admin_required` decorator using `ADMIN_EMAILS`; require `@login_required` on logout; harden `load_user`.
- `app.py` — protect `/api/rebuild` with `@login_required`, `@auth.admin_required`, and `@ext.limiter.limit("3 per minute")`; remove `@ext.csrf.exempt`.
- `docker-compose.yml`, `.env.example`, `README.md` — document/configure `ADMIN_EMAILS`.

## New files

- `tests/test_security.py` — unauthenticated 401, rebuild auth/admin tests.

## Verification goals

After implementation, ALL of these must be true:

- [x] Every route that returns or modifies user data has auth middleware
- [x] Auth middleware runs before the handler, not inside it
- [x] Unauthenticated requests to protected routes return 401
- [x] Non-admin requests to admin routes return 403
- [x] No route accidentally serves user data without session validation

## Manual verification (for the human)

- Set `ADMIN_EMAILS` in deployment and confirm only listed accounts can call `POST /api/rebuild`.
