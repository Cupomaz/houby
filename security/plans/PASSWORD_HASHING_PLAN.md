# PASSWORD_HASHING Fix Plan

## Changes

- `models.py` — explicitly use `generate_password_hash(password, method="scrypt")`.
- `auth.py` — validate password type/length bounds on registration.
- `tests/test_security.py` — test scrypt hashing and verification.

## New files

- None beyond tests.

## Verification goals

After implementation, ALL of these must be true:

- [x] Passwords hashed with scrypt (bcrypt/Argon2/scrypt class) only
- [x] No MD5, SHA-1, or SHA-256 used for passwords
- [x] No existing weak hashes in repo/migrations to migrate

## Manual verification (for the human)

- If an existing production database used older hashes, verify them with `check_password_hash`; no weak hashes were found in this repo.
