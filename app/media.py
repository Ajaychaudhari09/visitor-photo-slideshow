"""Photo validation and cleaning.

Rules applied to every upload:
1. Size is capped before decoding.
2. The file extension must be .jpg/.jpeg/.png/.webp, AND the file's real content
   must decode as that format (the extension and the browser's MIME type are not trusted).
3. Corrupt files and decompression bombs are rejected.
4. The image is re-encoded. This strips EXIF metadata (GPS location, camera serial
   numbers) and applies the camera's rotation so photos display upright.
"""

import io
import os
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError


class UploadError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


@dataclass
class CleanImage:
    data: bytes
    mime: str
    ext: str
    width: int
    height: int


# Pillow format name -> (MIME type, extensions allowed for it, extension to store)
FORMATS = {
    "JPEG": ("image/jpeg", {".jpg", ".jpeg"}, ".jpg"),
    "PNG": ("image/png", {".png"}, ".png"),
    "WEBP": ("image/webp", {".webp"}, ".webp"),
}


def process_upload(raw: bytes, filename: str, max_bytes: int, max_dim: int) -> CleanImage:
    if not raw:
        raise UploadError("The file is empty.")
    if len(raw) > max_bytes:
        raise UploadError(f"Each photo must be {max_bytes // (1024 * 1024)} MB or smaller.", 413)

    ext = os.path.splitext(filename or "")[1].lower()

    try:
        with Image.open(io.BytesIO(raw)) as probe:
            probe.verify()  # catches truncated or corrupt files
        with Image.open(io.BytesIO(raw)) as img:
            fmt = img.format
            if fmt not in FORMATS:
                raise UploadError("Only JPG, PNG, and WEBP photos are allowed.")
            mime, allowed_exts, out_ext = FORMATS[fmt]
            if ext not in allowed_exts:
                raise UploadError("The file name does not match the photo's real format.")

            img.load()
            img = ImageOps.exif_transpose(img)  # honour rotation before metadata is dropped
            img.thumbnail((max_dim, max_dim))
            if fmt == "JPEG" and img.mode not in ("RGB", "L"):
                img = img.convert("RGB")

            out = io.BytesIO()
            save_kwargs = {"quality": 88} if fmt in ("JPEG", "WEBP") else {}
            # No exif= argument is passed, so no metadata is written back.
            img.save(out, format=fmt, **save_kwargs)
            return CleanImage(out.getvalue(), mime, out_ext, img.width, img.height)
    except UploadError:
        raise
    except Image.DecompressionBombError:
        raise UploadError("This photo is too large to process. Try a smaller one.", 413)
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError):
        raise UploadError("That file is not a valid JPG, PNG, or WEBP photo.")
