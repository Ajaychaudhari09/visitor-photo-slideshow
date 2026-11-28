import hashlib
import hmac
import io
import os
import re
import secrets
import time
import uuid
from collections import defaultdict, deque
from pathlib import Path
from threading import Lock
from typing import Tuple

from PIL import Image, ImageOps, UnidentifiedImageError

CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]+")
WHITESPACE_RE = re.compile(r"\s+")
PIN_RE = re.compile(r"^\d{4}$")

MIME_TO_FORMAT = {
    "image/jpeg": ("JPEG", ".jpg"),
    "image/png": ("PNG", ".png"),
    "image/webp": ("WEBP", ".webp"),
}


class SecurityValidationError(ValueError):
    """Raised when input fails security or validation checks."""


def sanitize_display_name(raw_name: str) -> Tuple[str, str]:
    cleaned = CONTROL_CHARS_RE.sub("", raw_name or "")
    cleaned = WHITESPACE_RE.sub(" ", cleaned).strip()
    if len(cleaned) < 1 or len(cleaned) > 60:
        raise SecurityValidationError("Visitor name must be between 1 and 60 characters.")
    return cleaned, cleaned.casefold()


def normalize_or_generate_pin(raw_pin: str | None) -> Tuple[str, bool]:
    """Return (4-digit pin, was_generated). Raises if user-supplied PIN is invalid."""
    if raw_pin is None or not raw_pin.strip():
        pin = f"{secrets.randbelow(10000):04d}"
        return pin, True
    pin = raw_pin.strip()
    if not PIN_RE.match(pin):
        raise SecurityValidationError("PIN must be exactly 4 digits (0000-9999).")
    return pin, False


def hash_pin(pin: str, pepper: str) -> str:
    return hmac.new(pepper.encode("utf-8"), pin.encode("utf-8"), hashlib.sha256).hexdigest()


def hash_ip(ip_address: str, pepper: str) -> str:
    return hmac.new(pepper.encode("utf-8"), (ip_address or "unknown").encode("utf-8"), hashlib.sha256).hexdigest()[:16]


def detect_magic_mime(data: bytes) -> str:
    if len(data) < 12:
        raise SecurityValidationError("File is too small to be a valid image.")
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    raise SecurityValidationError("Unsupported or spoofed file type. Only JPEG, PNG, and WebP are allowed.")


def validate_and_strip_image(
    raw_bytes: bytes,
    max_bytes: int,
    allowed_mimes: tuple[str, ...],
) -> Tuple[bytes, str, str, int, int]:
    """
    Validate file size, magic bytes, and full image decode.
    Applies EXIF orientation, then strips all EXIF/GPS metadata by re-encoding clean pixels.
    Returns: (clean_bytes, mime_type, extension, width, height)
    """
    if not raw_bytes:
        raise SecurityValidationError("Empty file uploaded.")
    if len(raw_bytes) > max_bytes:
        limit_mb = max_bytes // (1024 * 1024)
        raise SecurityValidationError(f"File exceeds maximum size of {limit_mb} MB.")

    detected_mime = detect_magic_mime(raw_bytes)
    if detected_mime not in allowed_mimes:
        raise SecurityValidationError(f"MIME type {detected_mime} is not enabled.")

    pil_format, ext = MIME_TO_FORMAT[detected_mime]

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            if img.width <= 0 or img.height <= 0 or img.width * img.height > 40_000_000:
                raise SecurityValidationError("Image dimensions are invalid or exceed 40 megapixels.")

            if pil_format == "JPEG" and img.mode not in ("RGB", "L"):
                clean_img = img.convert("RGB")
            elif pil_format == "PNG" and img.mode not in ("RGB", "RGBA", "L", "LA"):
                clean_img = img.convert("RGBA")
            elif pil_format == "WEBP" and img.mode not in ("RGB", "RGBA"):
                clean_img = img.convert("RGBA")
            else:
                clean_img = img.copy()

            width, height = clean_img.size
            out = io.BytesIO()
            save_kwargs = {"quality": 90} if pil_format in ("JPEG", "WEBP") else {"optimize": True}
            clean_img.save(out, format=pil_format, **save_kwargs)
            return out.getvalue(), detected_mime, ext, width, height
    except SecurityValidationError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise SecurityValidationError("Corrupted or invalid image payload.") from exc


def atomic_write_image(upload_dir: Path, clean_bytes: bytes, ext: str) -> str:
    """Write image using a UUID filename and atomic rename to prevent path traversal and partial reads."""
    upload_dir.mkdir(parents=True, exist_ok=True)
    photo_uuid = str(uuid.uuid4())
    filename = f"{photo_uuid}{ext}"
    tmp_path = upload_dir / f".{filename}.tmp"
    final_path = upload_dir / filename
    with open(tmp_path, "wb") as f:
        f.write(clean_bytes)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp_path, final_path)
    return filename


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                return False
            q.append(now)
            return True
