# DATABASE_ACCESS Fix Plan

## Changes

- No changes required (not applicable: local SQLite via server-side SQLAlchemy, no client-side database access).

## New files

- None.

## Verification goals

- [x] No Supabase/Firebase client or anon key exists in the project
- [x] `instance/` database storage is git-ignored and Docker-ignored
- [x] All user-data ORM queries are scoped to `current_user.id`
- [x] No route serves the SQLite database file

## Manual verification (for the human)

- Ensure OS/volume permissions restrict access to `instance/houby.sqlite` in production.
