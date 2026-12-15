# ERROR_HANDLING Security Report

## Status: PASS (remediated from HIGH)

## Findings

- `app.py` defaulted `FLASK_DEBUG` to `true`; `Dockerfile` and `docker-compose.yml` set `FLASK_DEBUG=true` in production image config, while binding `0.0.0.0`. This exposes Werkzeug tracebacks and potentially the interactive debugger.
- No global exception/HTTP exception handlers existed; API errors returned default HTML pages.
- Multiple handlers used `request.get_json(silent=True) or {}` and assumed dict/string types; JSON arrays or non-string `name`/`note` values could raise `AttributeError`/`TypeError` → 500.
- `pipeline.py` stored `str(exc)` in `BUILD_STATUS["message"]`, exposed publicly via `GET /api/status`, leaking paths/internal details.

## What's at risk

Remote code execution via exposed interactive debugger if reachable; stack traces/SQL/file paths/library names leaked to clients; 500 errors from malformed input; internal path disclosure from build status.

## What's already secure

`SECRET_KEY` was required at startup; some validation already returned 400 for expected errors.

## Recommendations

Implemented: debug defaults false in `app.py`, `Dockerfile`, `docker-compose.yml`; global handlers for `CSRFError`, 429, `HTTPException`, and unexpected `Exception` return generic JSON `{"error": "Something went wrong"}` for `/api/*` and generic text otherwise, logging full details server-side via `log.exception`; all JSON endpoints reject non-dict bodies and validate field types; pipeline error status returns generic `"build failed"`. Tests verify generic 500 without leaked exception text and malformed payloads return 400.
