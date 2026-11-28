# LumenWall — Visitor Photo Slideshow

A real-time **3D Home Living Room Smart TV** and **Visitor Photo Upload** web application built with **HTML5 / CSS3 / ES6 JavaScript + Three.js (GLSL)** on the frontend, paired with a **Core PHP 8+ (zero frameworks) + MySQL (InnoDB)** backend—plus a standalone **GitHub Pages (`/docs`)** static version using `IndexedDB` and `BroadcastChannel`.

- **GitHub Repository:** https://github.com/Ajaychaudhari09/visitor-photo-slideshow
- **Live GitHub Pages Demo (Pure HTML/CSS/JS):** `https://ajaychaudhari09.github.io/visitor-photo-slideshow/`

---

## Features
- **3D Full House Entry & Living Room TV:** Interactive Three.js house exterior + living room with custom GLSL wall-wash shader, camera presets (`House`, `Room`, `Front`, `Sofa`, `Cinema`), `Evening / Daylight` lighting, and `Prev / Pause / Next / Zoom`.
- **Consent & Returning Visitor Recognition:** Visitors check in with their name and explicit consent (`HttpOnly` cookie token hashed with SHA-256 in MySQL); returning visitors' previous photos move forward automatically.
- **Image Security & Concurrency:** Server-side `finfo` magic-byte check, GD pixel re-encoding (strips EXIF/GPS metadata), atomic `.tmp` -> `rename()`, and MySQL `InnoDB` `SELECT ... FOR UPDATE` per-visitor limit enforcement.

---

## Setup & Run (Core PHP + MySQL)

```bash
# 1. Import MySQL schema
mysql -u root -p < sql/schema.sql

# 2. Configure environment variables
cp .env.example .env
# Edit DB_PASS and ADMIN_PASSWORD in .env

# 3. Start PHP built-in server
php -S 0.0.0.0:8000
```

Open:
- **Home & Upload:** `http://localhost:8000/index.html`
- **3D Home TV Display:** `http://localhost:8000/display.html`
- **Moderation:** `http://localhost:8000/admin.html`

## Frontend Tests

```bash
node tests/js/display_harness.js
```
