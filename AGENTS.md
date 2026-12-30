# Houby — Project Guide for AI Agents

Read this file before making changes. It explains what the project is, how it is
structured, and the rules you must follow.

## Project Overview

**Houby** is a Flask web application (Czech UI and error messages) that predicts
mushroom occurrence in the Czech Republic by intersecting a mushroom-probability
raster (local `probability.png` or ČHMÚ API) with forest-age data from a Lesy ČR
WMTS service and rendering the result as a Leaflet/OpenStreetMap heat layer.
Users can register, save places, and keep a private harvest log per place.

- Backend: Flask 3 + SQLAlchemy + Flask-Migrate + Flask-Login + Flask-WTF (CSRF)
  + Flask-Limiter. Default DB is SQLite (`instance/houby.sqlite`).
- Frontend: static HTML/JS/CSS in `static/`, Leaflet 1.9.4 from unpkg, no build step.
- Geo pipeline: numpy + rasterio + shapely + pyproj + Pillow. Produces
  `data/age_<0-7>.geojson` and `data/meta.json`.
- Language: ALL user-facing text (UI labels, API error messages, validation
  messages) is **Czech**, except the generic 500 message `"Something went wrong"`.

## Repository Map

| Path | Responsibility |
|------|----------------|
| `app.py` | Flask app creation, env config, security headers, global error handlers, data-freshness auto-rebuild thread, routes `/`, `/api/meta`, `/api/status`, `/api/rebuild`, `/data/<filename>`. Registers `auth` and `places` blueprints. |
| `extensions.py` | Shared `db`, `migrate`, `login_manager`, `csrf`, `limiter`; `init_extensions(app)` also enables SQLite WAL mode. |
| `config.py` | Pipeline constants: external URLs (ČHMÚ, Lesy ČR WMTS), map bounds, class colors/labels, filesystem paths, JTSK:5514 grid constants, classification thresholds. |
| `classify.py` | `nearest_class()` pixel classification, `classify_mushroom()` (alpha as NODATA), `fetch_mushroom()` (source chosen by `PROBABILITY_SOURCE`), blank-tile checks. |
| `tiles.py` | Thread-local HTTP sessions, WMTS tile download with retries, disk tile cache (`.npy` classified / `.png` raw), `load_cached_tile()`. |
| `pipeline.py` | Full build pipeline (`run_build()`), shared `BUILD_STATUS` + `_status_lock`. |
| `build.py` | Thin CLI wrapper around `pipeline.run_build` (`python build.py`); re-exports names for `app.py`. |
| `models.py` | `User`, `Place`, `HarvestEntry` models, Czech validation methods, bounds/limits/species constants. |
| `auth.py` | `auth_bp` blueprint: `/api/me`, register, login, logout; `is_admin()` / `admin_required`; Flask-Login user loader. |
| `places.py` | `places_bp` blueprint: places CRUD and harvest-log CRUD. All ownership-checked. |
| `static/index.html` | Single page: map, left panel with tabs (mushroom list / Moje místa), place & harvest forms, auth section. |
| `static/app.js` | Map setup, forest-age layer loading, mushroom menu/detail, opacity slider, view switching, map click popup. Declares globals used by the other scripts. |
| `static/auth.js` | Auth state via `/api/me`, `apiRequest()` fetch wrapper (adds `X-CSRFToken`), `escapeHtml()`, `el()`, login/register/logout handlers. Loaded after `app.js`. |
| `static/places.js` | Saved places list/markers/detail/edit/delete, map-click save popup, harvest log UI. Depends on globals from `app.js` and `auth.js`. |
| `static/mushrooms.json` | List of mushroom species: `name`, `edibility`, `description`, `image_url`, `forest_age_index`. Used by frontend and `models.VALID_SPECIES`. |
| `migrations/` | Alembic/Flask-Migrate revisions for `user`, `place`, `harvest_entry`. Run `flask db upgrade`. |
| `tests/test_security.py` | Security regression tests (headers, auth, ownership, CSRF, rate limits, error handling, scrypt, build status). |
| `security/` | Past security audit reports (`reports/`), fix plans (`plans/`), and `AUDIT_SUMMARY.md`. |
| `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh` | Container build; entrypoint runs `flask db upgrade` then the app. |
| `requirements.txt` / `requirements.lock` | Pinned Python deps (lock file is installed in Docker). |

## Build Pipeline (`pipeline.py`)

