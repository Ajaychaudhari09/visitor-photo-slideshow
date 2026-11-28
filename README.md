# Visitor Photo Slideshow

Visitors add their name and photos from their phones. Each photo appears on a smart TV or computer display within seconds of uploading, and it plays for a fixed time. When someone comes back, their earlier photos play too.

- **Repository:** `<your public GitHub URL>`
- **Deployed link:** `<not deployed yet, see "Deploy" below>`
- **Assumptions:** see [ASSUMPTIONS.md](ASSUMPTIONS.md)
- **Design:** see [ARCHITECTURE.md](ARCHITECTURE.md)
- **AI usage:** see [AI_LOG.md](AI_LOG.md)

## What it does

1. **Visitor page (`/`).** The visitor enters a name and ticks a consent box. Then they choose up to 10 photos (JPG, PNG, or WEBP, 5 MB each).
2. **Display (`/display`).** A full-screen slideshow. A new photo interrupts the current slide and plays at once. A returning visitor's earlier photos are brought forward.
3. **Privacy.** Consent is required at every check-in. Visitors can remove their photos at any time. Photos are re-encoded to remove location and camera data, and they are deleted automatically after 30 days.
4. **Admin (`/admin`).** A password-protected page where the operator can remove any photo from the wall.

## Tech stack

- Python 3.12, Flask 3.1, Pillow 13 (image checks and cleaning)
- SQLite (WAL mode) for records; the local folder `instance/uploads/` for files
- Vanilla HTML, CSS, and JavaScript (no build step)
- Gunicorn for production, pytest for tests, Node.js for the display logic test

## Setup

Requires Python 3.12 or newer.

```bash
git clone <your repo URL>
cd visitor-photo-slideshow
python3 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env                 # then edit the values in .env
```

Put real values in `.env`, or export them in your shell. `.env` is git-ignored and must never be committed.

## Run

```bash
python run.py
```

Then open:

- Visitor page: http://127.0.0.1:5000/
- Display: http://127.0.0.1:5000/display (press **F** for full screen)
- Admin: http://127.0.0.1:5000/admin (needs `ADMIN_PASSWORD`)

For a production-style run:

```bash
gunicorn wsgi:app --workers 1 --threads 8 --bind 0.0.0.0:5000
```

## Tests

```bash
pytest -q                      # 32 server tests: check-in, consent, validation, limits, privacy, concurrency, display API, admin
node tests/js/display_harness.js   # 7 display tests: runs the real display.js with a fake clock
```

What the tests prove:

- A text file renamed to `.png` is rejected. So is a PNG renamed to `.jpg`.
- A photo with GPS-style metadata comes back with that metadata removed.
- Eight simultaneous uploads against a limit of three produce exactly three photos and leave no orphan files.
- An uploaded photo is shown within one poll (about 3 seconds). A new photo interrupts the current slide, a returning visitor's photos come forward, and a removed photo leaves the screen.

Manual test plan (run before a demo): see the section "Manual test results" below.

## Deploy

The app is ready for any host that runs a Python web process from a `Procfile` (Render, Railway, Heroku-style platforms).

1. Create a new **Web Service** from your GitHub repository.
2. Build command: `pip install -r requirements.txt`
3. Start command: `gunicorn wsgi:app --workers 1 --threads 8 --bind 0.0.0.0:$PORT`
4. Set environment variables (see `.env.example`): `SECRET_KEY`, `ADMIN_PASSWORD`, `PUBLIC_URL` (your deployed address), and `COOKIE_SECURE=true`.
5. Attach a **persistent disk** and point `DATABASE_PATH` and `UPLOAD_DIR` at it. Without this, photos are lost on every restart.
6. Put the deployed URL at the top of this README.

## Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `SECRET_KEY` | random at start | Signs admin sessions. Set it in production. |
| `ADMIN_PASSWORD` | empty (admin disabled) | Password for `/admin`. |
| `PUBLIC_URL` | `http://localhost:5000` | Address shown on the empty display. |
| `COOKIE_SECURE` | `false` | Set `true` when served over HTTPS. |
| `MAX_UPLOAD_MB` | `5` | Size limit per photo. |
| `MAX_PHOTOS_PER_VISITOR` | `10` | Photos per visitor. |
| `SLIDE_SECONDS` | `8` | Time each photo is shown. |
| `PHOTO_RETENTION_DAYS` | `30` | Photos are removed after this many days. |
| `SHOW_NAMES_ON_DISPLAY` | `true` | Set `false` to hide visitor names on screen. |
| `DATABASE_PATH`, `UPLOAD_DIR` | `instance/...` | Where data and photos are stored. |

## Requirement check

| Brief requirement | Where it is met |
|-------------------|-----------------|
| Ask each visitor for name and photos | `visitor.html`, `POST /api/check-in`, `POST /api/photos` |
| Photo plays as soon as the upload completes, for a set time | `display.js` (interrupts on new photos), `SLIDE_SECONDS` |
| Returning visitor's previous photos also play | `display.js` (brings returning visitors forward), `visitor_active_at` in `routes.py` |
| Identify a returning visitor | Cookie with hashed token (`routes.py`, `_current_visitor`). See ASSUMPTIONS A1 to A4. |
| Privacy and consent | Required consent checkbox, removal, retention, EXIF stripping, admin removal. See A5 to A12. |
| File validation | `media.py`: size, real format, extension match, corruption and bomb guards |
| Upload size limits | `MAX_UPLOAD_MB`, `MAX_CONTENT_LENGTH`, and a check before decoding |
| Several people uploading at once | Per-visitor limit in `BEGIN IMMEDIATE`; concurrency test. See A26. |
| Document assumptions | `ASSUMPTIONS.md` |

## Manual test results

Run these on the deployed or local app and fill in the results before submission.

| # | Step | Expected | Result |
|---|------|----------|--------|
| M1 | Open `/`, tick no box, press Continue | Error asks for consent | `<pass/fail>` |
| M2 | Check in as "Asha", upload one JPG from a phone | Photo appears on `/display` within about 3 s | `<pass/fail>` |
| M3 | Upload a 6 MB photo | Rejected with a size message | `<pass/fail>` |
| M4 | Rename a text file to `.png` and upload | Rejected as not a valid photo | `<pass/fail>` |
| M5 | Close the tab, reopen `/`, enter "Asha" again | Shows "Hello, Asha" and her earlier photos | `<pass/fail>` |
| M6 | Upload from two phones at the same time | Both appear; neither is lost | `<pass/fail>` |
| M7 | Remove one photo on the phone | Disappears from `/display` and from the visitor's list | `<pass/fail>` |
| M8 | Admin removes a photo | Disappears from `/display`; `/media/<id>` returns 404 | `<pass/fail>` |
| M9 | Leave the display running for 10 minutes | Cycles through all photos without freezing | `<pass/fail>` |

## Folder structure

```
app/
  __init__.py        application factory, security headers
  config.py          settings from environment variables
  db.py              SQLite schema and transaction helper
  media.py           upload validation and EXIF-stripping re-encode
  routes.py          pages, API, media, admin
  static/css/app.css
  static/js/visitor.js   visitor page logic
  static/js/display.js   slideshow logic
  templates/         HTML pages
tests/
  conftest.py, test_app.py   server tests (pytest)
  js/display_harness.js      display logic test (Node)
wsgi.py, run.py, Procfile, requirements*.txt, .env.example
ASSUMPTIONS.md, ARCHITECTURE.md, AI_LOG.md, README.md
```

## Known limits

- HEIC photos from iPhones are not accepted. Visitors must choose JPG, PNG, or WEBP.
- The display checks for new photos every 3 seconds, so there is a short delay.
- Only one server process is supported, because the database is SQLite.
- The app does not check visitors' ages. The venue must apply its own consent rules for children.
- Visitors on a new device are treated as new visitors.
