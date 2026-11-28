import asyncio
import json
from collections import deque
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set


@dataclass(frozen=True)
class SlideItem:
    photo_id: str
    visitor_id: str
    visitor_name: str
    mime_type: str
    width: int
    height: int
    uploaded_at: str
    is_returning_history: bool = False

    def to_payload(self) -> Dict[str, Any]:
        data = asdict(self)
        data["image_url"] = f"/api/photos/{self.photo_id}"
        return data


class SlideshowScheduler:
    """
    Concurrency-safe, fair slideshow scheduler:
    - Newly completed uploads enter `priority_queue` and play immediately.
    - Returning-visitor history & ongoing rotation use round-robin interleaving
      across visitors so no single person monopolizes the Smart TV.
    - All state mutations are guarded by `asyncio.Lock`.
    """

    def __init__(self, slide_duration_seconds: int = 8) -> None:
        self.slide_duration_seconds = slide_duration_seconds
        self._lock = asyncio.Lock()
        self._priority_queue: deque[SlideItem] = deque()
        self._visitor_queues: Dict[str, deque[SlideItem]] = {}
        self._visitor_order: deque[str] = deque()
        self._known_photo_ids: Set[str] = set()
        self._current_slide: Optional[SlideItem] = None
        self._slide_started_at: Optional[str] = None
        self._subscribers: Set[asyncio.Queue[str]] = set()
        self._total_uploads: int = 0

    async def bootstrap_from_db(self, items: List[SlideItem]) -> None:
        async with self._lock:
            self._priority_queue.clear()
            self._visitor_queues.clear()
            self._visitor_order.clear()
            self._known_photo_ids.clear()
            for item in items:
                self._enqueue_rotation_unlocked(item)
            if self._current_slide is None and (self._priority_queue or self._visitor_order):
                self._advance_unlocked()

    def _enqueue_rotation_unlocked(self, item: SlideItem) -> None:
        if item.photo_id in self._known_photo_ids:
            return
        self._known_photo_ids.add(item.photo_id)
        if item.visitor_id not in self._visitor_queues:
            self._visitor_queues[item.visitor_id] = deque()
            self._visitor_order.append(item.visitor_id)
        self._visitor_queues[item.visitor_id].append(item)

    def _advance_unlocked(self) -> Optional[SlideItem]:
        if self._priority_queue:
            nxt = self._priority_queue.popleft()
            self._enqueue_rotation_unlocked(nxt)
            self._current_slide = nxt
            self._slide_started_at = datetime.now(timezone.utc).isoformat()
            return nxt

        attempts = len(self._visitor_order)
        while attempts > 0 and self._visitor_order:
            attempts -= 1
            vid = self._visitor_order.popleft()
            vq = self._visitor_queues.get(vid)
            if not vq:
                self._visitor_queues.pop(vid, None)
                continue
            nxt = vq.popleft()
            vq.append(nxt)
            self._visitor_order.append(vid)
            self._current_slide = nxt
            self._slide_started_at = datetime.now(timezone.utc).isoformat()
            return nxt

        self._current_slide = None
        self._slide_started_at = None
        return None

    async def enqueue_upload(
        self,
        new_items: List[SlideItem],
        returning_items: List[SlideItem],
    ) -> Optional[SlideItem]:
        """
        Queue newly uploaded photos for immediate playback and interleave
        up to N returning-visitor historical photos into the fair rotation.
        """
        async with self._lock:
            for item in new_items:
                self._total_uploads += 1
                if item.photo_id not in self._known_photo_ids:
                    self._priority_queue.append(item)
            for hist in returning_items:
                self._enqueue_rotation_unlocked(hist)

            immediate = self._advance_unlocked()
            state = self._snapshot_unlocked()

        await self._broadcast("slide_change", state)
        return immediate

    async def advance_tick(self) -> Optional[SlideItem]:
        async with self._lock:
            previous_id = self._current_slide.photo_id if self._current_slide else None
            nxt = self._advance_unlocked()
            if nxt is None:
                return None
            # Only broadcast if slide actually changed or multiple slides exist
            if nxt.photo_id != previous_id or self._total_active_unlocked() > 1:
                state = self._snapshot_unlocked()
            else:
                return nxt
        await self._broadcast("slide_change", state)
        return nxt

    async def remove_photo(self, photo_id: str) -> None:
        async with self._lock:
            self._known_photo_ids.discard(photo_id)
            self._priority_queue = deque(
                item for item in self._priority_queue if item.photo_id != photo_id
            )
            empty_visitors = []
            for vid, vq in self._visitor_queues.items():
                filtered = deque(item for item in vq if item.photo_id != photo_id)
                self._visitor_queues[vid] = filtered
                if not filtered:
                    empty_visitors.append(vid)
            for vid in empty_visitors:
                self._visitor_queues.pop(vid, None)
                self._visitor_order = deque(v for v in self._visitor_order if v != vid)

            if self._current_slide and self._current_slide.photo_id == photo_id:
                self._current_slide = None
                self._advance_unlocked()

            state = self._snapshot_unlocked()

        await self._broadcast("photo_removed", {"removed_photo_id": photo_id, **state})

    def _total_active_unlocked(self) -> int:
        return len(self._known_photo_ids) + len(self._priority_queue)

    def _snapshot_unlocked(self) -> Dict[str, Any]:
        return {
            "current_slide": self._current_slide.to_payload() if self._current_slide else None,
            "slide_duration_seconds": self.slide_duration_seconds,
            "slide_started_at": self._slide_started_at,
            "active_photo_count": len(self._known_photo_ids),
            "active_visitor_count": len(self._visitor_queues),
            "priority_pending": len(self._priority_queue),
        }

    async def get_state(self) -> Dict[str, Any]:
        async with self._lock:
            return self._snapshot_unlocked()

    async def subscribe(self) -> asyncio.Queue[str]:
        q: asyncio.Queue[str] = asyncio.Queue(maxsize=50)
        async with self._lock:
            self._subscribers.add(q)
            snapshot = self._snapshot_unlocked()
        await q.put(self._format_sse("state", snapshot))
        return q

    async def unsubscribe(self, q: asyncio.Queue[str]) -> None:
        async with self._lock:
            self._subscribers.discard(q)

    @staticmethod
    def _format_sse(event: str, payload: Dict[str, Any]) -> str:
        return f"event: {event}\ndata: {json.dumps(payload)}\n\n"

    async def _broadcast(self, event: str, payload: Dict[str, Any]) -> None:
        msg = self._format_sse(event, payload)
        async with self._lock:
            subscribers = list(self._subscribers)
        for q in subscribers:
            if q.full():
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                q.put_nowait(msg)
            except asyncio.QueueFull:
                pass
