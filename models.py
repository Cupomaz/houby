"""User and place models for email/password accounts and saved places."""
import json
import os
from datetime import datetime, timezone

from werkzeug.security import check_password_hash, generate_password_hash
from flask_login import UserMixin

from extensions import db

HERE = os.path.dirname(os.path.abspath(__file__))

# Data bounds for the Czech Republic (AGENTS.md hard rule).
MUSH_WEST, MUSH_SOUTH = 12.04, 48.40
MUSH_EAST, MUSH_NORTH = 19.12, 51.06

# Max number of saved places per user.
PLACE_LIMIT_PER_USER = 50

# Valid mushroom species names (from static/mushrooms.json).
with open(os.path.join(HERE, "static", "mushrooms.json")) as _f:
    VALID_SPECIES = {m["name"] for m in json.load(_f)}


class User(UserMixin, db.Model):
    """Registered user with email and hashed password."""

    __tablename__ = "user"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    places = db.relationship("Place", backref="owner", lazy="dynamic", cascade="all, delete-orphan")

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "email": self.email,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }

    def __repr__(self) -> str:
        return f"<User {self.email}>"


class Place(db.Model):
    """A saved place owned by a user."""

    __tablename__ = "place"

    id = db.Column(db.Integer, primary_key=True)
    owner_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    name = db.Column(db.String(100), nullable=False)
    private_note = db.Column(db.String(1000), nullable=True)
    species = db.Column(db.String(100), nullable=True)
    lat = db.Column(db.Float, nullable=False)
    lon = db.Column(db.Float, nullable=False)
    created_at = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )

    def validate(self) -> str | None:
        """Return an error message (Czech) if the place is invalid, else None."""
        if not self.name or not self.name.strip():
            return "Název je povinný."
        if len(self.name) > 100:
            return "Název může mít maximálně 100 znaků."
        if self.private_note is not None and len(self.private_note) > 1000:
            return "Poznámka může mít maximálně 1000 znaků."
        if self.species is not None and self.species not in VALID_SPECIES:
            return "Neplatný druh huby."
        if not (MUSH_WEST <= self.lon <= MUSH_EAST):
            return f"Zeměpisná délka musí být mezi {MUSH_WEST} a {MUSH_EAST}."
        if not (MUSH_SOUTH <= self.lat <= MUSH_NORTH):
            return f"Zeměpisná šířka musí být mezi {MUSH_SOUTH} a {MUSH_NORTH}."
        return None

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "private_note": self.private_note or "",
            "species": self.species or "",
            "lat": self.lat,
            "lon": self.lon,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }

    def __repr__(self) -> str:
        return f"<Place {self.id} {self.name!r} ({self.lat}, {self.lon})>"
