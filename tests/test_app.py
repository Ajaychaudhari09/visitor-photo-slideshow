import io
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

# Configure isolated test environment before importing app
_TMP_DIR = tempfile.TemporaryDirectory()
os.environ["DATABASE_PATH"] = str(Path(_TMP_DIR.name) / "test_slideshow.db")
os.environ["UPLOAD_DIR"] = str(Path(_TMP_DIR.name) / "uploads")
os.environ["UPLOAD_RATE_LIMIT_PER_MINUTE"] = "200"
os.environ["VISITOR_TOKEN_PEPPER"] = "test-pepper-12345"

from app.main import app  # noqa: E402


def make_test_image(fmt: str = "JPEG", color=(245, 158, 11), with_exif: bool = False) -> bytes:
    img = Image.new("RGB", (120, 80), color=color)
    buf = io.BytesIO()
    if with_exif and fmt == "JPEG":
        exif = img.getexif()
        exif[0x010F] = "TestCameraMake"  # Make tag
        exif[0x0131] = "SecretGPSDevice"  # Software tag
        img.save(buf, format="JPEG", exif=exif.tobytes())
    else:
        img.save(buf, format=fmt)
    return buf.getvalue()


class VisitorSlideshowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._ctx = TestClient(app)
        cls.client = cls._ctx.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls._ctx.__exit__(None, None, None)
        _TMP_DIR.cleanup()

    def test_01_consent_required(self):
        img = make_test_image()
        res = self.client.post(
            "/api/upload",
            data={"name": "Alice", "consent": "false"},
            files={"files": ("photo.jpg", img, "image/jpeg")},
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("consent", res.json()["detail"].lower())

    def test_02_magic_bytes_rejects_spoofed_file(self):
        fake_jpg = b"<?php echo 'hacked'; ?>"
        res = self.client.post(
            "/api/upload",
            data={"name": "Mallory", "consent": "true"},
            files={"files": ("evil.jpg", fake_jpg, "image/jpeg")},
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("unsupported", res.json()["detail"].lower())

    def test_03_exif_metadata_stripped_on_save(self):
        img_with_exif = make_test_image("JPEG", with_exif=True)
        res = self.client.post(
            "/api/upload",
            data={"name": "PrivacyGuest", "pin": "1111", "consent": "true"},
            files={"files": ("camera.jpg", img_with_exif, "image/jpeg")},
        )
        self.assertEqual(res.status_code, 201)
        photo_id = res.json()["uploaded_photos"][0]["photo_id"]

        img_res = self.client.get(f"/api/photos/{photo_id}")
        self.assertEqual(img_res.status_code, 200)
        saved_img = Image.open(io.BytesIO(img_res.content))
        self.assertEqual(len(saved_img.getexif()), 0)

    def test_04_returning_visitor_vs_same_name_stranger(self):
        img1 = make_test_image("PNG", color=(10, 20, 30))
        img2 = make_test_image("PNG", color=(40, 50, 60))
        img3 = make_test_image("PNG", color=(70, 80, 90))

        # First visit by Alex (PIN 2222)
        r1 = self.client.post(
            "/api/upload",
            data={"name": "Alex", "pin": "2222", "consent": "true"},
            files={"files": ("a1.png", img1, "image/png")},
        )
        self.assertEqual(r1.status_code, 201)
        self.assertFalse(r1.json()["is_returning_visitor"])

        # Different Alex (PIN 9999) should NOT be treated as returning
        r2 = self.client.post(
            "/api/upload",
            data={"name": "Alex", "pin": "9999", "consent": "true"},
            files={"files": ("a2.png", img2, "image/png")},
        )
        self.assertEqual(r2.status_code, 201)
        self.assertFalse(r2.json()["is_returning_visitor"])
        self.assertEqual(r2.json()["returning_history_queued"], 0)

        # Returning Alex (PIN 2222) gets previous photo queued
        r3 = self.client.post(
            "/api/upload",
            data={"name": "Alex", "pin": "2222", "consent": "true"},
            files={"files": ("a3.png", img3, "image/png")},
        )
        self.assertEqual(r3.status_code, 201)
        self.assertTrue(r3.json()["is_returning_visitor"])
        self.assertEqual(r3.json()["returning_history_queued"], 1)

    def test_05_concurrent_uploads_no_drops(self):
        def do_upload(idx: int):
            img = make_test_image("WEBP", color=(idx * 20 % 255, 100, 150))
            return self.client.post(
                "/api/upload",
                data={"name": f"ConcurrentUser{idx}", "pin": f"{3000 + idx:04d}", "consent": "true"},
                files={"files": (f"c{idx}.webp", img, "image/webp")},
            )

        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(do_upload, range(8)))

        for res in results:
            self.assertEqual(res.status_code, 201)

    def test_06_takedown_requires_owner_pin(self):
        img = make_test_image("JPEG")
        r = self.client.post(
            "/api/upload",
            data={"name": "Owner", "pin": "4321", "consent": "true"},
            files={"files": ("own.jpg", img, "image/jpeg")},
        )
        photo_id = r.json()["uploaded_photos"][0]["photo_id"]

        wrong = self.client.delete(f"/api/photos/{photo_id}?name=Owner&pin=0000")
        self.assertEqual(wrong.status_code, 403)

        right = self.client.delete(f"/api/photos/{photo_id}?name=Owner&pin=4321")
        self.assertEqual(right.status_code, 200)

        after = self.client.get(f"/api/photos/{photo_id}")
        self.assertEqual(after.status_code, 404)



    def test_07_file_size_over_10mb_rejected(self):
        oversized = b"\xff\xd8\xff" + (b"0" * (10 * 1024 * 1024 + 64))
        res = self.client.post(
            "/api/upload",
            data={"name": "BigFileGuest", "consent": "true"},
            files={"files": ("huge.jpg", oversized, "image/jpeg")},
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("10 mb", res.json()["detail"].lower())

    def test_08_separate_html_css_js_served(self):
        for path in [
            "/upload",
            "/display",
            "/static/css/tokens.css",
            "/static/css/upload.css",
            "/static/css/display.css",
            "/static/js/upload.js",
            "/static/js/display.js",
        ]:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 200, f"Failed to serve {path}")

        for html_file in ["static/upload.html", "static/display.html", "docs/index.html"]:
            content = Path(html_file).read_text(encoding="utf-8").lower()
            self.assertNotIn("<style", content, f"Inline <style> found in {html_file}")
            self.assertNotIn("<script>", content, f"Inline <script> found in {html_file}")

    def test_09_pin_header_auth_and_rate_limit(self):
        img = make_test_image("JPEG")
        r = self.client.post(
            "/api/upload",
            data={"name": "HeaderUser", "pin": "2468", "consent": "true"},
            files={"files": ("hdr.jpg", img, "image/jpeg")},
        )
        self.assertEqual(r.status_code, 201)
        photo_id = r.json()["uploaded_photos"][0]["photo_id"]

        # Header-based PIN auth succeeds without leaking PIN in URL
        listed = self.client.get("/api/visitor/photos?name=HeaderUser", headers={"X-Visitor-Pin": "2468"})
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.json()["photos"]), 1)

        # Repeated wrong PIN attempts trigger 429 rate limit
        statuses = [
            self.client.get("/api/visitor/photos?name=HeaderUser", headers={"X-Visitor-Pin": "9999"}).status_code
            for _ in range(16)
        ]
        self.assertIn(429, statuses)

    def test_10_security_headers_present(self):
        res = self.client.get("/display")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(res.headers.get("x-frame-options"), "SAMEORIGIN")
        self.assertEqual(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin")

    def test_11_returning_visitor_on_demand_replay(self):
        img = make_test_image("PNG")
        r = self.client.post(
            "/api/upload",
            data={"name": "ReplayGuest", "pin": "1357", "consent": "true"},
            files={"files": ("rep.png", img, "image/png")},
        )
        self.assertEqual(r.status_code, 201)

        replay = self.client.post("/api/visitor/replay?name=ReplayGuest", headers={"X-Visitor-Pin": "1357"})
        self.assertEqual(replay.status_code, 200)
        self.assertEqual(replay.json()["status"], "replaying")
        self.assertEqual(replay.json()["queued_count"], 1)

    def test_12_3d_tv_and_qr_assets_served(self):
        for asset in ["/static/js/qr.js", "/static/js/tv3d.js"]:
            res = self.client.get(asset)
            self.assertEqual(res.status_code, 200, f"Failed to serve {asset}")


if __name__ == "__main__":
    unittest.main()
