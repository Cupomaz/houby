# DEPENDENCIES Security Report

## Status: PASS (hardened from LOW)

## Findings

- `requirements.txt` pins 12 direct dependencies with exact `==` versions (no `^`/`~`). All 12 exist on PyPI and were verified via PyPI JSON API; OSV querybatch returned 0 known vulnerabilities per package.
- Transitive dependencies (Werkzeug, Jinja2, SQLAlchemy, etc.) were unpinned and no hash-pinned lock file existed.
- `Dockerfile` installed from `requirements.txt` and baked `FLASK_DEBUG=true`.
- GitHub Actions workflow uses action tags (`actions/checkout@v4`, etc.) rather than commit SHAs; Docker base image `python:3.12-slim` is not digest-pinned.

## What's at risk

Unpinned transitive updates could pull a malicious/compromised release; no reproducible hashes; debug flag in image; supply-chain risk from mutable action tags/base tags.

## What's already secure

Direct dependency versions are exact and verified legitimate; `pip-audit -r requirements.txt` and `pip-audit -r requirements.lock` both report "No known vulnerabilities found".

## Recommendations

Implemented: generated `requirements.lock` with SHA-256 hashes for all 39 resolved packages (`uv pip compile --generate-hashes --python-version 3.12`), updated `Dockerfile` to install from lock. Remaining low-risk manual hardening: pin GitHub Actions to commit SHAs and base image to digest.
