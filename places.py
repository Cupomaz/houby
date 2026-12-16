"""Places blueprint: list, create, edit, delete saved places.

All endpoints require login and enforce ownership (no IDOR).
"""
from datetime import datetime, timezone

from flask import Blueprint, request, jsonify
from flask_login import login_required, current_user

from extensions import db, limiter
from models import Place, HarvestEntry, VALID_SPECIES, PLACE_LIMIT_PER_USER, \
    HARVEST_ENTRY_LIMIT_PER_PLACE, MUSH_WEST, MUSH_SOUTH, MUSH_EAST, MUSH_NORTH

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

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Neplatný požadavek."}), 400
    raw_name = data.get("name")
    name = raw_name.strip() if isinstance(raw_name, str) else ""
    private_note = data.get("private_note")
    if private_note is None:
        private_note = ""
    elif not isinstance(private_note, str):
        return jsonify({"error": "Neplatná poznámka."}), 400
    species = data.get("species") or None
    if species is not None and not isinstance(species, str):
        return jsonify({"error": "Neplatný druh huby."}), 400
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

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Neplatný požadavek."}), 400
    name = data.get("name")
    private_note = data.get("private_note")
    species = data.get("species")

    if name is not None:
        if not isinstance(name, str):
            return jsonify({"error": "Název je povinný."}), 400
        name = name.strip()
        if not name:
            return jsonify({"error": "Název je povinný."}), 400
        if len(name) > 100:
            return jsonify({"error": "Název může mít maximálně 100 znaků."}), 400
        place.name = name

    if private_note is not None:
        if not isinstance(private_note, str):
            return jsonify({"error": "Neplatná poznámka."}), 400
        if len(private_note) > 1000:
            return jsonify({"error": "Poznámka může mít maximálně 1000 znaků."}), 400
        place.private_note = private_note

    if species is not None:
        if not isinstance(species, str) or species not in VALID_SPECIES:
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


@places_bp.get("/api/places/<int:place_id>")
@login_required
def get_place(place_id):
    """Get a single saved place. Ownership enforced."""
    place = Place.query.filter_by(id=place_id, owner_id=current_user.id).first()
    if not place:
        return _place_not_found()
    return jsonify({"place": place.to_dict()})


def _place_or_404(place_id):
    """Return the place owned by the current user, or a 404 that does not
    reveal whether the place exists (no IDOR)."""
    place = Place.query.filter_by(id=place_id, owner_id=current_user.id).first()
    if not place:
        return None, _place_not_found()
    return place, None


def _entry_or_404(place, entry_id):
    """Return the harvest entry belonging to the place, or a 404."""
    entry = HarvestEntry.query.filter_by(id=entry_id, place_id=place.id).first()
    if not entry:
        return None, (jsonify({"error": "Záznam o sklizni nebyl nalezen."}), 404)
    return entry, None


def _parse_date(value):
    """Parse an ISO date string into a date, or return None if invalid."""
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        return None


@places_bp.get("/api/places/<int:place_id>/harvest")
@login_required
def list_harvest_entries(place_id):
    """List harvest entries for a place (newest first). Ownership enforced."""
    place, err = _place_or_404(place_id)
    if err:
        return err
    entries = (
        place.harvest_entries.order_by(HarvestEntry.entry_date.desc())
        .all()
    )
    return jsonify({"entries": [e.to_dict() for e in entries]})


