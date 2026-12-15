# DEPENDENCIES Fix Plan

## Changes

- `requirements.txt` — retained exact `==` pins.
- `Dockerfile` — install dependencies from hash-pinned `requirements.lock`; set `FLASK_DEBUG=false`.
- `.github/workflows/docker-publish.yml` — manual follow-up: pin actions to commit SHAs.

## New files

- `requirements.lock` — uv-compiled hash-pinned lock of all 39 direct+transitive packages.

## Verification goals

After implementation, ALL of these must be true:

- [x] Every direct dependency verified on official PyPI registry with exact versions
- [x] Exact versions pinned in `requirements.txt` (no `^`/`~`)
- [x] Lock file committed (`requirements.lock` with hashes)
- [x] `pip-audit -r requirements.txt` and `pip-audit -r requirements.lock` show no known vulnerabilities
- [x] Lock installs successfully in a clean Python 3.12 virtualenv

## Manual verification (for the human)

- Pin GitHub Actions to commit SHAs and Docker base image to digest before production release.
- Re-run `uvx pip-audit -r requirements.lock` in CI after dependency updates.
