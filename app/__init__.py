import os
import secrets

from flask import Flask, jsonify, request
from PIL import Image

from . import db
from .config import Config
from .routes import bp


def create_app(overrides=None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if overrides:
        app.config.update(overrides)
    # Recalculate the request limit so overrides (used in tests) take effect.
    app.config["MAX_CONTENT_LENGTH"] = int((app.config["MAX_UPLOAD_MB"] + 0.1) * 1024 * 1024)

    # The session secret must come from the environment in production. A random
    # value is used only as a fallback for local runs, and it changes on restart.
    if not app.config["SECRET_KEY"]:
        app.config["SECRET_KEY"] = secrets.token_urlsafe(32)
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
    app.config["SESSION_COOKIE_SECURE"] = app.config["COOKIE_SECURE"]

    os.makedirs(os.path.dirname(app.config["DATABASE"]), exist_ok=True)
    os.makedirs(app.config["UPLOAD_DIR"], exist_ok=True)
    Image.MAX_IMAGE_PIXELS = app.config["MAX_IMAGE_PIXELS"]

    app.teardown_appcontext(db.close_db)
    with app.app_context():
        db.init_db()

    app.register_blueprint(bp)

    @app.errorhandler(413)
    def too_large(_e):
        return jsonify(error="That upload is too large. Check the size limit and try again."), 413

    @app.after_request
    def security_headers(resp):
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "same-origin")
        if request.path.startswith("/api/"):
            resp.headers.setdefault("Cache-Control", "no-store")
        return resp

    return app
