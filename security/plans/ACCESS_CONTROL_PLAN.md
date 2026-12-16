# ACCESS_CONTROL Fix Plan

## Changes

- No production code changes needed; existing ownership checks were verified.

## New files

- `tests/test_security.py` — cross-user ownership regression test.

## Verification goals

After implementation, ALL of these must be true:

- [x] Every route with a resource ID checks current user ownership
- [x] This check exists on GET, PATCH, and DELETE operations
- [x] Failing ownership returns 404/403 (404 chosen for anti-enumeration)
- [x] Auth and ownership are separate checks

## Manual verification (for the human)

- Optionally verify in browser that another logged-in account cannot view/edit a place ID belonging to a different account.
