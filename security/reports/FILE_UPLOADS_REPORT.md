# FILE_UPLOADS Security Report

## Status: N/A

## Findings

- No file upload endpoint or multipart parsing exists in `app.py`, `auth.py`, or `places.py`.
- `probability.png` is a static repository asset processed by the build pipeline, not user upload.
- README comments mention future user uploads in `instance/` but none are implemented.

## What's at risk

Not applicable currently.

## What's already secure

No upload surface exists; static image serving is read-only.

## Recommendations

When adding uploads later: validate magic bytes (not extension), rename to UUID, enforce server-side size limits, and store on a separate domain/bucket (S3/R2/GCS) rather than app origin.
