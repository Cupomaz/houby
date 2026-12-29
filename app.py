"""Flask backend serving the Leaflet frontend and the intersection GeoJSONs.
Triggers /auto-rebuilds the mushroom x forest-age intersection via build.py.
"""
import os
import json
import logging
import threading
import time

from flask import Flask, jsonify, send_from_directory, request
from flask_login import login_required
from flask_wtf.csrf import CSRFError
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix

import build as build_mod
import extensions as ext
import models  # noqa: F401  (ensures User and Place models are registered with SQLAlchemy)
import auth
import places
from config import PROBABILITY_SOURCE

log = logging.getLogger(__name__)

app = Flask(__name__, static_folder="static", template_folder="static")
HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(HERE, "data")

# --- Konfigurace pro trvalé úložiště (Phase 0 foundation) ---

# Tajný klíč je povinný – bez něj aplikace odmítne startovat.
_secret_key = os.environ.get("SECRET_KEY")
if not _secret_key:
    raise RuntimeError(
        "SECRET_KEY chybí – nastavte proměnnou prostředí SECRET_KEY "
        "před spuštěním aplikace (např. `python -c \"import secrets; "
        "print(secrets.token_hex(32))\"`)."
    )
if len(_secret_key) < 32:
    raise RuntimeError(
        "SECRET_KEY musí mít alespoň 32 znaků. Vygenerujte ji například pomocí "
        "`python -c \"import secrets; print(secrets.token_hex(32))\"`."
    )
app.config["SECRET_KEY"] = _secret_key

# Databáze: proměnná DATABASE_URL, výchozí SQLite soubor v instance/.
instance_dir = os.path.join(HERE, "instance")
os.makedirs(instance_dir, exist_ok=True)
_default_db_uri = f"sqlite:///{os.path.join(instance_dir, 'houby.sqlite')}"
_db_url = os.environ.get("DATABASE_URL") or _default_db_uri
app.config["SQLALCHEMY_DATABASE_URI"] = _db_url
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False

# Bezpečnostní flagy session cookie.
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = (
    os.environ.get("SESSION_COOKIE_SECURE", "true").lower() == "true"
)

# Rate limiter storage (default in-memory; use Redis/file in multi-worker setups).
app.config["RATELIMIT_STORAGE_URI"] = os.environ.get(
    "RATELIMIT_STORAGE_URI", "memory://"
)
app.config["RATELIMIT_HEADERS_ENABLED"] = True

# Za reverzním proxy důvěřujeme hlavičkám X-Forwarded-* POUZE pokud je
# explicitně nakonfigurován počet důvěryhodných proxy (TRUSTED_PROXY_HOPS).
# Při přímém vystavení aplikace (výchozí 0) se X-Forwarded-For ignoruje, takže
# jej klient nemůže zneužít k obejití rate limitu.
try:
    _trusted_proxy_hops = max(0, int(os.environ.get("TRUSTED_PROXY_HOPS", "0")))
except ValueError:
    _trusted_proxy_hops = 0
if _trusted_proxy_hops:
    app.wsgi_app = ProxyFix(
        app.wsgi_app,
        x_for=_trusted_proxy_hops,
        x_proto=_trusted_proxy_hops,
        x_host=_trusted_proxy_hops,
        x_port=_trusted_proxy_hops,
        x_prefix=_trusted_proxy_hops,
    )

# Inicializace Flask rozšíření (db, migrate, login, csrf, limiter).
ext.init_extensions(app)

# Flask-Locker: sessions chráněny před unesením cookie (strong).
ext.login_manager.session_protection = "strong"

# Registrace auth a places modrých tisků.
app.register_blueprint(auth.auth_bp)
app.register_blueprint(places.places_bp)

STALE_SECONDS = 24 * 3600  # rebuild if data older than 24h

_build_thread = None
_build_lock = threading.Lock()

# Globální bezpečnostní hlavičky na všech odpovědích.
_SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; "
        "script-src 'self' https://unpkg.com; "
        "style-src 'self' 'unsafe-inline' https://unpkg.com; "
        "img-src 'self' data: https://unpkg.com https://*.tile.openstreetmap.org; "
        "connect-src 'self'; "
        "font-src 'self' https://unpkg.com; "
        "object-src 'none'; "
        "base-uri 'self'; "
        "frame-ancestors 'none'"
    ),
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
}


@app.after_request
def set_security_headers(response):
    for name, value in _SECURITY_HEADERS.items():
        response.headers.setdefault(name, value)
    return response


def _is_api_request() -> bool:
    return request.path.startswith("/api/")


@app.errorhandler(CSRFError)
def handle_csrf_error(error):
    log.warning("CSRF validation failed on %s", request.path)
    if _is_api_request():
        return jsonify({"error": "Neplatný CSRF token."}), 400
    return "Neplatný CSRF token.", 400


@app.errorhandler(429)
def handle_rate_limit(error):
    if _is_api_request():
        return jsonify({"error": "Příliš mnoho požadavků. Zkuste to později."}), 429
    return "Příliš mnoho požadavků.", 429


@app.errorhandler(HTTPException)
def handle_http_exception(error):
    if _is_api_request():
        return jsonify({"error": "Something went wrong"}), error.code or 500
    return error


@app.errorhandler(Exception)
def handle_unexpected_error(error):
    log.exception("Unhandled exception on %s %s", request.method, request.path)
    if _is_api_request():
        return jsonify({"error": "Something went wrong"}), 500
    return "Something went wrong", 500


def _data_fresh():
    meta_path = os.path.join(DATA_DIR, "meta.json")
    if not os.path.exists(meta_path):
        return False
    try:
        mtime = os.path.getmtime(meta_path)
        if (time.time() - mtime) >= STALE_SECONDS:
            return False
        with open(meta_path) as f:
            meta = json.load(f)
        return isinstance(meta, dict) and meta.get("probabilitySource") == PROBABILITY_SOURCE
    except (OSError, ValueError):
        return False


def _ensure_built():
    """Build data in the background if missing or stale."""
    global _build_thread
    if _data_fresh():
        return
    with _build_lock:
        if _build_thread is not None and _build_thread.is_alive():
            return  # already rebuilding
        _build_thread = threading.Thread(target=build_mod.run_build, daemon=True)
        _build_thread.start()


@app.before_request
def _startup_build():
    _ensure_built()


@app.route("/")
def index():
    return app.send_static_file("index.html")


@app.route("/api/meta")
def meta():
    path = os.path.join(DATA_DIR, "meta.json")
    if not os.path.exists(path):
        return jsonify({"error": "data not built yet"}), 404
    with open(path) as f:
        return jsonify(json.load(f))


@app.route("/api/status")
def status():
    with build_mod._status_lock:
        status = dict(build_mod.BUILD_STATUS)
    return jsonify(status)


@app.route("/api/rebuild", methods=["POST"])
@login_required
@auth.admin_required
@ext.limiter.limit("3 per minute")
def rebuild():
    global _build_thread
    with _build_lock:
        if _build_thread is not None and _build_thread.is_alive():
            return jsonify({"error": "rebuild already running"}), 409
        _build_thread = threading.Thread(target=build_mod.run_build, daemon=True)
        _build_thread.start()
    return jsonify({"status": "rebuild started"})


@app.route("/data/<path:filename>")
def data_file(filename):
    return send_from_directory(DATA_DIR, filename)


if __name__ == "__main__":
    app.run(
        host=os.environ.get("FLASK_HOST", "0.0.0.0"),
        port=int(os.environ.get("FLASK_PORT", 5000)),
        debug=os.environ.get("FLASK_DEBUG", "false").lower() == "true",
    )
