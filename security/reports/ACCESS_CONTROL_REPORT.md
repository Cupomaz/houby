# ACCESS_CONTROL Security Report

## Status: PASS

## Findings

- `GET /api/places` filters by `owner_id=current_user.id`.
- `GET/PATCH/DELETE /api/places/<place_id>` use `Place.query.filter_by(id=place_id, owner_id=current_user.id).first()`.
- Harvest endpoints use `_place_or_404` (owner-scoped place) and `_entry_or_404` (entry scoped to that place's id), covering GET, POST, PATCH, and DELETE.
- Ownership failures return 404 (`Místo nebylo nalezeno.` / `Záznam o sklizni nebyl nalezen.`) rather than 403, intentionally hiding resource existence (anti-enumeration). This is a deliberate deviation from the checklist's 403 wording; it is safer for IDOR prevention.
- Authentication (`@login_required`) and ownership filtering are separate checks.

## What's at risk

No IDOR found. If ownership filtering were removed, users could read/modify other users' places and harvest logs.

## What's already secure

Every resource-ID route performs owner-scoped lookup on both read and write operations; harvest entries cannot be accessed through another user's place ID; no route accepts an arbitrary owner ID from the client.

## Recommendations

Keep current 404 behavior. Regression test `test_ownership_is_enforced` covers another user accessing GET/PATCH/DELETE place and harvest endpoints.
