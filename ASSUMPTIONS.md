# Assumptions & Requirement Gap Decisions

Every ambiguity in the assignment brief was resolved explicitly below before writing application code.

---

## 1. Returning Visitor Identification
- **Gap:** The prompt states *"Each visitor is asked for their name and photos"* and *"If the person is visiting again, the slideshow also plays their previous photos"*, without specifying how to distinguish two different people who share the same name (e.g., two visitors named "Alex").
- **Assumption:** Visitors enter their **Display Name** plus an optional **4-digit Visitor PIN** (or are issued a local browser/device token + short PIN on their first visit).
  - *Identity key:* `normalized_name` (lowercased, trimmed) + `SHA-256(pin + VISITOR_TOKEN_PEPPER)`.
  - If a visitor leaves the PIN blank on their first visit, the server generates a memorable 4-digit PIN and returns it on-screen (and stores a signed visitor cookie/token in `localStorage`) so they can reuse it on future visits.
- **Why this option:** Names alone cause collisions and privacy leaks (showing Stranger A's photos to Stranger B). Requiring full account registration/passwords adds friction at a physical kiosk or event; a name + 4-digit PIN balances usability and identity isolation.

## 2. Privacy, Consent & Public Display Safety
- **Gap:** Photos of people are displayed publicly on a Smart TV, but no consent mechanism, metadata policy, or takedown rule is specified.
- **Assumption:**
  1. **Explicit Consent Gate:** The upload form requires an unchecked-by-default consent checkbox (*"I confirm I have permission to share these photos and consent to their public display on the venue slideshow"*). The backend rejects any upload where `consent !== true` (`400 Bad Request`).
  2. **EXIF/GPS Stripping:** All uploaded images are re-encoded/stripped of EXIF metadata (camera serial, GPS coordinates, timestamps) via Pillow before saving to disk.
  3. **Takedown / Withdrawal:** Returning visitors (authenticated with their name + PIN) can view and delete their own previously uploaded photos, immediately removing them from the active slideshow queue.
- **Why this option:** Public displays create real privacy risk if GPS/EXIF data leaks or if photos are uploaded without affirmative consent.

## 3. Slide Duration & Immediate Playback Timing
- **Gap:** *"As soon as an upload completes, the photo plays in a slideshow for a specific duration"* does not specify the exact duration or what happens if a slide is currently mid-display.
- **Assumption:**
  - Default slide duration is **8 seconds** (`SLIDE_DURATION_SECONDS=8`, configurable via `.env`).
  - When a new upload completes, it is placed at the **front of the priority queue** and pushed immediately to `/display` via **Server-Sent Events (SSE)**. The display finishes at most the remaining transition (or interrupts immediately after a 500ms crossfade) to show the newly uploaded photo so the visitor gets instant visual confirmation.
- **Why this option:** Visitors standing in front of a TV expect near-instant feedback after tapping "Upload"; 8 seconds is long enough to appreciate a photo without stalling a busy queue.

## 4. Returning Visitor Photo Interleaving
- **Gap:** *"If the person is visiting again, the slideshow also plays their previous photos"* does not specify how many old photos play or in what order.
- **Assumption:** When a returning visitor uploads *N* new photos, their **new photos play immediately first**, followed by up to **10 of their most recent previous photos** (`MAX_RETURNING_HISTORY_SLIDES=10`) interleaved into the active rotation—so one frequent visitor with 100 old photos cannot monopolize the Smart TV.
- **Why this option:** Prevents queue starvation for other concurrent visitors while still honoring the returning-visitor experience.

## 5. File Validation, Size Limits & Concurrent Uploads
- **Gap:** No exact file formats, byte limits, or concurrency rules are specified.
- **Assumption:**
  - **Allowed formats:** JPEG, PNG, and WebP only, verified by **magic-byte inspection** (and Pillow image decode verification), never by file extension or HTTP `Content-Type` header alone.
  - **Size & batch limits:** Max **10 MB per file**, max **5 files per upload request**, and **20 uploads/minute per IP** rate limit.
  - **Concurrency:** SQLite runs in **WAL (Write-Ahead Logging) mode** with a short busy timeout, files are written atomically using UUID filenames (`.tmp` -> rename), and the in-memory slideshow queue is protected by an `asyncio.Lock` so simultaneous uploads from multiple phones never overwrite files or corrupt queue state.
- **Why this option:** Magic-byte + decode checks block disguised executables/polyglots; UUID filenames block path traversal; WAL + `asyncio.Lock` handles dozens of concurrent mobile uploads cleanly without requiring an external message broker.

## 6. Deployment & GitHub Pages Compatibility
- **Gap:** Submission requires a public GitHub repository (and optionally a deployed link / live demo). GitHub Pages only serves static files, whereas a Smart TV + multi-phone upload app requires a backend.
- **Assumption:**
  - The primary application runs as a self-contained **FastAPI + SQLite + SSE** server for local/cloud live demos.
  - A static **GitHub Pages showcase** in `/docs` provides teachers with rendered architecture diagrams, documentation, and a browser-only **Offline Demo Mode** (using `BroadcastChannel` + `IndexedDB` between two browser tabs) so the core UX can also be previewed directly on GitHub Pages.
- **Why this option:** Teachers can inspect both the production-ready full-stack server and an interactive preview directly from the GitHub repository/Pages link.
