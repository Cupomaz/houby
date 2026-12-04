#!/bin/sh
set -e

# Apply pending database migrations on startup so the schema is always
# up to date before the application begins serving requests.
# Safe to run repeatedly; Flask-Migrate is idempotent.
flask db upgrade

# Then run the application (exec replaces the shell so signals reach it).
exec "$@"
