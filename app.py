"""Flask backend serving the Leaflet frontend and the intersection GeoJSONs.
Triggers /auto-rebuilds the mushroom x forest-age intersection via build.py.
"""
import os
import json
import threading
import time

from flask import Flask, jsonify, send_from_directory, request
from werkzeug.middleware.proxy_fix import ProxyFix

import build as build_mod
import extensions as ext
import models  # noqa: F401  (ensures User and Place models are registered with SQLAlchemy)
import auth
import places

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
    os.environ.get("SESSION_COOKIE_SECURE", "false").lower() == "true"
)

# Za reverzním proxy důvěřujeme hlavičkám X-Forwarded-* (skutečná IP klienta,
# schéma http/https atd.).
app.wsgi_app = ProxyFix(
    app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_port=1, x_prefix=1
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


def _data_fresh():
    meta_path = os.path.join(DATA_DIR, "meta.json")
    if not os.path.exists(meta_path):
        return False
    try:
        mtime = os.path.getmtime(meta_path)
        return (time.time() - mtime) < STALE_SECONDS
    except OSError:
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
@ext.csrf.exempt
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
        debug=os.environ.get("FLASK_DEBUG", "true").lower() == "true",
    )
