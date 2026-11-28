import asyncio
import os
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from app.config import BASE_DIR, settings
from app.database import get_connection, init_db
from app.scheduler import SlideItem, SlideshowScheduler
from app.security import (
    SecurityValidationError,
    SlidingWindowRateLimiter,
    atomic_write_image,
    hash_ip,
    hash_pin,
    normalize_or_generate_pin,
    sanitize_display_name,
    validate_and_strip_image,
)

STATIC_DIR = BASE_DIR / "static"
scheduler = SlideshowScheduler(slide_duration_seconds=settings.slide_duration_seconds)
rate_limiter = SlidingWindowRateLimiter(max_requests=settings.upload_rate_limit_per_minute, window_seconds=60)
pin_rate_limiter = SlidingWindowRateLimiter(max_requests=15, window_seconds=60)
_db_write_lock = asyncio.Lock()


def _load_initial_slides() -> List[SlideItem]:
    with get_connection(settings.database_path) as conn:
        rows = conn.execute(
            """
            SELECT p.id, p.visitor_id, v.display_name, p.mime_type, p.width, p.height, p.uploaded_at
            FROM photos p
            JOIN visitors v ON v.id = p.visitor_id
            WHERE p.is_deleted = 0
            ORDER BY p.uploaded_at DESC
            LIMIT 100
            """
        ).fetchall()
    return [
        SlideItem(
            photo_id=row["id"],
            visitor_id=row["visitor_id"],
            visitor_name=row["display_name"],
            mime_type=row["mime_type"],
            width=row["width"],
            height=row["height"],
            uploaded_at=row["uploaded_at"],
            is_returning_history=False,
        )
        for row in rows
    ]


async def _slideshow_loop() -> None:
    while True:
        await asyncio.sleep(settings.slide_duration_seconds)
        await scheduler.advance_tick()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db(settings.database_path)
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    await scheduler.bootstrap_from_db(_load_initial_slides())
    ticker_task = asyncio.create_task(_slideshow_loop())
    try:
        yield
    finally:
        ticker_task.cancel()
        try:
            await ticker_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Visitor Photo Slideshow",
    description="Real-time Smart TV visitor photo slideshow with returning-visitor recognition and privacy-first uploads.",
    version="1.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response

if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/", include_in_schema=False)
async def root() -> RedirectResponse:
    return RedirectResponse(url="/display")


@app.get("/display", response_class=HTMLResponse, include_in_schema=False)
async def display_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "display.html")


@app.get("/upload", response_class=HTMLResponse, include_in_schema=False)
async def upload_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "upload.html")


@app.get("/api/health")
async def health() -> JSONResponse:
    state = await scheduler.get_state()
    return JSONResponse({"status": "ok", **state})


@app.get("/api/slideshow/state")
async def slideshow_state() -> JSONResponse:
    return JSONResponse(await scheduler.get_state())


@app.post("/api/slideshow/next")
async def slideshow_next() -> JSONResponse:
    await scheduler.advance_tick()
    return JSONResponse(await scheduler.get_state())


