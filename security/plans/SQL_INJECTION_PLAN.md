# SQL_INJECTION Fix Plan

## Changes

- No changes required.

## New files

- None.

## Verification goals

- [x] Every database query uses ORM methods or parameterized placeholders
- [x] No string concatenation, f-strings, or template literals in SQL with user input
- [x] Grep for raw SQL patterns finds only static SQLite PRAGMA

## Manual verification (for the human)

- None.
