# Assumptions

The brief left many details open. Each gap I filled is listed below with the choice made and the reason.

## Visitor identity

| # | Gap | Choice | Why |
|---|-----|--------|-----|
| A1 | How is a returning visitor identified? | A random token stored in an HttpOnly cookie. Only its SHA-256 hash is stored on the server. | Names are not unique and can be typed by anyone. A cookie ties the visit to one browser without asking for an account. |
| A2 | What if the same person visits from a different phone? | They are treated as a new visitor. | Recovering identity across devices needs an email or account, which the brief does not ask for. Limitation accepted. |
| A3 | Can someone claim another person's name? | Names are display labels only. Possession of a cookie is what grants access to a visitor's photos. Anyone can type any name, so names are not verified. | Verifying names would need accounts. Moderation (A17) covers abuse. |
| A4 | How long does a visitor stay recognised? | 90 days (`VISITOR_COOKIE_DAYS`). | Long enough for an event series or repeat visits, short enough to limit a shared device's exposure. |

## Privacy and consent

| # | Gap | Choice | Why |
|---|-----|--------|-----|
| A5 | How is consent given? | A required checkbox at every check-in: "I agree that my photos and my name may be shown on this public display." | Photos of people are displayed publicly. Consent must be explicit, and asking on each check-in means a shared device cannot be checked in silently. |
| A6 | Is consent recorded? | Yes, the time of the last consent is stored with the visitor. | Gives the owner an audit trail if a complaint arrives. |
| A7 | Are visitor names shown? | Yes by default, under each photo. Set `SHOW_NAMES_ON_DISPLAY=false` to hide them. | The brief asks for names. The consent text states that names are shown, and the owner can turn this off. |
| A8 | Can a visitor remove their photos? | Yes. One photo or all of them, at any time, from the visitor page. Files are deleted from disk immediately. | Consent can be withdrawn, and the GDPR-style "right to erasure" is a sensible default even outside the EU. |
| A9 | Are photos moderated before they show? | No. Photos go live as soon as the upload completes. An admin can remove any photo after the fact. | The brief requires that a photo plays as soon as its upload completes. Pre-approval would contradict that. Risk accepted and documented. |
| A10 | Are photos kept forever? | No. Photos older than 30 days (`PHOTO_RETENTION_DAYS`) are removed from the wall and deleted from disk. | Data minimisation. The retention period is configurable. |
| A11 | Are metadata (GPS, camera model) kept? | No. Every photo is re-encoded, which removes EXIF metadata. Rotation is applied first so photos stay upright. | Phone photos often contain GPS coordinates. Showing them publicly would leak where a visitor was. |
| A12 | Are children allowed? | The app does not check age. The consent text asks the visitor to agree, and the venue is responsible for applying its own rule (for example, parental consent). | Age verification would need personal data, which goes against the privacy aim. Flagged as a venue responsibility. |

## Upload rules

| # | Gap | Choice | Why |
|---|-----|--------|-----|
| A13 | Which formats are accepted? | JPG/JPEG, PNG, and WEBP. | Common formats that every browser can display. |
| A14 | Is the file extension trusted? | No. The file must decode as the image type its extension claims. Corrupt files and "fake" images are rejected. | A renamed text or script file must not reach the display. |
| A15 | Size and count limits? | 5 MB per photo, 10 photos per visitor. Both configurable. Up to 3 files upload in parallel from one browser. | Keeps storage and display bandwidth predictable. The limit is checked again inside a database lock so concurrent uploads cannot exceed it. |
| A16 | Oversized pixel dimensions? | Images over 40 megapixels are rejected, and images are resized to a 1920 px longest side. | Stops "decompression bomb" files from exhausting memory. Resizing keeps the display fast. |
| A17 | HEIC files (iPhone default)? | Not accepted. The visitor page tells them to choose JPG, PNG, or WEBP. | HEIC needs an extra decoder library. Documented as the main usability gap for iPhone users. |

## Display behaviour

| # | Gap | Choice | Why |
|---|-----|--------|-----|
| A18 | How long does each photo show? | 8 seconds (`SLIDE_SECONDS`). | Long enough to read a caption, short enough to keep the wall lively. |
| A19 | What does "as soon as an upload completes, the photo plays" mean? | The display checks for new photos every 3 seconds. A new photo interrupts the current slide and plays immediately. | Polling is simpler and more reliable on a smart TV browser than a live socket. The worst-case delay is about 3 seconds plus the image load. |
| A20 | How do returning visitors' previous photos play? | When a visitor checks in again, or uploads, all of their photos are moved to the front of the queue, after any brand-new uploads. | Matches the brief. Their earlier photos appear when they are present, without stopping the wall. |
| A21 | What plays when there are no photos? | An empty-state message with the public URL. | A helpful prompt for the first visitor. |
| A22 | What if a file is missing or broken? | It is skipped, so the wall keeps moving. | A single bad file must not freeze a public screen. |

## Operations and security

| # | Gap | Choice | Why |
|---|-----|--------|-----|
| A23 | Who manages the wall? | One admin with a shared password (`ADMIN_PASSWORD`). Sign-in is session-based. Failed attempts are slowed by a 1-second delay. | A single operator is the realistic case for a venue. No account system is needed. |
| A24 | Brute-force protection? | Only the 1-second delay. No lockout. | Enough for a low-value password on a small event. A stronger password is required, and the README says so. |
| A25 | Cookies | HttpOnly, SameSite=Lax, and Secure when `COOKIE_SECURE=true`. | Stops page scripts reading the token and blocks most cross-site request forgery. |
| A26 | Several uploads at once | Handled per request. SQLite runs in WAL mode with a busy timeout. Limit checks run inside `BEGIN IMMEDIATE`. Failed writes delete their file. | Proven by the concurrency test, which fires 8 uploads at once and expects exactly 3 to succeed with no orphan files. |
| A27 | Scale | One server process with one SQLite file, which suits one venue or event. | The brief describes a single display. Moving to multiple servers would need PostgreSQL and shared file storage, noted in ARCHITECTURE.md. |
| A28 | Timestamps | Stored in UTC, ISO 8601. | Avoids time-zone bugs across devices. |
| A29 | Name validation | 1 to 40 characters after trimming. No profanity filter. | Keeps the display readable. A filter would be a future addition, and the admin can remove any photo. |