@places_bp.post("/api/places/<int:place_id>/harvest")
@login_required
@limiter.limit("10/minute")
def create_harvest_entry(place_id):
    """Create a harvest entry for a place. Ownership and per-place limit enforced."""
    place, err = _place_or_404(place_id)
    if err:
        return err

    entry_count = place.harvest_entries.count()
    if entry_count >= HARVEST_ENTRY_LIMIT_PER_PLACE:
        return jsonify({
            "error": f"Dosáhli jste limitu {HARVEST_ENTRY_LIMIT_PER_PLACE} záznamů o sklizni pro toto místo."
        }), 400

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Neplatný požadavek."}), 400
    entry_date = _parse_date(data.get("date"))
    rating = data.get("rating")
    note = data.get("note") or None

    if entry_date is None:
        return jsonify({"error": "Datum je povinné a musí být ve formátu RRRR-MM-DD."}), 400
    today = datetime.now(timezone.utc).date()
    if entry_date > today:
        return jsonify({"error": "Datum nemůže být v budoucnosti."}), 400
    if isinstance(rating, bool):
        rating = None
    else:
        try:
            rating = int(rating)
        except (TypeError, ValueError):
            rating = None
    if rating is None or not (1 <= rating <= 5):
        return jsonify({"error": "Hodnocení musí být v rozmezí 1 až 5."}), 400
    if note is not None and not isinstance(note, str):
        return jsonify({"error": "Neplatná poznámka."}), 400
    if note is not None and len(note) > 500:
        return jsonify({"error": "Poznámka může mít maximálně 500 znaků."}), 400

    entry = HarvestEntry(
        place_id=place.id,
        entry_date=entry_date,
        rating=rating,
        note=note,
    )
    db.session.add(entry)
    db.session.commit()
    return jsonify({"entry": entry.to_dict()}), 201


@places_bp.get("/api/places/<int:place_id>/harvest/<int:entry_id>")
@login_required
def get_harvest_entry(place_id, entry_id):
    """Get a single harvest entry for editing. Ownership enforced via place."""
    place, err = _place_or_404(place_id)
    if err:
        return err
    entry, err = _entry_or_404(place, entry_id)
    if err:
        return err
    return jsonify({"entry": entry.to_dict()})


@places_bp.patch("/api/places/<int:place_id>/harvest/<int:entry_id>")
@login_required
@limiter.limit("10/minute")
def edit_harvest_entry(place_id, entry_id):
    """Edit a harvest entry (date, rating, note). Ownership enforced via place."""
    place, err = _place_or_404(place_id)
    if err:
        return err
    entry, err = _entry_or_404(place, entry_id)
    if err:
        return err

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Neplatný požadavek."}), 400

    if "date" in data:
        entry_date = _parse_date(data.get("date"))
        if entry_date is None:
            return jsonify({"error": "Datum je povinné a musí být ve formátu RRRR-MM-DD."}), 400
        today = datetime.now(timezone.utc).date()
        if entry_date > today:
            return jsonify({"error": "Datum nemůže být v budoucnosti."}), 400
        entry.entry_date = entry_date

    if "rating" in data:
        raw_rating = data.get("rating")
        if isinstance(raw_rating, bool):
            rating = None
        else:
            try:
                rating = int(raw_rating)
            except (TypeError, ValueError):
                rating = None
        if rating is None or not (1 <= rating <= 5):
            return jsonify({"error": "Hodnocení musí být v rozmezí 1 až 5."}), 400
        entry.rating = rating

    if "note" in data:
        note = data.get("note") or None
        if note is not None and not isinstance(note, str):
            return jsonify({"error": "Neplatná poznámka."}), 400
        if note is not None and len(note) > 500:
            return jsonify({"error": "Poznámka může mít maximálně 500 znaků."}), 400
        entry.note = note

    db.session.commit()
    return jsonify({"entry": entry.to_dict()})


@places_bp.delete("/api/places/<int:place_id>/harvest/<int:entry_id>")
@login_required
@limiter.limit("10/minute")
def delete_harvest_entry(place_id, entry_id):
    """Delete a harvest entry. Ownership enforced via place."""
    place, err = _place_or_404(place_id)
    if err:
        return err
    entry, err = _entry_or_404(place, entry_id)
    if err:
        return err

    db.session.delete(entry)
    db.session.commit()
    return jsonify({"status": "smazáno"})
