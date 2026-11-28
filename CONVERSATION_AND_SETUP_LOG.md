# Full Conversation History, Git Evolution, Three.js Journey & Setup Guide (Projects 1 & 2)

This document captures the **complete end-to-end engineering journey** for both **Assignment 1 (LumenWall — Visitor Photo Slideshow)** and **Assignment 2 (BoxMint — Customer Loyalty Rewards System)**, including the git commit evolution, how we arrived at Three.js + Core PHP 8+ + MySQL 8+, every iteration through HTML/CSS/JavaScript, and the full turn-by-turn conversation log.

- **Assignment 1 Repo:** https://github.com/Ajaychaudhari09/visitor-photo-slideshow
- **Assignment 1 GitHub Pages:** https://ajaychaudhari09.github.io/visitor-photo-slideshow/
- **Assignment 2 Repo:** https://github.com/Ajaychaudhari09/customer-loyalty-rewards
- **Assignment 2 GitHub Pages:** https://ajaychaudhari09.github.io/customer-loyalty-rewards/

---

## 1. How Both Projects Evolved to Three.js + Core PHP + MySQL (Git Commit History)

### Project 1 (`visitor-photo-slideshow`)
1. `6610431` — Initial Flask Photo Wall unifying upload, display, and admin UI.
2. `d3668bb` — Added standalone HTML/CSS/JS frontend in `/docs` for GitHub Pages.
3. `37ed4a6`, `1868137`, `a6468f8`, `891d060`, `c769cfb`, `ba653ee`, `1ca6b02` — **Three.js & UI Evolution:** Introduced Three.js 3D living room, rebranded to LumenWall, refined to Midnight Black & Electric Blue (60-30-10 palette), added pill CTAs, and built the full 3D house exterior entry (`House`, `Room`, `Front`, `Sofa`, `Cinema`, `Garden` presets).
4. `821c025`, `c57e50e` — **Core PHP + MySQL Migration & GLSL:** Migrated backend from Python/SQLite to zero-framework Core PHP 8+ + MySQL InnoDB, added custom GLSL Day/Sunset/Night sky shaders, login/signup, and live 1–5 star photo ratings.
5. `28355c6` (Chat Iteration 1) — Fixed MySQL 8.0 schema, added Name+Password login & First-Time Sign Up Auth Gate on `index.html`, and synced `/docs`.
6. `232b3d6` (Chat Iteration 2) — Removed `about.html`, removed glitchy Lenis/ScrollTrigger scroll hijacking, and fixed 3D TV floor clipping (`y=3.2` &rarr; `y=2.55`).
7. `5077ca7` (Chat Iteration 3) — Rewrote `docs/auth.html` and created `docs/admin.html` in 100% pure JS for GitHub Pages.
8. `211aed3` (Chat Iteration 4) — Fixed visitor form CSS (`input[type="email"]`, `.btn.is-active`, `.checkbox`), fixed `index.html` inline script brace, and added `CONVERSATION_AND_SETUP_LOG.md`.

### Project 2 (`customer-loyalty-rewards`)
1. `9aa0991`, `2283cab`, `214ea59` — Built Customer Claim Portal, Owner Console, GitHub Pages demo, SQLite concurrency fixes, and initial docs.
2. `abc88a1`, `6f48e4a`, `ed738d6`, `7966be0`, `839c5c4`, `59628ea` — **Three.js & UI Evolution:** Built scroll-reactive Three.js Factory Box & Loyalty Stage, tier progress bar, and Midnight Black & Electric Blue (60-30-10) UI with pill CTAs.
3. `147d805`, `54a543b` — **Core PHP + MySQL Migration:** Migrated backend to Core PHP 8+ + MySQL InnoDB (`HMAC-SHA256` codes, `FOR UPDATE` locking, `point_ledger`, `fraud_alerts`, `product_ratings`).
4. `2d18436` (Chat Iteration 1) — Bound `claim.php`, `redeem.php`, `rate.php`, and `customer.php` to authenticated PHP sessions (`currentCustomer()`), fixed MySQL 8.0 schema, added Name+Password Auth Gate, upgraded `loyalty3d.js` with Factory Box + Home Delivery diorama + spherical orbit, and fixed `/admin` &rarr; `admin.html`.
5. `4080684` (Chat Iteration 2) — Removed `about.html`, removed Lenis/ScrollTrigger & `scrollY` jitter, restoring smooth native scrolling.
6. `704c875` (Chat Iteration 3) — Rewrote `docs/auth.html` and `docs/js/admin.js` in 100% pure JS using `bm_demo_store` in `localStorage`.
7. `d958c4a` (Chat Iteration 4) — Fixed `index.html` inline script syntax, added `.btn.is-active`, and added `CONVERSATION_AND_SETUP_LOG.md`.

