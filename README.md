# Visitor Photo Slideshow

A real-time **Smart TV / Computer Display** and **Mobile-First Visitor Upload** application built with **FastAPI**, **SQLite (WAL)**, **Pillow**, and **Server-Sent Events (SSE)**.

- **GitHub Repository:** https://github.com/Ajaychaudhari09/visitor-photo-slideshow
- **Live GitHub Pages Demo (Static Browser Showcase):** Enable GitHub Pages on `main` -> `/docs` at `https://ajaychaudhari09.github.io/visitor-photo-slideshow/`

---

## Features
- **Instant Slideshow Playback:** Newly uploaded photos enter a priority queue and stream immediately to `/display` via SSE.
- **Returning Visitor Recognition:** Visitors are identified by `normalized_name` + hashed **4-digit PIN** (`HMAC-SHA256`), preventing same-name collisions while replaying up to 10 previous photos in fair round-robin rotation.
- **Privacy & Consent First:**
  - Unchecked-by-default public display consent gate (enforced server-side and logged).
  - Automatic **EXIF/GPS metadata stripping** (after applying EXIF orientation) via Pillow.
  - Self-service photo takedown (`DELETE /api/photos/{id}`) verified by Name + PIN.
- **Security & Concurrency:**
  - Magic-byte file validation (JPEG, PNG, WebP only) + full image decode verification.
  - UUID filenames with atomic `.tmp` -> `os.replace()` writes (zero path traversal).
  - Sliding-window IP rate limiting + SQLite WAL mode + `asyncio.Lock` for simultaneous uploads.

---

## Tech Stack
- **Backend:** Python 3.11, FastAPI, Uvicorn
- **Database:** SQLite (WAL mode)
- **Image Processing:** Pillow (PIL)
- **Real-Time Sync:** Server-Sent Events (`GET /api/stream`)
- **Frontend:** Vanilla HTML5, CSS3, ES6 JavaScript (`/display`, `/upload`, `/docs`)

---

## Setup & Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/Ajaychaudhari09/visitor-photo-slideshow.git
cd visitor-photo-slideshow

# 2. Create virtual environment & install dependencies
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 3. Configure environment variables
cp .env.example .env
# Edit VISITOR_TOKEN_PEPPER in .env with a random secret string

# 4. Run the server
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Open:
- **Smart TV / Display:** `http://localhost:8000/display`
- **Visitor Upload Page:** `http://localhost:8000/upload`
- **API Docs (OpenAPI):** `http://localhost:8000/docs`

---

## Running Automated Tests

```bash
python3 -m unittest discover -s tests -v
```

Tests verify:
1. Consent enforcement (`400` when `consent=false`)
2. Magic-byte rejection of spoofed files
3. EXIF/GPS metadata stripping on saved images
4. Returning visitor PIN matching vs. same-name stranger isolation
5. Concurrent multi-user uploads via `ThreadPoolExecutor`
6. Owner-verified photo takedown (`403` on wrong PIN, `200` + `404` after delete)

---

## Repository Structure
- `app/main.py` — FastAPI routes, upload pipeline, SSE stream, and takedown endpoints
- `app/scheduler.py` — Concurrency-safe priority + fair round-robin slideshow scheduler
- `app/security.py` — Magic-byte validation, EXIF stripping, PIN hashing, rate limiter
- `app/database.py` — SQLite WAL schema (`visitors`, `photos`, `consent_logs`)
- `static/display.html` — 10-foot Smart TV slideshow UI
- `static/upload.html` — Mobile-first upload & photo management UI
- `docs/index.html` — Static GitHub Pages interactive showcase
- `ARCHITECTURE.md`, `ASSUMPTIONS.md`, `AI_LOG.md`, `.coderabbit.yaml`, `.env.example`
