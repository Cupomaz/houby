# SSRF Security Report

## Status: PASS

## Findings

- The only outbound requests are in `classify.py` (`requests.get(CHMI_URL)`) and `tiles.py` (`sess.get(WMTS_BASE, params=...)`).
- Both URLs come from hardcoded constants in `config.py` (`https://data-provider.chmi.cz/...`, `https://geoportal.lesycr.cz/...`).
- No endpoint accepts a URL, hostname, redirect target, webhook URL, or image proxy parameter from users.

## What's at risk

No SSRF vector found. User input cannot influence outbound request targets.

## What's already secure

Outbound targets are fixed HTTPS external services; `/data/<path>` only serves local files via `send_from_directory` and does not fetch URLs.

## Recommendations

No changes required. If user-provided URL fetching is added later, implement scheme restriction, DNS resolution, and private IP blocking before requests.