1. Load mushroom raster from the source selected by `PROBABILITY_SOURCE`:
   `chmi` (default) fetches from `CHMI_URL` (base64 PNG), `local` reads
   `probability.png`. There is no fallback between sources. Classify pixels to
   nearest of 5 `MUSH_COLORS` (0–4), treating alpha-zero pixels as NODATA.
2. Keep pixels in classes `{3, 4}` (`MUSH_HIGH_CLASSES`), map them to EPSG:5514,
   group them by WMTS tile, and clamp to valid matrix-9 tile range.
3. Load tiles from `data/cache/<col>_<row>.npy` or download from WMTS (PNG),
   classify to 8 forest-age classes (`FOREST_COLORS`), write determined ages
   into the mushroom-resolution `dst` grid.
4. For each age 0–7: polygonize pixels where `dst == age` and write
   `data/age_<age>.geojson` (properties: `age`, `ageLabel`, `mushClass`,
   `mushLabel`); save the active probability PNG to `data/probability.png`;
   also write `data/meta.json` (including `probabilitySource`) and update
   `BUILD_STATUS`. Cached data whose `probabilitySource` differs from the
   configured source is treated as stale and rebuilt.
5. `app.py` starts `run_build()` in a background thread when `data/meta.json`
   is missing or older than 24h (once per request if stale, guarded by a lock),
   and exposes status via `/api/status`. Build errors are logged server-side;
   `BUILD_STATUS["message"]` must stay generic (`"build failed"`).

Tile cache is disk-based under `data/cache/` (gitignored, like all of `data/`).
Pipeline memory use is deliberately chunked/batched — preserve that if editing.

## Data Model & Validation (`models.py`, `places.py`)

- `User`: `email` (unique, trimmed + lowercased), `password_hash` (scrypt),
  `created_at`; relationship `places`.
- `Place`: owned by `User.owner_id`; fields `name` (≤100), `private_note` (≤1000),
  `species` (must be in `VALID_SPECIES` from `static/mushrooms.json` or empty),
  `lat`/`lon` within Czech bounds (`MUSH_WEST/SOUTH/EAST/NORTH`), `created_at`.
  Max `PLACE_LIMIT_PER_USER = 50` per user.
- `HarvestEntry`: belongs to `Place.place_id` (FK `ON DELETE CASCADE`, and ORM
  cascade delete-orphan), `entry_date` (ISO date, not in future), `rating` 1–5,
  `note` ≤500, `created_at`. Max `HARVEST_ENTRY_LIMIT_PER_PLACE = 100` per place.
- Validation errors are Czech strings returned as `{"error": "..."}`, HTTP 400.
- Passwords: min 10 chars, max 1024; hashed with `generate_password_hash(...,
  method="scrypt")`. Login returns the same message for unknown email and wrong
  password (`Neplatný e-mail nebo heslo.`) to avoid enumeration.

## API Conventions

- Error JSON shape: `{"error": "<Czech message>"}`. Unhandled errors return
  HTTP 500 `{"error": "Something went wrong"}` (details logged server-side only).
- Auth: Flask-Login session cookie (`HttpOnly`, `SameSite=Lax`, `Secure` by
  default via `SESSION_COOKIE_SECURE=true`). Unauthenticated API calls return
  JSON 401 via `@login_required` and `unauthorized_handler`.
- CSRF: Flask-WTF `CSRFProtect` is global. Clients fetch a token from `GET
  /api/me` and send it in the `X-CSRFToken` header on all POST/PATCH/DELETE.
  Missing/invalid token → 400 `{"error": "Neplatný CSRF token."}`.
- Ownership: every place/harvest endpoint queries with `owner_id=current_user.id`
  (harvest via owning place). A resource owned by someone else returns **404**,
  not 403, to avoid revealing existence. Never expose another user's records.
- Admin: `auth.is_admin` matches `current_user.email` against `ADMIN_EMAILS`
  (comma-separated env var); `admin_required` returns 401/403. Used on
  `POST /api/rebuild`.
- Rate limits via `@limiter.limit(...)`; 429 handler returns Czech JSON.
  - Register: 3/min and 10/15min per IP.
  - Login: 10/15min per IP and 5/15min per IP+email, only failed (401) attempts
    counted (`deduct_when`).
  - Place/harvest mutations: 10/min; `/api/rebuild`: 3/min.

Routes summary:

