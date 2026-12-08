"""Authentication blueprint: register, login, logout, /api/me."""
from flask import Blueprint, request, jsonify
from flask_login import login_user, logout_user, current_user
from flask_wtf.csrf import generate_csrf

from extensions import db, csrf, limiter, login_manager
from models import User

auth_bp = Blueprint("auth", __name__)


def _normalize_email(value) -> str:
    """Trim and lowercase an email address."""
    return (value or "").strip().lower()


def _login_email_key() -> str:
    """Rate-limit key for login: per email when provided, else per IP."""
    data = request.get_json(silent=True) or {}
    email = _normalize_email(data.get("email"))
    return email or request.remote_addr


@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))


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
@limiter.limit("3/minute")
def register():
    """Create a new account and log the user in."""
    data = request.get_json(silent=True) or {}
    email = _normalize_email(data.get("email"))
    password = data.get("password") or ""

    if not email:
        return jsonify({"error": "E-mail je povinný."}), 400
    if len(password) < 10:
        return jsonify({"error": "Heslo musí mít alespoň 10 znaků."}), 400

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
@limiter.limit("5/minute")
@limiter.limit("3/minute", key_func=_login_email_key)
def login():
    """Log in with email and password."""
    data = request.get_json(silent=True) or {}
    email = _normalize_email(data.get("email"))
    password = data.get("password") or ""

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return _auth_error()

    login_user(user)
    return jsonify({
        "user": user.to_dict(),
        "csrf_token": generate_csrf(),
    })


@auth_bp.post("/api/auth/logout")
def logout():
    """Log out the current user."""
    if not current_user.is_authenticated:
        return jsonify({"error": "Neautorizováno. Nejste přihlášeni."}), 401
    logout_user()
    return jsonify({"status": "odhlášeno"})
