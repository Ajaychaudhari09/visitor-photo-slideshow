import datetime as dt
import hashlib
import hmac
import os
import secrets
import time
import uuid

from flask import (
    Blueprint,
    abort,
    current_app,
    jsonify,
    redirect,
    render_template,
    request,
    send_from_directory,
    session,
    url_for,
)

from .db import get_db, utc_now, write_tx
from .media import UploadError, process_upload

bp = Blueprint("main", __name__)
VISITOR_COOKIE = "visitor_token"


class _LimitReached(Exception):
    pass


# ---------- helpers ----------

def _err(message, status=400):
    return jsonify(error=message), status


def _hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def _current_visitor():
    token = request.cookies.get(VISITOR_COOKIE)
    if not token:
        return None
    return get_db().execute(
        "SELECT * FROM visitors WHERE token_hash = ?", (_hash(token),)
    ).fetchone()


def _limits():
    cfg = current_app.config
    return {
        "max_photos": cfg["MAX_PHOTOS_PER_VISITOR"],
        "max_mb": cfg["MAX_UPLOAD_MB"],
        "slide_seconds": cfg["SLIDE_SECONDS"],
        "retention_days": cfg["PHOTO_RETENTION_DAYS"],
    }


def _own_photos(visitor_id):
    rows = get_db().execute(
        """SELECT id, created_at FROM photos
           WHERE visitor_id = ? AND deleted_at IS NULL AND hidden = 0
           ORDER BY created_at ASC""",
        (visitor_id,),
    ).fetchall()
    return [{"id": r["id"], "url": f"/media/{r['id']}", "created_at": r["created_at"]} for r in rows]


def _delete_file(stored_name):
    try:
        os.remove(os.path.join(current_app.config["UPLOAD_DIR"], stored_name))
    except FileNotFoundError:
        pass


def _soft_delete(rows, hide=False):
    """Remove the file from disk and mark the row. The row stays for audit."""
    now = utc_now()
    conn = get_db()
    for row in rows:
        _delete_file(row["stored_name"])
        conn.execute(
            "UPDATE photos SET deleted_at = COALESCE(deleted_at, ?), hidden = MAX(hidden, ?) WHERE id = ?",
            (now, 1 if hide else 0, row["id"]),
        )


def _purge_expired():
    """Retention: photos older than PHOTO_RETENTION_DAYS are removed from the wall."""
    days = current_app.config["PHOTO_RETENTION_DAYS"]
    cutoff = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days)).isoformat(timespec="microseconds")
    rows = get_db().execute(
        "SELECT id, stored_name FROM photos WHERE deleted_at IS NULL AND created_at < ?", (cutoff,)
    ).fetchall()
    if rows:
        _soft_delete(rows)


# ---------- pages ----------

@bp.get("/")
def visitor_page():
    return render_template("visitor.html")


@bp.get("/display")
def display_page():
    return render_template("display.html")


# ---------- visitor API ----------

@bp.get("/api/me")
def me():
    visitor = _current_visitor()
    if visitor is None:
        return jsonify(visitor=None, photos=[], limits=_limits())
    return jsonify(
        visitor={"name": visitor["name"], "returning": True},
        photos=_own_photos(visitor["id"]),
        limits=_limits(),
    )


