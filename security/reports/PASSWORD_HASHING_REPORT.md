# PASSWORD_HASHING Security Report

## Status: PASS

## Findings

- Passwords are hashed in `models.py` via Werkzeug `generate_password_hash` and verified with `check_password_hash`.
- Before fix, the method was implicit (Werkzeug 3.x defaults to scrypt, but not guaranteed across versions).
- No MD5, SHA-1, or plain SHA-256 password hashing exists anywhere.
- Registration enforces minimum length 10; now also rejects non-string and >1024-character passwords.

## What's at risk

If default hash method changed or environment used older Werkzeug, weaker hashing could occur. Explicit algorithm prevents drift.

## What's already secure

Werkzeug's password hashing is salted and adaptive; verification uses constant-time comparison; no password is stored or returned in responses.

## Recommendations

Implemented: `User.set_password` now explicitly calls `generate_password_hash(password, method="scrypt")`; test asserts hashes start with `scrypt:` and verify correctly. No legacy weak hashes were present in migrations.