| Route | Method | Notes |
|-------|--------|-------|
| `/` | GET | `static/index.html` |
| `/api/meta`, `/api/status` | GET | Public metadata / build status |
| `/api/rebuild` | POST | Login + admin + CSRF + 3/min, starts build thread; 409 if running |
| `/data/<filename>` | GET | Serves generated GeoJSON/meta |
| `/api/me` | GET | Current user or null + CSRF token |
| `/api/auth/register`, `/login`, `/logout` | POST | Login required only for logout |
| `/api/places` | GET, POST | List / create place |
| `/api/places/<id>` | GET, PATCH, DELETE | Ownership enforced |
| `/api/places/<id>/harvest` | GET, POST | Ownership via place |
| `/api/places/<id>/harvest/<entry_id>` | GET, PATCH, DELETE | Ownership via place |

## Frontend Notes

- Scripts are plain globals loaded in order: `app.js`, `auth.js`, `places.js`.
  `places.js` relies on `map`, `el`, `currentUser`, `csrfToken`, `apiRequest`,
  `escapeHtml`, and view elements declared in earlier files. Do not break load
  order or rename shared globals.
- Always run user-provided text through `escapeHtml()` before inserting into
  `innerHTML`. Prefer DOM APIs (`textContent`, `createElement`) for new code.
- All mutating requests go through `apiRequest()` in `auth.js` so CSRF and error
  handling stay consistent.
- CSP in `app.py` allows scripts/styles/fonts from `unpkg.com`, images from
  `unpkg.com` and `*.tile.openstreetmap.org`, and self. Update the CSP when
  adding new external origins.

## Configuration & Environment

| Variable | Notes |
|----------|-------|
| `SECRET_KEY` | **Required**, min 32 chars; app refuses to start without it. Also required for `flask` CLI commands/tests. |
| `DATABASE_URL` | Optional; default `sqlite:///instance/houby.sqlite`. |
| `PROBABILITY_SOURCE` | `chmi` (default, CHMI API) or `local` (`probability.png`); invalid values fail fast at startup. Builds save active PNG to `data/probability.png` and record `probabilitySource` in `meta.json`; source mismatch triggers rebuild. |
| `SESSION_COOKIE_SECURE` | Default `true`; set `false` only for local HTTP dev. |
| `TRUSTED_PROXY_HOPS` | Default `0`; enables `ProxyFix` only when set. Do not trust `X-Forwarded-*` otherwise. |
| `RATELIMIT_STORAGE_URI` | Default `memory://`; use shared store for multiple workers. |
| `ADMIN_EMAILS` | Comma-separated admin emails for `/api/rebuild`. |
| `FLASK_HOST`, `FLASK_PORT`, `FLASK_DEBUG` | Defaults `0.0.0.0`, `5000`, `false`. Keep debug false in production. |

`.env.example` documents placeholders only; `.env` is gitignored.

## Common Commands

```bash
# Run app (SECRET_KEY required)
SECRET_KEY=... python app.py                     # http://127.0.0.1:5000/

# Rebuild GeoJSON data manually
python build.py

# Apply DB migrations
FLASK_APP=app.py SECRET_KEY=... flask db upgrade

# Run tests (uses temp SQLite, disables secure cookie)
SECRET_KEY=... python -m unittest discover -s tests -v

# Docker
docker compose up --build
```

When adding a model/column: update `models.py`, create a migration under
`migrations/versions/` (or `flask db migrate`), and keep `docker-entrypoint.sh`
migration-on-start behavior working. Do not hand-edit SQLite schema only.

## Coding Conventions / Gotchas

- Keep API/validation messages in Czech; keep unexpected-error responses generic.
- Keep route decorators ordered so auth/admin/rate limits apply before handlers
  (`@login_required`, `@admin_required`, `@limiter.limit`).
- Never leak whether another user's resource exists: return 404 in both missing
  and foreign-owner cases.
- Keep JSON parsing defensive (`request.get_json(silent=True)` + `isinstance(dict)`)
  — malformed payloads must return 400, never 500 (see tests).
- Pipeline outputs feed the frontend directly: `data/meta.json` (`mushBounds`,
  `ages`, `timeLabel`, `probabilitySource`), `data/probability.png` (raw raster
  overlay), and `data/age_<id>.geojson` (`ageLabel`, `mushClass`, `mushLabel`)
  are consumed by `static/app.js`. Keep these shapes stable.