---

## 2. Full Turn-by-Turn Chat Conversation & Decisions

- **Turn 1 — Full Upgrade & Auth Gate:**
  - *User:* Asked to upgrade both projects for Core PHP + MySQL, verify all Assignment 1 & 2 requirements, prompt visitors/customers to login or sign up (revisiting users login with Name + Password; first-time users sign up), enhance 3D + scroll UI, add documentation, and ensure GitHub & GitHub Pages are publicly accessible without login.
  - *Assistant Analysis & Action:* Audited all PHP/SQL/HTML/JS files. Caught MySQL 8.0 `ADD COLUMN IF NOT EXISTS` syntax errors in both `sql/schema.sql` files, caught unauthenticated `claim.php`/`redeem.php`/`rate.php`/`customer.php` in Project 2, caught email-only login in Project 1, and caught `/admin` 404 link in Project 2. Implemented unified Auth Gates, session-bound PHP APIs, and Three.js + GSAP/Lenis scroll motion.
- **Turn 2 — Removing `about.html`, Fixing Glitchy Scroll & Fixing 3D TV Floor Clipping:**
  - *User:* Instructed not to add `about.html` inside the websites (documentation belongs on GitHub), reported glitchy scroll animation in both projects, and reported that the TV inside the 3D house was being cut by the floor.
  - *Assistant Analysis & Action:* Deleted `about.html` and `docs/about.html` from both projects; removed Lenis wheel-hijacking, GSAP ScrollTrigger camera-switching, and `window.scrollY` rotation jitter; inspected `scene3d.js` and discovered the TV bezel (height `1.9`, centered at `y=3.2`, top `4.15`) was intersecting the first-floor concrete slab (`y=3.90`). Lowered TV center to `y=2.55` (top `3.50`) and updated camera presets.
- **Turn 3 — Database Import Guide & Submission PDFs:**
  - *User:* Requested full Core PHP + MySQL setup/import instructions, submission PDFs for Assignment 1 & 2, and verified ZIPs.
  - *Assistant Analysis & Action:* Ran static verification across all 19 PHP files and 11 MySQL tables, and generated `Assignment_1_Submission_LumenWall.pdf` and `Assignment_2_Submission_BoxMint.pdf`.
- **Turn 4 — Verifying Pure-JS GitHub Pages (`/docs`) & PC Run Instructions:**
  - *User:* Requested verification that all Assignment 1 & 2 guidelines are met, clear PC run instructions, and confirmation that GitHub Pages runs properly via JavaScript.
  - *Assistant Analysis & Action:* Audited `/docs` and found `docs/auth.html` used mismatched `localStorage` keys, `docs/admin.html` was missing in Project 1, and `docs/js/admin.js` in Project 2 still called `.php` endpoints. Rewrote all `/docs` files in 100% pure JS (`IndexedDB` + `localStorage`) with zero `.php` calls.
- **Turn 5 — Fixing Visitor Form CSS & Adding Combined Setup + Conversation Docs:**
  - *User:* Reported CSS not working in the visitor form and requested full conversation history in GitHub linked from submission PDFs, plus a combined Step 1 & Step 2 setup/troubleshooting/iterations PDF.
  - *Assistant Analysis & Action:* Found `input[type="email"]`, `.btn.is-active`, and `.checkbox` missing from `app.css`, and a stray brace/comma from regex cleanup in `index.html` inline `<script>`. Fixed all CSS/JS, created `CONVERSATION_AND_SETUP_LOG.md`, updated both submission PDFs, and compiled `Setup_and_Iterations_Guide_Projects_1_and_2.pdf`.
- **Turn 6 — Complete Unabridged Chat & Three.js History:**
  - *User:* Requested the complete chat conversation, git commits, HTML/CSS/JS iteration count, and Three.js evolution in full detail for both projects.
  - *Assistant Action:* Expanded `CONVERSATION_AND_SETUP_LOG.md` in both repos with exact git commit hashes and turn-by-turn history, and compiled `Full_Conversation_History_Projects_1_and_2.pdf`.

---

## 3. Quick PC Setup (Core PHP 8+ & MySQL 8+)

1. **Step 1 — Import Database (`sql/schema.sql`):** In phpMyAdmin (**Import** tab) or MySQL CLI (`mysql -u root -p < sql/schema.sql`), import `sql/schema.sql` for each project (`lumenwall` and `boxmint`).
2. **Step 2 — Configure `.env` & Run PHP:** Copy `.env.example` to `.env`, set `DB_PASS` and secrets, ensure `pdo_mysql`, `gd`, and `fileinfo` are enabled in `php.ini`, and run `php -S 0.0.0.0:8000` (Project 1) and `php -S 0.0.0.0:8001` (Project 2).
