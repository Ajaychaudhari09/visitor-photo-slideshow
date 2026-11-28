import io

import pytest
from PIL import Image

from app import create_app


@pytest.fixture
def app(tmp_path):
    application = create_app({
        "TESTING": True,
        "DATABASE": str(tmp_path / "test.db"),
        "UPLOAD_DIR": str(tmp_path / "uploads"),
        "ADMIN_PASSWORD": "test-admin-pass",
        "MAX_PHOTOS_PER_VISITOR": 3,
        "MAX_UPLOAD_MB": 1,
        "PUBLIC_URL": "http://test.local",
        "SLIDE_SECONDS": 8,
    })
    return application


@pytest.fixture
def client(app):
    return app.test_client()


def make_png(size=(64, 48), color=(200, 30, 30)):
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, "PNG")
    return buf.getvalue()


def make_jpeg_with_exif(size=(80, 60)):
    exif = Image.Exif()
    exif[0x010F] = "SecretCameraMake"  # EXIF "Make" tag, stands in for private metadata
    buf = io.BytesIO()
    Image.new("RGB", size, (10, 200, 10)).save(buf, "JPEG", exif=exif)
    return buf.getvalue()


def upload(client, data, filename="photo.png"):
    return client.post(
        "/api/photos",
        data={"photo": (io.BytesIO(data), filename)},
        content_type="multipart/form-data",
    )


def check_in(client, name="Asha", consent=True):
    return client.post("/api/check-in", json={"name": name, "consent": consent})
