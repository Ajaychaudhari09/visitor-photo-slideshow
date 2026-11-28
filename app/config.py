import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _int(name, default):
    return int(os.environ.get(name, default))


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "")
    DATABASE = os.environ.get("DATABASE_PATH", str(BASE_DIR / "instance" / "slideshow.db"))
    UPLOAD_DIR = os.environ.get("UPLOAD_DIR", str(BASE_DIR / "instance" / "uploads"))

    # Upload rules
    MAX_UPLOAD_MB = float(os.environ.get("MAX_UPLOAD_MB", "5"))
    MAX_PHOTOS_PER_VISITOR = _int("MAX_PHOTOS_PER_VISITOR", 10)
    MAX_DIMENSION = _int("MAX_DIMENSION", 1920)          # longest side, in pixels
    MAX_IMAGE_PIXELS = _int("MAX_IMAGE_PIXELS", 40_000_000)  # decompression-bomb guard

    # Display rules
    SLIDE_SECONDS = _int("SLIDE_SECONDS", 8)
    PHOTO_RETENTION_DAYS = _int("PHOTO_RETENTION_DAYS", 30)
    SHOW_NAMES_ON_DISPLAY = os.environ.get("SHOW_NAMES_ON_DISPLAY", "true").lower() == "true"
    PUBLIC_URL = os.environ.get("PUBLIC_URL", "http://localhost:5000")

    # Cookies and admin
    VISITOR_COOKIE_DAYS = _int("VISITOR_COOKIE_DAYS", 90)
    COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "false").lower() == "true"
    ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")

    # Anything bigger than one photo plus a little overhead is rejected by Flask itself.
    MAX_CONTENT_LENGTH = int((MAX_UPLOAD_MB + 0.1) * 1024 * 1024)
