# Architecture

## Stack and why

| Layer | Choice | Reason |
|-------|--------|--------|
| Language and web framework | Python 3.12 with Flask | Small, readable, and easy to explain line by line in a live demo. Flask's test client makes the API easy to test without a browser. |
| Storage (records) | SQLite in WAL mode | No separate database server to run. WAL allows reads during writes. `BEGIN IMMEDIATE` makes the photo-limit check atomic, which is needed for simultaneous uploads. |
| Storage (files) | Local disk folder, with random file names | Simple and fast on a single host. File names are generated UUIDs, so user input never forms a path. |
| Image processing | Pillow | Verifies that a file is really an image, re-encodes it to remove metadata, and resizes it. |
| Frontend | Plain HTML, CSS, and JavaScript, no framework | The display runs on a smart TV browser, where a small script is more reliable than a large framework. Nothing needs a build step. |
| Production server | Gunicorn | Standard WSGI server for Flask. Runs with one worker and several threads, which suits SQLite. |
| Tests | pytest for the server, and a Node harness with a fake clock for the display | The display logic is timing-based, so a fake clock tests it precisely without a real browser. |

## Components

- **Visitor page (`/`)** asks for a name and consent, then accepts uploads. It shows the visitor's own photos and lets them remove them.
- **Display page (`/display`)** is full-screen. It polls `/api/slideshow` every 3 seconds and decides what to show next.
- **Admin page (`/admin`)** lets the operator remove photos. It is protected by a session created after the admin password is entered.
- **API** (`/api/*`) handles check-in, uploads, deletions, and the slideshow feed. Each endpoint returns JSON.
- **Media endpoint** (`/media/<id>`) serves a photo only while it is active and not hidden.

## Data model

```mermaid
erDiagram
    VISITORS ||--o{ PHOTOS : uploads
    VISITORS {
        text id PK "UUID"
        text name "shown on display, 1-40 chars"
        text token_hash UK "SHA-256 of the cookie token"
        text consent_at "UTC, last consent given"
        text created_at "UTC"
        text last_active_at "UTC, drives display priority"
    }
    PHOTOS {
        text id PK "UUID"
        text visitor_id FK
        text stored_name "UUID + extension, file on disk"
        text mime "image/jpeg, image/png, image/webp"
        int width
        int height
        int size_bytes
        text created_at "UTC"
        int hidden "1 if removed by admin"
        text deleted_at "NULL while active"
    }
```

Design points:
- Deleted photos keep their row with `deleted_at` set, so there is an audit trail. The file is removed from disk at the same moment.
- Only the hash of the visitor's token is stored. A leaked database cannot be used to take over a visitor's cookie.
- Indexes on `photos.visitor_id` and `photos.created_at` keep the per-visitor count and the slideshow query fast.

## Key flows

### Check-in and returning visitors

```mermaid
sequenceDiagram
    participant V as Visitor browser
    participant S as Flask server
    participant DB as SQLite
    V->>S: POST /api/check-in {name, consent: true}
    alt no valid cookie (first visit)
        S->>DB: INSERT visitor (token_hash)
        S-->>V: 200 + Set-Cookie visitor_token (HttpOnly)
    else valid cookie (returning)
        S->>DB: UPDATE visitor name, last_active_at
        S-->>V: 200 with the visitor's previous photos
    end
```

### Upload and display

```mermaid
sequenceDiagram
    participant V as Visitor browser
    participant S as Flask server
    participant DB as SQLite
    participant D as Display browser
    V->>S: POST /api/photos (multipart)
    S->>S: size check, decode, format check, resize, strip EXIF
    S->>DB: BEGIN IMMEDIATE, count < limit?, INSERT photo, bump visitor
    alt limit reached
        S->>S: delete temp file
        S-->>V: 409 limit reached
    else accepted
        S-->>V: 201 photo
    end
    loop every 3 seconds
        D->>S: GET /api/slideshow
        S-->>D: photos + visitor_active_at
        D->>D: new photo or returning visitor? queue it and show now
    end
```

## Architecture overview

```
 Visitor phone                         Server (one process)                      Display (smart TV)
┌──────────────┐   HTTPS JSON/forms   ┌───────────────────────────┐  poll 3 s  ┌──────────────────┐
│ visitor.html │ ───────────────────▶ │ Flask routes               │ ◀──────── │ display.html     │
│ visitor.js   │ ◀─────────────────── │  ├ check-in / uploads      │ ────────▶ │ display.js       │
└──────────────┘   cookie (HttpOnly)  │  ├ slideshow feed          │  photos   └──────────────────┘
                                      │  ├ media (served files)    │
                                      │  └ admin (session login)   │
                                      │ Media pipeline (Pillow)    │
                                      │ SQLite (WAL)  ┌──────────┐ │
                                      │               │ visitors │ │
                                      │               │ photos   │ │
                                      │               └──────────┘ │
                                      │ Upload folder (UUID files) │
                                      └───────────────────────────┘
```

## Concurrency

- Each request has its own SQLite connection, which is closed at the end of the request.
- Writes that must be atomic run inside `BEGIN IMMEDIATE`. The limit check and the insert happen in one transaction, so eight simultaneous uploads with a limit of three produce exactly three photos. The test suite checks this.
- A file is written before its database row. If the insert fails, the file is deleted, so no orphan files remain.
- The display never blocks an upload. Polling is read-only.

## Security summary

- Uploads: size limit before decoding, magic-number check against the extension, decompression-bomb guard, re-encoding, random file names, and `X-Content-Type-Options: nosniff` on media.
- Cookies: HttpOnly, SameSite=Lax, Secure in production. Only hashed tokens are stored.
- Admin: session cookie, constant-time password comparison, and a 1-second delay on failure.
- Forms and cross-site requests: state-changing actions use POST or DELETE, and session and visitor cookies use SameSite=Lax, which stops most cross-site form submissions.
- API responses are marked `Cache-Control: no-store`.

## Known limits and how to grow

| Limit | Future change |
|-------|---------------|
| One process, one SQLite file | Move to PostgreSQL and object storage (for example S3) for several servers. |
| Polling every 3 seconds | Server-Sent Events or WebSockets for instant updates. |
| No HEIC support | Add a HEIC decoder (for example `pillow-heif`) or ask iPhone users to convert. |
| Admin uses one shared password | Add individual accounts and two-factor authentication. |
| No profanity or face-blur moderation | Add a moderation queue before display, if the event requires it. |
