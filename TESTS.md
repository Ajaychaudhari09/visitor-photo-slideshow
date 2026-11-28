# Test Plan & Verification Results — LumenWall (Assignment 1)

## 1. Automated Frontend Slideshow Harness
Run:
```bash
node tests/js/display_harness.js
```
Verifies:
- Slideshow queue ordering and returning-visitor photo prioritization.
- Slide duration timer transitions and pause/resume state.

## 2. Core PHP + MySQL End-to-End Verification Matrix

| Test Case | Steps | Expected Result |
|---|---|---|
| **T1 · First-Time Sign Up + Consent** | Visit `index.html` unauthenticated, choose **First Time · Sign Up**, enter Name, Password (&ge;6 chars), tick consent, submit. | `POST api/auth.php` returns `201`, inserts visitor in MySQL `visitors`, sets `HttpOnly` `visitor_token` cookie, unlocks upload dropzone. |
| **T2 · Revisiting Name + Password Login** | Sign out, choose **Revisiting · Sign In**, enter same Name + Password, submit. | `POST api/auth.php` verifies `password_verify()`, rotates `token_hash`, returns `200` with previous photos restored. |
| **T3 · Invalid Password Rejection** | Enter registered Name + wrong Password. | `POST api/auth.php` returns `401` (`Invalid name/email or password.`). |
| **T4 · File Validation & EXIF Strip** | Upload a `.txt` renamed to `.jpg` and a valid `.jpg` with EXIF GPS tags. | Fake `.jpg` rejected by `finfo` (`400`); valid `.jpg` re-encoded via GD with EXIF stripped and shown on `display.html`. |
| **T5 · Concurrent Upload Cap** | Upload 12 photos simultaneously (`PARALLEL_UPLOADS = 3`). | MySQL `SELECT ... FOR UPDATE` enforces max 10 photos; 11th and 12th return `409`. |
| **T6 · Live Star Rating** | Open `display.html`, click `5★` while signed in. | `POST api/rate.php` upserts `photo_ratings` and updates `avg_stars` in `api/slideshow.php`. |
| **T7 · Public GitHub Pages (`/docs`)** | Open `/docs/index.html` in incognito (no GitHub login, no PHP). | Auth Gate, IndexedDB upload, 3D House TV all work client-side. |
