# System Architecture

## 1. Tech Stack & Rationale

| Layer | Choice | Why |
| :--- | :--- | :--- |
| **Backend API** | **Python 3.11 + FastAPI** | Async I/O for concurrent uploads and SSE streaming, automatic OpenAPI docs, minimal boilerplate. |
| **Database** | **SQLite (WAL mode)** | Zero-config single-file persistence; WAL mode supports concurrent readers (TV display) alongside serialized writers (uploads). |
| **Image Security** | **Pillow (PIL)** | Verifies actual image structure and strips EXIF/GPS metadata by re-encoding clean pixel buffers. |
| **Real-Time Sync** | **Server-Sent Events (SSE)** | Lightweight, unidirectional push from server to Smart TV over standard HTTP—simpler and more resilient than WebSockets for a TV display. |
| **Frontend UI** | **Vanilla HTML5 / CSS3 / ES6 JS** | Zero build step, instant load on Smart TV browsers and mobile phones, no framework bloat. |
| **GitHub Pages** | **Static `/docs` Showcase** | Allows teachers to view project docs and a two-tab `BroadcastChannel` browser demo directly on GitHub Pages. |

---

## 2. System & Concurrency Diagram

```mermaid
flowchart LR
    subgraph Visitors["Visitor Phones (Concurrent)"]
        V1["Visitor A (/upload)"]
        V2["Visitor B (/upload)"]
    end

    subgraph Backend["FastAPI Server"]
        API["POST /api/upload\n- Rate Limiter\n- Consent Check\n- Magic-Byte + Pillow EXIF Strip\n- UUID Atomic Write"]
        ID["Identity Service\nName + Hashed PIN"]
        Q["Fair Slideshow Scheduler\n(asyncio.Lock + Priority Queue)"]
        SSE["GET /api/stream\n(Server-Sent Events)"]
    end

    subgraph Storage["Persistence"]
        DB[("SQLite WAL\nvisitors, photos, consent_logs")]
        FS[("Local Disk\n/data/uploads/<uuid>.webp")]
    end

    subgraph Display["Smart TV / Computer Display"]
        TV["/display\n10-Foot Crossfade Player + QR"]
    end

    V1 -->|Multipart POST| API
    V2 -->|Multipart POST| API
    API --> ID
    ID --> DB
    API --> FS
    API -->|Enqueue New + Returning History| Q
    Q -->|Push Slide Event| SSE
    SSE -->|Real-Time Event| TV
    TV -->|GET /api/photos/:id| FS
```

---

## 3. Data Model (SQLite)

```mermaid
erDiagram
    VISITORS ||--o{ PHOTOS : uploads
    VISITORS ||--o{ CONSENT_LOGS : gives

    VISITORS {
        string id PK "UUID"
        string display_name "Sanitized display name"
        string normalized_name "Lowercase trimmed name"
        string pin_hash "SHA-256(pin + pepper)"
        datetime created_at
        datetime last_seen_at
    }

    PHOTOS {
        string id PK "UUID"
        string visitor_id FK
        string stored_filename "UUID.jpg / .png / .webp"
        string mime_type
        int file_size_bytes
        int width
        int height
        boolean is_deleted "Soft delete for takedowns"
        datetime uploaded_at
    }

    CONSENT_LOGS {
        string id PK "UUID"
        string visitor_id FK
        boolean consented
        string policy_version
        string client_ip_hash "Hashed IP for audit"
        datetime recorded_at
    }
```

---

## 4. Slideshow Scheduling Algorithm (Design)

1. **Immediate Priority Queue:** When an upload finishes validation and disk write, its `photo_id` is pushed into an in-memory priority deque and broadcast via SSE so `/display` transitions immediately.
2. **Returning Visitor Hydration:** On a returning visitor's upload, the scheduler queries up to `MAX_RETURNING_HISTORY_SLIDES` (10) of their non-deleted prior photos and appends them to the rotation queue.
3. **Fair Interleaving:** Rotation cycles round-robin across active visitors (`Visitor A -> Visitor B -> Visitor A`) rather than playing one visitor's entire history back-to-back, preventing queue starvation during busy events.
