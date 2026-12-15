# ERROR_HANDLING Fix Plan

## Changes

- `app.py` — default `FLASK_DEBUG` false; add global error handlers (CSRF, 429, HTTPException, Exception) with generic API responses and server-side logging.
- `Dockerfile`, `docker-compose.yml` — set `FLASK_DEBUG=false` default.
- `auth.py`, `places.py` — validate JSON body is dict and fields have correct types; reject malformed input with 400.
- `pipeline.py` — store generic `"build failed"` in public `BUILD_STATUS`, log full exception server-side.
- `tests/test_security.py` — tests for generic 500 and malformed payload handling.

## New files

- `security/` report and plan files.

## Verification goals

After implementation, ALL of these must be true:

- [x] Global error handler catches all unhandled exceptions
- [x] Client responses contain only generic error messages
- [x] Full error details logged server-side only
- [x] No stack traces, SQL errors, or file paths in any API response
- [x] Debug/development mode is off by default in production config

## Manual verification (for the human)

- Confirm deployment environment does not set `FLASK_DEBUG=true`; check server logs retain diagnostic details.
