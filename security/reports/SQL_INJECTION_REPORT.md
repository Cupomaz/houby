# SQL_INJECTION Security Report

## Status: PASS

## Findings

- All database access uses SQLAlchemy ORM methods (`User.query.filter_by`, `Place.query.filter_by`, `db.session.get`, relationship queries).
- The only raw SQL is a static `PRAGMA journal_mode=WAL` in `extensions.py`, with no user input.
- No f-strings, `.format()`, string concatenation, or template interpolation build SQL queries.
- Alembic migrations use `op.create_table`/schema APIs with fixed literals.

## What's at risk

No SQL injection vector found; all user-supplied values are bound through ORM parameters.

## What's already secure

Parameterized SQLAlchemy queries everywhere; input values are validated (length, types, coordinate ranges, species allowlist) before persistence.

## Recommendations

No changes required. Keep using ORM query methods and parameterized constructs; never introduce raw SQL from user input.
