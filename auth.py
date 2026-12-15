"""Authentication blueprint: register, login, logout, /api/me."""
import os
from functools import wraps

from flask import Blueprint, request, jsonify
from flask_login import login_user, logout_user, current_user, login_required
from flask_wtf.csrf import generate_csrf

from extensions import db, csrf, limiter, login_manager
from models import User

auth_bp = Blueprint("auth", __name__)


def _normalize_email(value) -> str:
    """Trim and lowercase an email address."""
    if not isinstance(value, str):
        return ""
    return value.strip().lower()


def _json_body():
    """Return the JSON body as a dict, or an empty dict for invalid input."""
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def _login_email_key() -> str:
    """Rate-limit key for login: per IP + email to avoid global account lockout."""
    data = _json_body()
    email = _normalize_email(data.get("email"))
    ip = request.remote_addr or "unknown"
    return f"{ip}|{email}" if email else ip


def _failed_login(response) -> bool:
    """Count only failed login attempts against the rate limit."""
    return response.status_code == 401


def is_admin(user=None) -> bool:
    """Return True if the authenticated user is listed in ADMIN_EMAILS."""
    user = user if user is not None else current_user
    if not getattr(user, "is_authenticated", False):
        return False
    raw = os.environ.get("ADMIN_EMAILS", "")
    admins = {e.strip().lower() for e in raw.split(",") if e.strip()}
    return bool(admins) and (getattr(user, "email", "") or "").lower() in admins


def admin_required(fn):
    """Require an authenticated admin user; return 403 for non-admin users."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if not current_user.is_authenticated:
            return jsonify({"error": "Neautorizováno. Nejste přihlášeni."}), 401
        if not is_admin(current_user):
            return jsonify({"error": "Přístup zamítnut."}), 403
        return fn(*args, **kwargs)
    return wrapper


@login_manager.user_loader
def load_user(user_id):
    try:
        return db.session.get(User, int(user_id))
    except (TypeError, ValueError):
        return None


@login_manager.unauthorized_handler
def unauthorized():
    return jsonify({"error": "Neautorizováno. Nejste přihlášeni."}), 401


@auth_bp.get("/api/me")
def me():
    """Return the current user (or null) plus a CSRF token."""
    if current_user.is_authenticated:
        return jsonify({
            "user": current_user.to_dict(),
            "csrf_token": generate_csrf(),
        })
    return jsonify({
        "user": None,
        "csrf_token": generate_csrf(),
    })


def _auth_error():
    """Identical message for unknown email and wrong password (no enumeration)."""
    return jsonify({"error": "Neplatný e-mail nebo heslo."}), 401


@auth_bp.post("/api/auth/register")
@limiter.limit("10 per 15 minutes")
@limiter.limit("3 per minute")
def register():
    """Create a new account and log the user in."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Neplatný požadavek."}), 400
    email = _normalize_email(data.get("email"))
    password = data.get("password") or ""

    if not email:
        return jsonify({"error": "E-mail je povinný."}), 400
    if not isinstance(password, str):
        return jsonify({"error": "Neplatné heslo."}), 400
    if len(password) < 10:
        return jsonify({"error": "Heslo musí mít alespoň 10 znaků."}), 400
    if len(password) > 1024:
        return jsonify({"error": "Heslo je příliš dlouhé."}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "Uživatel s tímto e-mailem již existuje."}), 400

    user = User(email=email)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    login_user(user)
    return jsonify({
        "user": user.to_dict(),
        "csrf_token": generate_csrf(),
    }), 201


@auth_bp.post("/api/auth/login")
@limiter.limit("10 per 15 minutes", deduct_when=_failed_login)
@limiter.limit("5 per 15 minutes", key_func=_login_email_key, deduct_when=_failed_login)
def login():
    """Log in with email and password."""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return _auth_error()
    email = _normalize_email(data.get("email"))
    password = data.get("password") or ""
    if not isinstance(password, str):
        return _auth_error()

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return _auth_error()

    login_user(user)
    return jsonify({
        "user": user.to_dict(),
        "csrf_token": generate_csrf(),
    })


@auth_bp.post("/api/auth/logout")
@login_required
def logout():
    """Log out the current user."""
    logout_user()
    return jsonify({"status": "odhlášeno"})
