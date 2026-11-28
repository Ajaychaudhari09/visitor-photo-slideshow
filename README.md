# LumenWall — Visitor Photo Slideshow (Assignment 1)

A real-time **3D House & Living Room Smart TV** and **Visitor Photo Upload** web application built with **HTML5 / CSS3 / ES6 JavaScript + Three.js (GLSL)** on the frontend, paired with a **Core PHP 8+ (zero frameworks) + MySQL 8+ (InnoDB)** backend—plus a standalone **GitHub Pages (`/docs`)** public demo using `IndexedDB` and `BroadcastChannel`.

- **GitHub Repository:** `https://github.com/Ajaychaudhari09/visitor-photo-slideshow` (Public, accessible without login)
- **Live GitHub Pages Demo:** `https://ajaychaudhari09.github.io/visitor-photo-slideshow/`

---

## Key Features & Assignment 1 Requirements

1. **First-Time Sign Up & Revisiting Name + Password Login (`index.html`, `auth.html`, `api/auth.php`):**
   - When a visitor opens the app without an active session, they are prompted to either **Sign In (Name & Password)** if revisiting or **Sign Up (Name, Password, Optional Email & Public Display Consent)** if visiting for the first time.
   - Passwords are hashed with `password_hash(..., PASSWORD_DEFAULT)` and verified with `password_verify()`.
   - Active sessions issue a 256-bit `HttpOnly` cookie token stored as a SHA-256 hash in MySQL `visitors.token_hash`.
   - Returning visitors automatically have their previous photos restored and prioritized in the slideshow rotation.
2. **Privacy, Consent & Image Sanitization (`api/photos.php`):**
   - Explicit public display consent checkbox is required on sign-up and recorded with a UTC timestamp (`consent_at`).
   - Server-side `finfo` magic-byte verification (JPG, PNG, WEBP only), 5 MB / 25 MP cap, and PHP GD pixel re-encoding strip all EXIF/GPS metadata.
   - Visitors can delete individual photos or all of their photos anytime.
3. **Concurrent Multi-User Uploads & Smart TV Playback (`api/slideshow.php`, `display.html`):**
   - Atomic `.tmp` &rarr; `rename()` file writes and MySQL `InnoDB` `SELECT ... FOR UPDATE` row locking prevent race conditions on the 10-photo-per-visitor limit.
   - Smart TV display polls every 5 seconds and cycles each photo for 8 seconds with live star ratings (`api/rate.php`).
4. **3D House & Scroll Choreography (`assets/js/scene3d.js`, `assets/js/scroll-motion.js`):**
   - Interactive Three.js Two-Story 3D Bungalow & Living Room Smart TV with custom GLSL Day/Sunset/Night sky & grass shaders, camera presets (`House`, `Room`, `Front`, `Sofa`, `Cinema`, `Garden`, `Balcony`, `Interior`), lighting cycle, and native smooth scrolling.

---

## Setup & Run (Core PHP + MySQL)

```bash
# 1. Import MySQL 8+ schema
mysql -u root -p < sql/schema.sql

# 2. Configure environment variables (never commit .env)
cp .env.example .env
# Edit DB_PASS and ADMIN_PASSWORD in .env

# 3. Start Core PHP built-in server
php -S 0.0.0.0:8000
```

Open in your browser:
- **Home, Auth Gate & Upload:** `http://localhost:8000/index.html`
- **Live 3D Home TV Display:** `http://localhost:8000/display.html`
- **Sign In / Sign Up:** `http://localhost:8000/auth.html`
- **Moderation Console:** `http://localhost:8000/admin.html`

---

## Public GitHub Pages Deployment (No Login Required)

1. Ensure the GitHub repository visibility is set to **Public** (**Settings &rarr; General &rarr; Danger Zone &rarr; Change visibility**).
2. Go to **Settings &rarr; Pages**, select **Deploy from a branch**, choose **`main`** and folder **`/docs`**, and click **Save**.
3. Wait ~1 minute and share `https://<your-username>.github.io/visitor-photo-slideshow/` — anyone can open `index.html`, `display.html`, `auth.html`, and `admin.html` without logging into GitHub.

---

## Tests

See [`TESTS.md`](TESTS.md) for the automated frontend harness (`node tests/js/display_harness.js`) and manual end-to-end Core PHP + MySQL verification plan.

## Conversation History & Setup Log

See [`CONVERSATION_AND_SETUP_LOG.md`](CONVERSATION_AND_SETUP_LOG.md) for the full 4-iteration engineering log, bug fixes, and step-by-step PC setup guide.