@bp.post("/api/check-in")
def check_in():
    """Creates a visitor (first visit) or updates a returning visitor's name.

    Consent must be given on every check-in. Returning visitors are recognised by
    an HttpOnly cookie that holds a random token; only its SHA-256 hash is stored."""
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not 1 <= len(name) <= 40:
        return _err("Enter a name between 1 and 40 characters.")
    if data.get("consent") is not True:
        return _err("Please tick the box to agree that your photos may be shown on the display.")

    _purge_expired()
    now = utc_now()
    visitor = _current_visitor()
    new_token = None

    with write_tx() as conn:
        if visitor is not None:
            vid = visitor["id"]
            conn.execute(
                "UPDATE visitors SET name = ?, consent_at = ?, last_active_at = ? WHERE id = ?",
                (name, now, now, vid),
            )
        else:
            vid = str(uuid.uuid4())
            new_token = secrets.token_urlsafe(32)
            conn.execute(
                """INSERT INTO visitors (id, name, token_hash, consent_at, created_at, last_active_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (vid, name, _hash(new_token), now, now, now),
            )

    resp = jsonify(
        visitor={"name": name, "returning": visitor is not None},
        photos=_own_photos(vid),
        limits=_limits(),
    )
    if new_token:
        resp.set_cookie(
            VISITOR_COOKIE,
            new_token,
            max_age=current_app.config["VISITOR_COOKIE_DAYS"] * 86400,
            httponly=True,
            samesite="Lax",
            secure=current_app.config["COOKIE_SECURE"],
        )
    return resp


@bp.post("/api/photos")
def upload_photo():
    visitor = _current_visitor()
    if visitor is None:
        return _err("Check in with your name before uploading.", 401)

    cfg = current_app.config
    max_bytes = int(cfg["MAX_UPLOAD_MB"] * 1024 * 1024)
    upload = request.files.get("photo")
    if upload is None:
        return _err("Choose a photo to upload.")

    # Fast rejection before decoding. The authoritative check is repeated inside the write lock below.
    vid = visitor["id"]
    limit = cfg["MAX_PHOTOS_PER_VISITOR"]
    if len(_own_photos(vid)) >= limit:
        return _err(f"You can add up to {limit} photos. Remove one to add another.", 409)

    raw = upload.stream.read(max_bytes + 1)
    try:
        clean = process_upload(raw, upload.filename or "", max_bytes, cfg["MAX_DIMENSION"])
    except UploadError as exc:
        return _err(exc.message, exc.status)

    photo_id = str(uuid.uuid4())
    stored_name = f"{photo_id}{clean.ext}"
    path = os.path.join(cfg["UPLOAD_DIR"], stored_name)
    with open(path, "wb") as fh:
        fh.write(clean.data)

    now = utc_now()
    try:
        with write_tx() as conn:
            count = conn.execute(
                "SELECT COUNT(*) FROM photos WHERE visitor_id = ? AND deleted_at IS NULL AND hidden = 0",
                (vid,),
            ).fetchone()[0]
            if count >= limit:
                raise _LimitReached()
            conn.execute(
                """INSERT INTO photos (id, visitor_id, stored_name, mime, width, height, size_bytes, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (photo_id, vid, stored_name, clean.mime, clean.width, clean.height, len(clean.data), now),
            )
            # Bumping last_active_at tells the display to bring this visitor's photos forward.
            conn.execute("UPDATE visitors SET last_active_at = ? WHERE id = ?", (now, vid))
    except _LimitReached:
        _delete_file(stored_name)
        return _err(f"You can add up to {limit} photos. Remove one to add another.", 409)
    except Exception:
        _delete_file(stored_name)
        raise

    return jsonify(photo={"id": photo_id, "url": f"/media/{photo_id}", "created_at": now}), 201


@bp.delete("/api/photos/<photo_id>")
def delete_photo(photo_id):
    visitor = _current_visitor()
    if visitor is None:
        return _err("Not checked in.", 401)
    row = get_db().execute(
        "SELECT * FROM photos WHERE id = ? AND visitor_id = ? AND deleted_at IS NULL",
        (photo_id, visitor["id"]),
    ).fetchone()
    if row is None:
        return _err("Photo not found.", 404)
    _soft_delete([row])
    return jsonify(ok=True)


@bp.delete("/api/me/photos")
def delete_all_my_photos():
    visitor = _current_visitor()
    if visitor is None:
        return _err("Not checked in.", 401)
    rows = get_db().execute(
        "SELECT * FROM photos WHERE visitor_id = ? AND deleted_at IS NULL", (visitor["id"],)
    ).fetchall()
    _soft_delete(rows)
    return jsonify(ok=True, removed=len(rows))


# ---------- public display API ----------

@bp.get("/api/slideshow")
def slideshow():
    _purge_expired()
    rows = get_db().execute(
        """SELECT p.id, p.created_at, p.visitor_id, v.name, v.last_active_at
           FROM photos p JOIN visitors v ON v.id = p.visitor_id
           WHERE p.deleted_at IS NULL AND p.hidden = 0
           ORDER BY p.created_at ASC"""
    ).fetchall()
    show_names = current_app.config["SHOW_NAMES_ON_DISPLAY"]
    photos = [
        {
            "id": r["id"],
            "url": f"/media/{r['id']}",
            "created_at": r["created_at"],
            "visitor_id": r["visitor_id"],
            "visitor_name": r["name"] if show_names else None,
            "visitor_active_at": r["last_active_at"],
        }
        for r in rows
    ]
    return jsonify(
        slide_seconds=current_app.config["SLIDE_SECONDS"],
        public_url=current_app.config["PUBLIC_URL"],
        photos=photos,
    )


@bp.get("/media/<photo_id>")
def media(photo_id):
    row = get_db().execute(
        "SELECT stored_name, mime FROM photos WHERE id = ? AND deleted_at IS NULL AND hidden = 0",
        (photo_id,),
    ).fetchone()
    if row is None:
        abort(404)
    resp = send_from_directory(
        current_app.config["UPLOAD_DIR"], row["stored_name"], mimetype=row["mime"]
    )
    resp.headers["Cache-Control"] = "private, max-age=300"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp


# ---------- admin (moderation) ----------

@bp.get("/admin")
def admin():
    if not session.get("admin"):
        return render_template("admin.html", logged_in=False,
                               enabled=bool(current_app.config["ADMIN_PASSWORD"]))
    rows = get_db().execute(
        """SELECT p.id, p.created_at, p.hidden, p.deleted_at, v.name
           FROM photos p JOIN visitors v ON v.id = p.visitor_id
           ORDER BY p.created_at DESC LIMIT 200"""
    ).fetchall()
    return render_template("admin.html", logged_in=True, enabled=True, photos=rows)


@bp.post("/admin/login")
def admin_login():
    expected = current_app.config["ADMIN_PASSWORD"]
    supplied = request.form.get("password", "")
    if expected and hmac.compare_digest(supplied.encode(), expected.encode()):
        session.clear()
        session["admin"] = True
        return redirect(url_for("main.admin"))
    time.sleep(1)  # slows down password guessing
    return render_template("admin.html", logged_in=False, enabled=bool(expected),
                           error="That password is not correct.")


@bp.post("/admin/logout")
def admin_logout():
    session.clear()
    return redirect(url_for("main.admin"))


@bp.post("/admin/photos/<photo_id>/remove")
def admin_remove(photo_id):
    if not session.get("admin"):
        abort(403)
    row = get_db().execute("SELECT * FROM photos WHERE id = ?", (photo_id,)).fetchone()
    if row is None:
        abort(404)
    _soft_delete([row], hide=True)
    return redirect(url_for("main.admin"))