- The frontend has no source-switching UI: the map's "Pravděpodobnost" control
  toggles the configured source's raster overlay (hidden by default, drawn
  beneath age polygons), and its separate opacity slider appears only while
  the overlay is active. The overlay toggle is omitted if meta or the snapshot
  image is unavailable.
- `build.py` re-exports `run_build`, `BUILD_STATUS`, `_status_lock`; `app.py`
  uses `import build as build_mod`. Keep those names available.
- Security audit history lives in `security/`; summary in
  `security/AUDIT_SUMMARY.md`. Do not reintroduce issues marked fixed there.

---

# Security Rules

These rules apply to all code generated in this project. They are non-negotiable.

## Secrets

- NEVER put API keys, database credentials, or tokens in frontend code (anything
  under `static/` is served to the browser).
- NEVER hardcode credentials in source files. Use environment variables loaded
  server-side only.
- The `.env` file MUST be in `.gitignore`. Verify this before creating any `.env`.
- Use `.env.example` with placeholder values only, never real credentials.

## Database

- NEVER use `pickle.loads`, `pickle.load`, or any deserialization on user-supplied
  data. Use JSON for all network data exchange.
- NEVER concatenate user input into SQL queries. ALWAYS use parameterized queries
  or ORM methods.
- Every user-owned row must be queried with an ownership filter
  (`owner_id == current_user.id`).

## Authentication and Authorization

- EVERY API route that returns or modifies user data MUST have authentication
  middleware that runs BEFORE the handler, not inside it (`@login_required`).
- Unauthenticated requests to protected endpoints MUST return 401.
- EVERY route that takes a resource ID MUST verify the authenticated user owns
  that resource (`current_user.id == resource.owner_id`). This is a SEPARATE
  check from authentication. Return 404 for foreign resources.
- Admin endpoints MUST verify admin role and return 403 for non-admin users.
- Session cookies MUST set `httpOnly: true`, `secure: true` (except documented
  local HTTP dev), and `sameSite: 'lax'`.

## Input and Output

- NEVER use `innerHTML` with user-supplied content unless it is first escaped
  (`escapeHtml`) or sanitized. Prefer `textContent`/DOM APIs.
- ALL user input MUST be validated server-side. Client-side validation is for UX
  only.
- Mutating API endpoints MUST be protected against CSRF (Flask-WTF token in
  `X-CSRFToken`).
- File uploads (if added later) MUST validate file type by reading magic bytes,
  not by filename extension. Rename uploads to UUIDs server-side. Store on a
  separate domain (S3, R2, GCS), never on the app origin.

## URL Fetching (SSRF Prevention)

- If the application ever fetches URLs provided by users, it MUST:
  - Block all private/internal IP ranges: 127.0.0.0/8, 10.0.0.0/8,
    172.16.0.0/12, 192.168.0.0/16, 169.254.0.0/16, ::1
  - Allow only http and https schemes
  - Resolve the hostname and check the IP BEFORE making the request

## Security Headers

- Set these headers on ALL responses via a single global hook (`@app.after_request`
  in `app.py`):
  - `Content-Security-Policy: default-src 'self'` (adjust as needed for this app)
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`

## CORS

- NEVER set CORS origin to `*` (wildcard). Use an explicit allowlist of your
  actual domains.
- NEVER combine `origin: '*'` with `credentials: true`.

## Rate Limiting

- Login, registration, and password reset endpoints MUST have rate limiting
  (block after N failed attempts per IP within a time window).
- Do NOT trust X-Forwarded-For for rate limiting unless behind a trusted reverse
  proxy (`TRUSTED_PROXY_HOPS` configured).

## Error Handling

- NEVER expose stack traces, SQL errors, file paths, or library names in API
  responses.
- Production error responses MUST return only generic messages:
  `{"error": "Something went wrong"}`.
- Full error details go to server-side logs only.
- Debug mode / development error pages MUST be disabled in production
  (`FLASK_DEBUG=false`).

## Password Hashing

- ALWAYS use bcrypt, Argon2, or scrypt for password hashing (this project uses
  scrypt via Werkzeug).
- NEVER use MD5, SHA-1, or plain SHA-256 for passwords.

## Dependencies

- Before installing any package, verify it exists on the official registry with a
  reasonable download count and history.
- Pin exact versions in `requirements.txt` (no `^` or `~`).
- Keep lock files (`requirements.lock`) committed and updated when dependencies
  change.
