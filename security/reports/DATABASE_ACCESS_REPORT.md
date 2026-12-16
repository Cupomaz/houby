# DATABASE_ACCESS Security Report

## Status: N/A (SQLite with SQLAlchemy; no Supabase/Firebase)

## Findings

- The application uses SQLAlchemy with SQLite (`instance/houby.sqlite` by default) or an optional `DATABASE_URL`.
- No Supabase configuration, Firebase rules, RLS policies, or direct browser database client exist.
- Models: `user`, `place`, and `harvest_entry` in `models.py`, created by Alembic migrations under `migrations/versions/`.
- `instance/` is ignored by `.gitignore` and `.dockerignore` and is not served by any route.
- Ownership isolation is enforced at the application layer in `places.py`: every place query filters by `owner_id=current_user.id`, and harvest entries are scoped through an owned place.

## What's at risk

No RLS gap exists because the database is never accessed directly from clients. Residual risk is only if the SQLite file/deployment volume is exposed at the OS level.

## What's already secure

Database credentials are not in frontend code; the database file is outside `static/`; every user-data query is scoped to the authenticated owner; Alembic migrations define foreign keys and cascade delete for harvest entries.

## Recommendations

No code change needed. If the project later moves to Supabase, enable RLS on every table and add explicit `auth.uid()` policies before deployment.
