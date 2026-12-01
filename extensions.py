"""Flask extensions shared across the application.

Initialised once in ``app.py`` via :func:`init_extensions`.
"""
from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate
from flask_login import LoginManager
from flask_wtf import CSRFProtect
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from sqlalchemy import event


db = SQLAlchemy()
migrate = Migrate()
login_manager = LoginManager()
csrf = CSRFProtect()
limiter = Limiter(key_func=get_remote_address)


def _enable_sqlite_wal(dbapi_connection, connection_record):
    """Turn on WAL journal mode for SQLite databases (no-op for others)."""
    try:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()
    except Exception:
        # Not a SQLite connection (or WAL unsupported) – nothing to do.
        pass


def init_extensions(app):
    """Bind all extensions to the Flask application.

    Configures SQLite WAL mode via a SQLAlchemy connect event so every new
    connection opens in WAL mode automatically.
    """
    db.init_app(app)
    migrate.init_app(app, db)
    login_manager.init_app(app)
    csrf.init_app(app)
    limiter.init_app(app)

    # WAL mód pro SQLite zapněte uvnitř kontextu aplikace, aby bylo
    # db.engine dostupné.
    with app.app_context():
        event.listen(db.engine, "connect", _enable_sqlite_wal)
