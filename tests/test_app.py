import io
import os
import threading

from PIL import Image

from conftest import check_in, make_jpeg_with_exif, make_png, upload


# ---------- check-in and consent ----------

def test_check_in_requires_consent(client):
    resp = check_in(client, consent=False)
    assert resp.status_code == 400
    assert "agree" in resp.get_json()["error"].lower()


def test_check_in_requires_a_name(client):
    assert check_in(client, name="   ").status_code == 400
    assert check_in(client, name="x" * 41).status_code == 400


def test_first_visit_sets_httponly_cookie_and_is_not_returning(client):
    resp = check_in(client, name="  Asha  ")
    assert resp.status_code == 200
    body = resp.get_json()
    assert body["visitor"] == {"name": "Asha", "returning": False}
    cookie = resp.headers.get("Set-Cookie", "")
    assert "visitor_token=" in cookie
    assert "HttpOnly" in cookie
    assert "SameSite=Lax" in cookie


def test_returning_visitor_is_recognised_and_sees_previous_photos(client):
    check_in(client, name="Asha")
    assert upload(client, make_png()).status_code == 201

    resp = check_in(client, name="Asha")
    body = resp.get_json()
    assert body["visitor"]["returning"] is True
    assert len(body["photos"]) == 1


def test_a_different_browser_is_a_new_visitor(client, app):
    check_in(client, name="Asha")
    other = app.test_client()
    body = check_in(other, name="Asha").get_json()
    assert body["visitor"]["returning"] is False
    assert body["photos"] == []


# ---------- upload validation ----------

def test_valid_png_is_accepted(client):
    check_in(client)
    resp = upload(client, make_png())
    assert resp.status_code == 201
    assert resp.get_json()["photo"]["url"].startswith("/media/")


def test_upload_requires_check_in(client):
    resp = upload(client, make_png())
    assert resp.status_code == 401


def test_text_file_renamed_to_png_is_rejected(client):
    check_in(client)
    resp = upload(client, b"this is not an image at all", filename="photo.png")
    assert resp.status_code == 400
    assert "not a valid" in resp.get_json()["error"]


def test_extension_must_match_real_format(client):
    check_in(client)
    resp = upload(client, make_png(), filename="photo.jpg")
    assert resp.status_code == 400
    assert "does not match" in resp.get_json()["error"]


def test_empty_file_is_rejected(client):
    check_in(client)
    assert upload(client, b"").status_code == 400


def test_oversize_file_is_rejected_before_decoding(client):
    check_in(client)
    too_big = b"\x00" * (1024 * 1024 + 10)  # limit is 1 MB in the test config
    resp = upload(client, too_big)
    assert resp.status_code == 413
    assert "1 MB" in resp.get_json()["error"]


def test_unsupported_format_is_rejected(client):
    check_in(client)
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (1, 2, 3)).save(buf, "GIF")
    resp = upload(client, buf.getvalue(), filename="photo.gif")
    assert resp.status_code == 400


# ---------- privacy ----------

def test_exif_metadata_is_stripped_from_stored_photo(client):
    check_in(client)
    resp = upload(client, make_jpeg_with_exif(), filename="holiday.jpg")
    assert resp.status_code == 201
    photo_id = resp.get_json()["photo"]["id"]

    media = client.get(f"/media/{photo_id}")
    assert media.status_code == 200
    assert b"SecretCameraMake" not in media.data
    assert len(Image.open(io.BytesIO(media.data)).getexif()) == 0


def test_media_response_is_marked_nosniff(client):
    check_in(client)
    photo_id = upload(client, make_png()).get_json()["photo"]["id"]
    assert client.get(f"/media/{photo_id}").headers["X-Content-Type-Options"] == "nosniff"


def test_large_images_are_resized_to_max_dimension(client, app):
    app.config["MAX_DIMENSION"] = 100
    check_in(client)
    buf = io.BytesIO()
    Image.new("RGB", (400, 200), (9, 9, 9)).save(buf, "PNG")
    resp = upload(client, buf.getvalue())
    assert resp.status_code == 201
    photo = resp.get_json()["photo"]
    stored = Image.open(io.BytesIO(client.get(photo["url"]).data))
    assert max(stored.size) == 100


# ---------- limits and concurrency ----------

def test_per_visitor_limit_is_enforced(client):
    check_in(client)  # the test config allows 3 photos per visitor
    for _ in range(3):
        assert upload(client, make_png()).status_code == 201
    resp = upload(client, make_png())
    assert resp.status_code == 409
    assert "up to 3" in resp.get_json()["error"]


