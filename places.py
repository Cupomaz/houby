"""Places blueprint: list, create, edit, delete saved places.

All endpoints require login and enforce ownership (no IDOR).
"""
from flask import Blueprint, request, jsonify
from flask_login import login_required, current_user

from extensions import db, limiter
from models import Place, VALID_SPECIES, PLACE_LIMIT_PER_USER, \
    MUSH_WEST, MUSH_SOUTH, MUSH_EAST, MUSH_NORTH

places_bp = Blueprint("places", __name__)


def _place_not_found():
    """Return a 404 that does not reveal whether the place exists."""
    return jsonify({"error": "Místo nebylo nalezeno."}), 404


def _validate_coords(lat, lon):
    """Return a Czech error message if coordinates are out of bounds, else None."""
    try:
        lat = float(lat)
        lon = float(lon)
    except (TypeError, ValueError):
        return "Neplatné souřadnice."
    if not (MUSH_WEST <= lon <= MUSH_EAST):
        return f"Zeměpisná délka musí být mezi {MUSH_WEST} a {MUSH_EAST}."
    if not (MUSH_SOUTH <= lat <= MUSH_NORTH):
        return f"Zeměpisná šířka musí být mezi {MUSH_SOUTH} a {MUSH_NORTH}."
    return None


@places_bp.get("/api/places")
@login_required
def list_places():
    """List the current user's saved places."""
    places = Place.query.filter_by(owner_id=current_user.id).order_by(
        Place.created_at.desc()
    ).all()
    return jsonify({"places": [p.to_dict() for p in places]})


@places_bp.post("/api/places")
@login_required
@limiter.limit("10/minute")
def create_place():
    """Create a new saved place."""
    place_count = Place.query.filter_by(owner_id=current_user.id).count()
    if place_count >= PLACE_LIMIT_PER_USER:
        return jsonify({
            "error": f"Dosáhli jste limitu {PLACE_LIMIT_PER_USER} uložených míst."
        }), 400

    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    private_note = data.get("private_note") or ""
    species = data.get("species") or None
    lat = data.get("lat")
    lon = data.get("lon")

    if not name:
        return jsonify({"error": "Název je povinný."}), 400
    if len(name) > 100:
        return jsonify({"error": "Název může mít maximálně 100 znaků."}), 400
    if private_note and len(private_note) > 1000:
        return jsonify({"error": "Poznámka může mít maximálně 1000 znaků."}), 400

    coord_error = _validate_coords(lat, lon)
    if coord_error:
        return jsonify({"error": coord_error}), 400

    if species is not None and species not in VALID_SPECIES:
        return jsonify({"error": "Neplatný druh huby."}), 400

    place = Place(
        owner_id=current_user.id,
        name=name,
        private_note=private_note,
        species=species,
        lat=float(lat),
        lon=float(lon),
    )
    db.session.add(place)
    db.session.commit()

    return jsonify({"place": place.to_dict()}), 201


@places_bp.patch("/api/places/<int:place_id>")
@login_required
@limiter.limit("10/minute")
def edit_place(place_id):
    """Edit a saved place (name, note, species). Ownership enforced."""
    place = Place.query.filter_by(id=place_id, owner_id=current_user.id).first()
    if not place:
        return _place_not_found()

    data = request.get_json(silent=True) or {}
    name = data.get("name")
    private_note = data.get("private_note")
    species = data.get("species")

    if name is not None:
        name = name.strip()
        if not name:
            return jsonify({"error": "Název je povinný."}), 400
        if len(name) > 100:
            return jsonify({"error": "Název může mít maximálně 100 znaků."}), 400
        place.name = name

    if private_note is not None:
        if len(private_note) > 1000:
            return jsonify({"error": "Poznámka může mít maximálně 1000 znaků."}), 400
        place.private_note = private_note

    if species is not None:
        if species not in VALID_SPECIES:
            return jsonify({"error": "Neplatný druh huby."}), 400
        place.species = species

    db.session.commit()
    return jsonify({"place": place.to_dict()})


@places_bp.delete("/api/places/<int:place_id>")
@login_required
@limiter.limit("10/minute")
def delete_place(place_id):
    """Delete a saved place. Ownership enforced."""
    place = Place.query.filter_by(id=place_id, owner_id=current_user.id).first()
    if not place:
        return _place_not_found()

    db.session.delete(place)
    db.session.commit()
    return jsonify({"status": "smazáno"})