@app.get("/api/stream")
async def slideshow_stream(request: Request) -> StreamingResponse:
    queue = await scheduler.subscribe()

    async def event_generator():
        try:
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield msg
                except asyncio.TimeoutError:
                    yield "event: ping\ndata: {}\n\n"
        finally:
            await scheduler.unsubscribe(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/upload")
async def upload_photos(
    request: Request,
    name: str = Form(...),
    pin: Optional[str] = Form(None),
    consent: bool = Form(False),
    files: List[UploadFile] = File(...),
) -> JSONResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not rate_limiter.allow(client_ip):
        raise HTTPException(status_code=429, detail="Too many uploads from this device. Please wait a minute.")

    if not consent:
        raise HTTPException(
            status_code=400,
            detail="Explicit privacy consent is required before photos can be displayed publicly.",
        )

    if not files or len(files) > settings.max_files_per_upload:
        raise HTTPException(
            status_code=400,
            detail=f"Please upload between 1 and {settings.max_files_per_upload} photos per batch.",
        )

    try:
        display_name, normalized_name = sanitize_display_name(name)
        resolved_pin, pin_generated = normalize_or_generate_pin(pin)
    except SecurityValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    processed_images = []
    for upload in files:
        raw = await upload.read(settings.max_file_size_bytes + 1)
        try:
            clean_bytes, mime_type, ext, width, height = validate_and_strip_image(
                raw,
                max_bytes=settings.max_file_size_bytes,
                allowed_mimes=settings.allowed_mime_types,
            )
            processed_images.append((clean_bytes, mime_type, ext, width, height))
        except SecurityValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    pin_digest = hash_pin(resolved_pin, settings.visitor_token_pepper)
    ip_digest = hash_ip(client_ip, settings.visitor_token_pepper)
    now_iso = datetime.now(timezone.utc).isoformat()

    saved_filenames: List[str] = []
    new_slide_items: List[SlideItem] = []
    returning_slide_items: List[SlideItem] = []

    try:
        for clean_bytes, _, ext, _, _ in processed_images:
            saved_filenames.append(atomic_write_image(settings.upload_dir, clean_bytes, ext))

        async with _db_write_lock:
            with get_connection(settings.database_path) as conn:
                existing_visitor = conn.execute(
                    "SELECT id, display_name FROM visitors WHERE normalized_name = ? AND pin_hash = ?",
                    (normalized_name, pin_digest),
                ).fetchone()

                is_returning = existing_visitor is not None
                if existing_visitor:
                    visitor_id = existing_visitor["id"]
                    conn.execute(
                        "UPDATE visitors SET display_name = ?, last_seen_at = ? WHERE id = ?",
                        (display_name, now_iso, visitor_id),
                    )
                    prior_rows = conn.execute(
                        """
                        SELECT id, mime_type, width, height, uploaded_at
                        FROM photos
                        WHERE visitor_id = ? AND is_deleted = 0
                        ORDER BY uploaded_at DESC
                        LIMIT ?
                        """,
                        (visitor_id, settings.max_returning_history_slides),
                    ).fetchall()
                    for row in prior_rows:
                        returning_slide_items.append(
                            SlideItem(
                                photo_id=row["id"],
                                visitor_id=visitor_id,
                                visitor_name=display_name,
                                mime_type=row["mime_type"],
                                width=row["width"],
                                height=row["height"],
                                uploaded_at=row["uploaded_at"],
                                is_returning_history=True,
                            )
                        )
                else:
                    visitor_id = str(uuid.uuid4())
                    conn.execute(
                        """
                        INSERT INTO visitors (id, display_name, normalized_name, pin_hash, created_at, last_seen_at)
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (visitor_id, display_name, normalized_name, pin_digest, now_iso, now_iso),
                    )

                conn.execute(
                    """
                    INSERT INTO consent_logs (id, visitor_id, consented, policy_version, client_ip_hash, recorded_at)
                    VALUES (?, ?, 1, 'v1.0', ?, ?)
                    """,
                    (str(uuid.uuid4()), visitor_id, ip_digest, now_iso),
                )

                for filename, (clean_bytes, mime_type, _, width, height) in zip(saved_filenames, processed_images):
                    photo_id = str(uuid.uuid4())
                    conn.execute(
                        """
                        INSERT INTO photos (id, visitor_id, stored_filename, mime_type, file_size_bytes, width, height, is_deleted, uploaded_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
                        """,
                        (photo_id, visitor_id, filename, mime_type, len(clean_bytes), width, height, now_iso),
                    )
                    new_slide_items.append(
                        SlideItem(
                            photo_id=photo_id,
                            visitor_id=visitor_id,
                            visitor_name=display_name,
                            mime_type=mime_type,
                            width=width,
                            height=height,
                            uploaded_at=now_iso,
                            is_returning_history=False,
                        )
                    )
    except Exception:
        for fname in saved_filenames:
            try:
                (settings.upload_dir / fname).unlink(missing_ok=True)
            except OSError:
                pass
        raise

    await scheduler.enqueue_upload(new_slide_items, returning_slide_items)

    return JSONResponse(
        status_code=201,
        content={
            "visitor_id": visitor_id,
            "visitor_name": display_name,
            "pin": resolved_pin,
            "pin_generated": pin_generated,
            "is_returning_visitor": is_returning,
            "uploaded_count": len(new_slide_items),
            "returning_history_queued": len(returning_slide_items),
            "uploaded_photos": [item.to_payload() for item in new_slide_items],
        },
    )


@app.get("/api/visitor/photos")
async def list_visitor_photos(
    request: Request,
    name: str = Query(...),
    pin: Optional[str] = Query(None),
    x_visitor_pin: Optional[str] = Header(None, alias="X-Visitor-Pin"),
) -> JSONResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not pin_rate_limiter.allow(f"list:{client_ip}"):
        raise HTTPException(status_code=429, detail="Too many PIN attempts. Please wait a minute.")

    raw_pin = x_visitor_pin if x_visitor_pin is not None else pin
    try:
        _, normalized_name = sanitize_display_name(name)
        resolved_pin, generated = normalize_or_generate_pin(raw_pin)
        if generated:
            raise SecurityValidationError("PIN is required.")
    except SecurityValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    pin_digest = hash_pin(resolved_pin, settings.visitor_token_pepper)
    with get_connection(settings.database_path) as conn:
        visitor = conn.execute(
            "SELECT id, display_name FROM visitors WHERE normalized_name = ? AND pin_hash = ?",
            (normalized_name, pin_digest),
        ).fetchone()
        if not visitor:
            raise HTTPException(status_code=404, detail="No matching visitor found for that name and PIN.")
        rows = conn.execute(
            """
            SELECT id, mime_type, width, height, uploaded_at
            FROM photos
            WHERE visitor_id = ? AND is_deleted = 0
            ORDER BY uploaded_at DESC
            """,
            (visitor["id"],),
        ).fetchall()

    return JSONResponse(
        {
            "visitor_name": visitor["display_name"],
            "photos": [
                {
                    "photo_id": r["id"],
                    "image_url": f"/api/photos/{r['id']}",
                    "mime_type": r["mime_type"],
                    "width": r["width"],
                    "height": r["height"],
                    "uploaded_at": r["uploaded_at"],
                }
                for r in rows
            ],
        }
    )


@app.post("/api/visitor/replay")
async def replay_visitor_photos(
    request: Request,
    name: str = Query(...),
    pin: Optional[str] = Query(None),
    x_visitor_pin: Optional[str] = Header(None, alias="X-Visitor-Pin"),
) -> JSONResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not pin_rate_limiter.allow(f"replay:{client_ip}"):
        raise HTTPException(status_code=429, detail="Too many PIN attempts. Please wait a minute.")

    raw_pin = x_visitor_pin if x_visitor_pin is not None else pin
    try:
        _, normalized_name = sanitize_display_name(name)
        resolved_pin, generated = normalize_or_generate_pin(raw_pin)
        if generated:
            raise SecurityValidationError("PIN is required.")
    except SecurityValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    pin_digest = hash_pin(resolved_pin, settings.visitor_token_pepper)
    with get_connection(settings.database_path) as conn:
        visitor = conn.execute(
            "SELECT id, display_name FROM visitors WHERE normalized_name = ? AND pin_hash = ?",
            (normalized_name, pin_digest),
        ).fetchone()
        if not visitor:
            raise HTTPException(status_code=404, detail="No matching visitor found for that name and PIN.")
        rows = conn.execute(
            """
            SELECT id, mime_type, width, height, uploaded_at
            FROM photos
            WHERE visitor_id = ? AND is_deleted = 0
            ORDER BY uploaded_at DESC
            LIMIT ?
            """,
            (visitor["id"], settings.max_returning_history_slides),
        ).fetchall()

    if not rows:
        raise HTTPException(status_code=404, detail="No active photos found to replay.")

    items = [
        SlideItem(
            photo_id=r["id"],
            visitor_id=visitor["id"],
            visitor_name=visitor["display_name"],
            mime_type=r["mime_type"],
            width=r["width"],
            height=r["height"],
            uploaded_at=r["uploaded_at"],
            is_returning_history=True,
        )
        for r in rows
    ]
    await scheduler.enqueue_upload([items[0]], items[1:])
    return JSONResponse({"status": "replaying", "visitor_name": visitor["display_name"], "queued_count": len(items)})


@app.delete("/api/photos/{photo_id}")
async def delete_photo(
    request: Request,
    photo_id: str,
    name: str = Query(...),
    pin: Optional[str] = Query(None),
    x_visitor_pin: Optional[str] = Header(None, alias="X-Visitor-Pin"),
) -> JSONResponse:
    client_ip = request.client.host if request.client else "unknown"
    if not pin_rate_limiter.allow(f"del:{client_ip}"):
        raise HTTPException(status_code=429, detail="Too many PIN attempts. Please wait a minute.")

    raw_pin = x_visitor_pin if x_visitor_pin is not None else pin
    try:
        _, normalized_name = sanitize_display_name(name)
        resolved_pin, generated = normalize_or_generate_pin(raw_pin)
        if generated:
            raise SecurityValidationError("PIN is required.")
    except SecurityValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    pin_digest = hash_pin(resolved_pin, settings.visitor_token_pepper)
    stored_filename: Optional[str] = None

    async with _db_write_lock:
        with get_connection(settings.database_path) as conn:
            row = conn.execute(
                """
                SELECT p.id, p.stored_filename, v.normalized_name, v.pin_hash
                FROM photos p
                JOIN visitors v ON v.id = p.visitor_id
                WHERE p.id = ? AND p.is_deleted = 0
                """,
                (photo_id,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Photo not found.")
            if row["normalized_name"] != normalized_name or row["pin_hash"] != pin_digest:
                raise HTTPException(status_code=403, detail="Name and PIN do not match this photo's owner.")
            stored_filename = row["stored_filename"]
            conn.execute("UPDATE photos SET is_deleted = 1 WHERE id = ?", (photo_id,))

    if stored_filename:
        try:
            (settings.upload_dir / stored_filename).unlink(missing_ok=True)
        except OSError:
            pass

    await scheduler.remove_photo(photo_id)
    return JSONResponse({"status": "deleted", "photo_id": photo_id})


@app.get("/api/photos/{photo_id}")
async def serve_photo(photo_id: str) -> FileResponse:
    with get_connection(settings.database_path) as conn:
        row = conn.execute(
            "SELECT stored_filename, mime_type FROM photos WHERE id = ? AND is_deleted = 0",
            (photo_id,),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Photo not found.")

    file_path = (settings.upload_dir / row["stored_filename"]).resolve()
    upload_root = settings.upload_dir.resolve()
    if upload_root not in file_path.parents or not file_path.exists():
        raise HTTPException(status_code=404, detail="Photo file missing.")

    return FileResponse(
        path=file_path,
        media_type=row["mime_type"],
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "public, max-age=3600",
        },
    )
