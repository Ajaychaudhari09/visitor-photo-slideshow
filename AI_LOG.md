# AI Interaction Log — LumenWall (Assignment 1: Visitor Photo Slideshow)

This log documents key prompts, architectural decisions, and **concrete AI mistakes caught and fixed** across the full build of **LumenWall** (from initial architecture through Three.js 3D Bungalow, Core PHP 8+ & MySQL 8+ migration, and GitHub Pages verification).

---

## Key Prompts & Interactions

1. **Prompt 1 — Phased Architecture & Rubric Alignment:** Directed the AI to plan Assignment 1 in 5 milestone phases (`ASSUMPTIONS.md`, `ARCHITECTURE.md`, `.env.example`, backend, tests, UI, docs) with meaningful git commits rather than a single final commit.
2. **Prompt 2 — UI/UX & Anti-AI-Slop Standards:** Rejected plain/floating UI and instructed the AI to build a cohesive Midnight Black & Electric Blue (`#07090E`, `#0F1420`, `#2563EB`, `#38BDF8`) 60-30-10 design system with sticky glass navbar and pill CTAs.
3. **Prompt 3 — Realistic 3D Bungalow & GLSL Shaders:** Directed the AI to build an interactive Two-Story 3D House + Living Room Smart TV in Three.js (`assets/js/scene3d.js`) with custom GLSL Day/Sunset/Night sky shaders, camera presets (`House`, `Room`, `Front`, `Sofa`, `Cinema`, `Garden`), and live star ratings.
4. **Prompt 4 — Core PHP 8+ & MySQL 8+ Migration + Public GitHub Pages:** Directed the AI to replace the Python backend with zero-framework Core PHP 8+ + MySQL InnoDB (`sql/schema.sql`, `config/db.php`, `api/*.php`) while keeping `/docs` as a pure HTML/CSS/JS static demo for public GitHub Pages without login.
5. **Prompt 5 — Unified Login & First-Time Sign-Up Flow:** Required every unauthenticated visitor to be prompted to **Sign In with Name & Password** (revisiting) or **Sign Up with Name, Password & Consent** (first-time).
6. **Prompt 6 — Scroll Smoothness, 3D TV Placement & Pure-JS `/docs` Verification:** Directed the AI to remove unrequested `about.html`, remove glitchy scroll-hijacking, fix the 3D TV clipping into the first-floor slab, and verify `/docs` runs 100% in JavaScript with zero PHP calls.

---

## AI Mistakes Caught & Fixed

| # | AI Mistake | How We Noticed | How It Was Fixed |
|---|---|---|---|
| 1 | **Slideshow Rotation Replay Bug (`display.js`)** | Fake-clock test (`tests/js/display_harness.js`) showed newly uploaded photos replaying twice in a row because `rotIndex` was not updated. | Synced `rotIndex` to the queued photo's index when prioritizing new uploads. |
| 2 | **MySQL 8.0 Incompatible `ALTER TABLE`** | `sql/schema.sql` used MariaDB-only `ALTER TABLE visitors ADD COLUMN IF NOT EXISTS`, which fails on MySQL 8.0. | Moved `display_name UNIQUE`, `email`, `password_hash`, and `photo_ratings` directly into `CREATE TABLE`. |
| 3 | **3D TV Clipped by First-Floor Slab (`scene3d.js`)** | Visual inspection of the 3D house showed the TV bezel (`y=3.20`, top `4.15`) cutting through the first-floor concrete slab (`y=3.90`). | Lowered the TV bezel and screen center to `y=2.55` (top `3.50`) and adjusted wood slats, `tvGlow`, and camera presets. |
| 4 | **Glitchy Scroll Hijacking & Broken `/docs` Auth** | Testing scroll behavior showed Lenis + GSAP ScrollTrigger camera-switching jitter, and `docs/auth.html` used mismatched `localStorage` keys while `docs/admin.html` was missing. | Removed Lenis/ScrollTrigger hijacking, rewrote `docs/auth.html` and created `docs/admin.html` in pure JS (`IndexedDB` + `localStorage`). |
| 5 | **Visitor Form CSS & Inline Script Syntax Error** | Opening `index.html` showed unstyled email input, unhighlighted active tab button, and broken 3D init from a stray brace. | Added `input[type="email"]`, `.btn.is-active`, and `.checkbox` to `app.css` and fixed the inline `<script>` in `index.html` and `docs/index.html`. |
