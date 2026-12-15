# Security Audit Summary

Date: 2026-12-15

## Results

| # | Category | Status | Report | Plan |
|---|----------|--------|--------|------|
| 1 | SECRETS_EXPOSURE | PASS (was LOW) | [report](reports/SECRETS_EXPOSURE_REPORT.md) | [plan](plans/SECRETS_EXPOSURE_PLAN.md) |
| 2 | DATABASE_ACCESS | N/A | [report](reports/DATABASE_ACCESS_REPORT.md) | [plan](plans/DATABASE_ACCESS_PLAN.md) |
| 3 | AUTH_MIDDLEWARE | PASS (was MEDIUM) | [report](reports/AUTH_MIDDLEWARE_REPORT.md) | [plan](plans/AUTH_MIDDLEWARE_PLAN.md) |
| 4 | ACCESS_CONTROL | PASS | [report](reports/ACCESS_CONTROL_REPORT.md) | [plan](plans/ACCESS_CONTROL_PLAN.md) |
| 5 | FRONTEND_SECRETS | PASS | [report](reports/FRONTEND_SECRETS_REPORT.md) | [plan](plans/FRONTEND_SECRETS_PLAN.md) |
| 6 | SSRF | PASS | [report](reports/SSRF_REPORT.md) | [plan](plans/SSRF_PLAN.md) |
| 7 | CSRF | PASS (was MEDIUM) | [report](reports/CSRF_REPORT.md) | [plan](plans/CSRF_PLAN.md) |
| 8 | SECURITY_HEADERS | PASS (was MEDIUM) | [report](reports/SECURITY_HEADERS_REPORT.md) | [plan](plans/SECURITY_HEADERS_PLAN.md) |
| 9 | CORS | PASS | [report](reports/CORS_REPORT.md) | [plan](plans/CORS_PLAN.md) |
| 10 | RATE_LIMITING | PASS (was HIGH) | [report](reports/RATE_LIMITING_REPORT.md) | [plan](plans/RATE_LIMITING_PLAN.md) |
| 11 | SQL_INJECTION | PASS | [report](reports/SQL_INJECTION_REPORT.md) | [plan](plans/SQL_INJECTION_PLAN.md) |
| 12 | XSS | PASS | [report](reports/XSS_REPORT.md) | [plan](plans/XSS_PLAN.md) |
| 13 | PAYMENT_WEBHOOKS | N/A | [report](reports/PAYMENT_WEBHOOKS_REPORT.md) | [plan](plans/PAYMENT_WEBHOOKS_PLAN.md) |
| 14 | FILE_UPLOADS | N/A | [report](reports/FILE_UPLOADS_REPORT.md) | [plan](plans/FILE_UPLOADS_PLAN.md) |
| 15 | ERROR_HANDLING | PASS (was HIGH) | [report](reports/ERROR_HANDLING_REPORT.md) | [plan](plans/ERROR_HANDLING_PLAN.md) |
| 16 | PASSWORD_HASHING | PASS | [report](reports/PASSWORD_HASHING_REPORT.md) | [plan](plans/PASSWORD_HASHING_PLAN.md) |
| 17 | DEPENDENCIES | PASS (was LOW) | [report](reports/DEPENDENCIES_REPORT.md) | [plan](plans/DEPENDENCIES_PLAN.md) |

## Critical issues

None remaining. Original high-risk issues fixed: production debug mode enabled (`FLASK_DEBUG=true`), spoofable `X-Forwarded-For` rate-limit bypass, and unauthenticated CSRF-exempt `/api/rebuild`.

## Remaining manual verification

1. Generate/configure a strong `SECRET_KEY` (min. 32 chars) in deployment and keep `.env` out of git.
2. Restrict OS/volume permissions on `instance/houby.sqlite`.
3. Set `ADMIN_EMAILS` in deployment for `/api/rebuild` access.
4. For HTTPS production keep `SESSION_COOKIE_SECURE=true`; only set `false` for plain-HTTP local development.
5. Set a shared `RATELIMIT_STORAGE_URI` for multi-worker deployments.
6. If behind a reverse proxy, set `TRUSTED_PROXY_HOPS` to the exact proxy count.
7. Open the app in a browser and verify Leaflet/OSM/mushroom images work with the new CSP (no console violations).
8. Test XSS rendering with a place name containing `<script>` and quotes.
9. Confirm production does not set `FLASK_DEBUG=true`; check server logs for error details.
10. If legacy password hashes exist in a production DB, verify them; no weak hashes were found in repo.
11. Pin GitHub Actions to commit SHAs and Docker base image to a digest before production release; re-run `uvx pip-audit -r requirements.lock` in CI.
