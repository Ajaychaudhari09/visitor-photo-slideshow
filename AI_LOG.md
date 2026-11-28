# AI Interaction Log (`AI_LOG.md`)

This log records key prompts, architectural decisions, and concrete cases where AI-generated output was flawed, how those mistakes were caught during code review/testing, and how they were fixed.

---

## 1. Phase 1 — Scoping & Requirement Gap Analysis
- **Prompt Summary:** *"Analyze Assignment 1 requirements, identify ambiguities (returning visitor identification, privacy/consent, concurrent uploads), and document choices in ASSUMPTIONS.md and ARCHITECTURE.md before writing code."*
- **Outcome:** Produced `ASSUMPTIONS.md`, `ARCHITECTURE.md` with Mermaid diagrams, `.env.example`, and `.gitignore`.

## 2. Phase 2 — Security Mistake #1: Trusting `UploadFile.content_type` & Losing Portrait Orientation
- **What the AI Initially Suggested:** Validating uploads by checking `file.content_type in ("image/jpeg", "image/png")` and calling `img.save()` directly to strip EXIF.
- **How I Noticed It Was Wrong:** During security code review:
  1. HTTP `Content-Type` and filename extensions are client-controlled and easily spoofed (e.g., uploading an HTML/PHP payload renamed to `.jpg`).
  2. Stripping EXIF via `img.save()` without first calling `ImageOps.exif_transpose(img)` causes portrait smartphone photos (which rely on the EXIF `Orientation` tag) to render sideways on the Smart TV.
- **How I Fixed It:** Implemented `detect_magic_mime()` to inspect actual file header magic bytes (`\xff\xd8\xff`, `\x89PNG\r\n\x1a\n`, `RIFF....WEBP`), followed by `Image.verify()`, `ImageOps.exif_transpose(img)`, and clean pixel re-encoding in `app/security.py`. Verified with `test_02_magic_bytes_rejects_spoofed_file` and `test_03_exif_metadata_stripped_on_save`.

## 3. Phase 2 — Concurrency Mistake #2: SQLite `database is locked` Under Simultaneous Uploads
- **What the AI Initially Suggested:** Opening default SQLite connections per request without WAL mode or write serialization.
- **How I Noticed It Was Wrong:** Under concurrent `POST /api/upload` load (multiple visitors uploading at the exact same moment), default SQLite rollback-journal mode raises `sqlite3.OperationalError: database is locked`.
- **How I Fixed It:** Enabled `PRAGMA journal_mode=WAL;` and `PRAGMA busy_timeout=5000;` in `app/database.py`, paired with an `asyncio.Lock` (`_db_write_lock`) around write transactions and atomic `.tmp -> os.replace()` file writes in `app/security.py`. Verified with `test_05_concurrent_uploads_no_drops`.

## 4. Phase 3 — Slideshow Queue Starvation Fix
- **Prompt Summary:** *"Design a scheduler that plays newly uploaded photos immediately while also replaying returning visitors' previous photos without letting one visitor monopolize the TV."*
- **Decision:** Built `SlideshowScheduler` in `app/scheduler.py` using a priority deque for new uploads and round-robin visitor queues (`Visitor A -> Visitor B -> Visitor A`) capped at `MAX_RETURNING_HISTORY_SLIDES=10` for historical photos.

## 5. Phase 4 — Security Mistake #3: DOM XSS Risk on Visitor Name Rendering
- **What the AI Initially Suggested:** Using template literals inside `element.innerHTML = ...` to render the visitor's name and status badge on the Smart TV display.
- **How I Noticed It Was Wrong:** A visitor entering `<img src=x onerror=alert(1)>` as their name could trigger script execution on the public Smart TV browser if rendered with `innerHTML`.
- **How I Fixed It:** Replaced all dynamic DOM text rendering in `static/display.html` and `static/upload.html` with `.textContent` and `document.createElement()`, plus server-side control-character stripping in `sanitize_display_name()`.

## 6. Phase 5 — Automated Verification & GitHub Pages Showcase
- **Prompt Summary:** *"Write automated tests covering consent, magic-byte validation, EXIF stripping, returning-visitor isolation, concurrency, and takedown authorization; add a static `/docs` GitHub Pages demo."*
- **Outcome:** Created `tests/test_app.py` (8/8 passing) and `docs/index.html` for zero-backend GitHub Pages evaluation.

## 7. Phase 6 — UI/UX Editorial Museum Gallery & Unslop Audit
- **Prompt Summary:** *"Audit the Smart TV display and mobile upload UI using UI/UX design systems and an unslop checklist; refine typography, matted photo framing, and add a scannable QR code on the TV."*
- **What Needed Improvement:** Default system-sans typography and plain image borders lacked visual hierarchy for a 10-foot Smart TV display, and visitors had to type `/upload` manually instead of scanning a QR code. Also avoided external QR API calls that fail during offline/local demos.
- **How I Fixed It:**
  - Applied an **Editorial Museum Gallery** palette (`Instrument Serif` + `Plus Jakarta Sans` + `Space Mono`) in `static/css/tokens.css`, matted passe-partout framing + `prefers-reduced-motion`-safe Ken Burns motion in `static/css/display.css`, and clean inline SVG iconography in `static/upload.html`.
  - Built a zero-dependency pure-JS QR Code SVG generator (`static/js/qr.js`) so the TV display renders a live, scannable QR code pointing to `/upload` both locally and on GitHub Pages.