def test_simultaneous_uploads_cannot_exceed_the_limit(client, app):
    body = check_in(client).get_json()
    token = client.get_cookie("visitor_token").value
    png = make_png()
    results = []
    lock = threading.Lock()

    def worker():
        c = app.test_client()
        c.set_cookie("visitor_token", token)
        status = upload(c, png).status_code
        with lock:
            results.append(status)

    threads = [threading.Thread(target=worker) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert results.count(201) == 3, results
    assert results.count(409) == 5, results
    # Rejected uploads must not leave orphan files behind.
    files = os.listdir(app.config["UPLOAD_DIR"])
    assert len(files) == 3
    assert body["visitor"]["name"] == "Asha"


def test_several_visitors_can_upload_at_the_same_time(app):
    visitors = [app.test_client() for _ in range(4)]
    for i, c in enumerate(visitors):
        check_in(c, name=f"Visitor {i}")
    results = []
    lock = threading.Lock()

    def worker(c, index):
        status = upload(c, make_png(color=(index * 40, 0, 0))).status_code
        with lock:
            results.append(status)

    threads = [threading.Thread(target=worker, args=(c, i)) for i, c in enumerate(visitors)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert results == [201] * 4


# ---------- removing photos ----------

def test_visitor_can_remove_one_photo(client, app):
    check_in(client)
    photo_id = upload(client, make_png()).get_json()["photo"]["id"]
    assert client.delete(f"/api/photos/{photo_id}").status_code == 200
    assert client.get(f"/media/{photo_id}").status_code == 404
    assert os.listdir(app.config["UPLOAD_DIR"]) == []


def test_visitor_cannot_remove_someone_elses_photo(client, app):
    check_in(client, name="Asha")
    photo_id = upload(client, make_png()).get_json()["photo"]["id"]
    other = app.test_client()
    check_in(other, name="Ben")
    assert other.delete(f"/api/photos/{photo_id}").status_code == 404
    assert client.get(f"/media/{photo_id}").status_code == 200


def test_visitor_can_remove_all_their_photos(client):
    check_in(client)
    upload(client, make_png())
    upload(client, make_png(color=(1, 1, 1)))
    resp = client.delete("/api/me/photos")
    assert resp.get_json()["removed"] == 2
    assert client.get("/api/me").get_json()["photos"] == []


# ---------- slideshow API ----------

def test_slideshow_lists_photos_in_upload_order_with_timing(client):
    check_in(client, name="Asha")
    first = upload(client, make_png()).get_json()["photo"]["id"]
    second = upload(client, make_png(color=(0, 0, 200))).get_json()["photo"]["id"]

    body = client.get("/api/slideshow").get_json()
    assert body["slide_seconds"] == 8
    assert body["public_url"] == "http://test.local"
    assert [p["id"] for p in body["photos"]] == [first, second]
    assert body["photos"][0]["visitor_name"] == "Asha"


def test_slideshow_excludes_removed_photos(client):
    check_in(client)
    photo_id = upload(client, make_png()).get_json()["photo"]["id"]
    client.delete(f"/api/photos/{photo_id}")
    assert client.get("/api/slideshow").get_json()["photos"] == []


def test_slideshow_hides_visitor_names_when_configured(client, app):
    app.config["SHOW_NAMES_ON_DISPLAY"] = False
    check_in(client, name="Asha")
    upload(client, make_png())
    assert client.get("/api/slideshow").get_json()["photos"][0]["visitor_name"] is None


def test_retention_removes_expired_photos(client, app):
    check_in(client)
    upload(client, make_png())
    app.config["PHOTO_RETENTION_DAYS"] = 0
    assert client.get("/api/slideshow").get_json()["photos"] == []
    assert os.listdir(app.config["UPLOAD_DIR"]) == []


def test_returning_visitor_activity_moves_their_photos_forward(client, app):
    check_in(client, name="Asha")
    upload(client, make_png())
    before = client.get("/api/slideshow").get_json()["photos"][0]["visitor_active_at"]
    check_in(client, name="Asha")  # a returning check-in updates last activity
    after = client.get("/api/slideshow").get_json()["photos"][0]["visitor_active_at"]
    assert after > before


# ---------- pages ----------

def test_visitor_and_display_pages_render(client):
    visitor = client.get("/")
    display = client.get("/display")
    assert visitor.status_code == 200 and b"Add your photo" in visitor.data
    assert display.status_code == 200 and b'id="slide"' in display.data


def test_api_responses_are_not_cached(client):
    assert client.get("/api/slideshow").headers["Cache-Control"] == "no-store"


# ---------- admin moderation ----------

def test_admin_page_asks_for_login(client):
    assert b"Admin password" in client.get("/admin").data


def test_admin_remove_needs_a_session(client):
    check_in(client)
    photo_id = upload(client, make_png()).get_json()["photo"]["id"]
    assert client.post(f"/admin/photos/{photo_id}/remove").status_code == 403


def test_admin_wrong_password_is_refused(client):
    resp = client.post("/admin/login", data={"password": "nope"})
    assert b"not correct" in resp.data
    assert client.get("/admin").data.count(b"Admin password") == 1


def test_admin_can_remove_a_photo_from_the_wall(client, app):
    check_in(client, name="Asha")
    photo_id = upload(client, make_png()).get_json()["photo"]["id"]

    admin = app.test_client()
    resp = admin.post("/admin/login", data={"password": "test-admin-pass"})
    assert resp.status_code == 302

    assert admin.post(f"/admin/photos/{photo_id}/remove").status_code == 302
    assert client.get("/api/slideshow").get_json()["photos"] == []
    assert client.get(f"/media/{photo_id}").status_code == 404
    assert b"Removed" in admin.get("/admin").data


def test_unified_site_navigation_and_controls(client):
    visitor_html = client.get("/").data
    display_html = client.get("/display").data
    for page in (visitor_html, display_html):
        assert b"LumenWall" in page
        assert b"Home &amp; Upload" in page
        assert b"Live Home TV" in page
    assert b'id="pause-btn"' in display_html
    assert b'id="zoom-in-btn"' in display_html
