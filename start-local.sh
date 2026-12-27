SECRET_KEY="$(openssl rand -hex 32)" \
SESSION_COOKIE_SECURE=false \
docker compose up --build -d