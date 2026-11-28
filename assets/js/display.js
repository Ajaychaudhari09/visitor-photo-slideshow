(function () {
  "use strict";

  const POLL_MS = 3000;

  const $ = (id) => document.getElementById(id);
  const el = {
    slide: $("slide"),
    caption: $("caption"),
    empty: $("empty"),
    publicUrl: $("public-url"),
    progress: $("progress"),
    prevBtn: $("prev-btn"),
    pauseBtn: $("pause-btn"),
    nextBtn: $("next-btn"),
    zoomInBtn: $("zoom-in-btn"),
    zoomOutBtn: $("zoom-out-btn"),
    tv3dHost: $("tv3d-host"),
    mode3dBtn: $("mode3d-btn"),
    lightBtn: $("light-btn"),
  };

  let slideSeconds = 8;
  let publicUrlText = "";
  let known = new Map();        // photo id -> photo, from the latest poll
  let rotation = [];            // photo ids in normal cycling order (oldest first)
  let rotIndex = -1;
  let queue = [];               // photo ids that play next: new uploads, then returning visitors
  let visitorSeen = new Map();  // visitor id -> last activity timestamp we have seen
  let currentId = null;
  let timer = null;
  let started = false;
  let loadToken = 0;            // guards against a slow image overwriting a newer choice
  let paused = false;
  let zoomScale = 1;
  let tv3d = null;
  let use3d = false;

  if (el.tv3dHost && typeof window !== "undefined" && window.PhotoWall3D) {
    tv3d = window.PhotoWall3D.initDisplayTvScene(el.tv3dHost);
    if (tv3d) {
      use3d = true;
      el.tv3dHost.classList.remove("hidden");
      if (el.mode3dBtn) {
        el.mode3dBtn.textContent = "3D Room";
        el.mode3dBtn.classList.add("is-on");
      }
    }
  }

  function clearTimer() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function startProgress(seconds) {
    el.progress.classList.remove("run");
    el.progress.style.setProperty("--dur", `${seconds}s`);
    void el.progress.offsetWidth; // restart the CSS animation
    el.progress.classList.add("run");
  }

  function showEmpty() {
    currentId = null;
    clearTimer();
    el.slide.hidden = true;
    el.caption.textContent = "";
    el.progress.classList.remove("run");
    el.publicUrl.textContent = publicUrlText;
    el.empty.hidden = use3d;
    if (tv3d && use3d) tv3d.drawIdle(publicUrlText);
    timer = setTimeout(showNext, POLL_MS);
  }

  function render(photo) {
    clearTimer();
    currentId = photo.id;
    const token = ++loadToken;
    el.empty.hidden = true;
    el.slide.hidden = use3d;
    el.slide.classList.add("is-fading");

    const loader = new Image();
    loader.onload = () => {
      if (token !== loadToken) return;
      el.slide.src = photo.url;
      el.slide.alt = photo.visitor_name ? `Photo from ${photo.visitor_name}` : "Photo from the wall";
      el.slide.classList.remove("is-fading");
      el.caption.textContent = photo.visitor_name || "";
      if (tv3d) tv3d.drawSlide(loader, photo.visitor_name || "");
      startProgress(slideSeconds);
      if (!paused) {
        timer = setTimeout(showNext, slideSeconds * 1000);
      }
    };
    loader.onerror = () => {
      // A missing or broken file is skipped so the wall never stops.
      if (token !== loadToken) return;
      known.delete(photo.id);
      rotation = rotation.filter((id) => id !== photo.id);
      queue = queue.filter((id) => id !== photo.id);
      showNext();
    };
    loader.src = photo.url;
  }

  function showPrev() {
    if (!rotation.length) return;
    clearTimer();
    rotIndex = (rotIndex - 1 + rotation.length) % rotation.length;
    const photo = known.get(rotation[rotIndex]);
    if (photo) render(photo);
  }

  function togglePause() {
    paused = !paused;
    if (el.pauseBtn) el.pauseBtn.textContent = paused ? "Resume" : "Pause";
    if (paused) {
      clearTimer();
      el.progress.classList.remove("run");
    } else {
      startProgress(slideSeconds);
      timer = setTimeout(showNext, slideSeconds * 1000);
    }
  }

  function adjustZoom(delta) {
    if (tv3d && use3d) {
      tv3d.zoomBy(delta > 0 ? -5 : 5);
      return;
    }
    zoomScale = Math.max(0.85, Math.min(1.6, zoomScale + delta));
    if (el.slide && el.slide.style) {
      el.slide.style.transform = `scale(${zoomScale.toFixed(2)})`;
    }
  }

  if (el.mode3dBtn) {
    el.mode3dBtn.addEventListener("click", () => {
      if (!tv3d) return;
      use3d = !use3d;
      tv3d.setEnabled(use3d);
      if (el.tv3dHost) el.tv3dHost.classList.toggle("hidden", !use3d);
      el.mode3dBtn.textContent = use3d ? "3D Room" : "2D Frame";
      el.mode3dBtn.classList.toggle("is-on", use3d);
      if (el.slide) el.slide.hidden = use3d || !currentId;
      if (!currentId && el.empty) el.empty.hidden = use3d;
    });
  }

  if (el.lightBtn) {
    el.lightBtn.addEventListener("click", () => {
      if (!tv3d || !use3d) return;
      const day = tv3d.toggleLighting();
      el.lightBtn.textContent = day ? "Daylight" : "Evening";
      el.lightBtn.classList.toggle("is-on", day);
    });
  }

  if (typeof document !== "undefined" && document.querySelectorAll) {
    document.querySelectorAll(".cam-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (tv3d && use3d) {
          document.querySelectorAll(".cam-btn").forEach((b) => b.classList.remove("is-on"));
          btn.classList.add("is-on");
          tv3d.setCamera(btn.dataset.cam);
        }
      });
    });
    document.querySelectorAll(".rate-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!currentId) return;
        const stars = Number(btn.dataset.stars);
        try {
          const res = await fetch("api/rate.php", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ photo_id: currentId, stars }),
          });
          if (res.ok) {
            const data = await res.json();
            el.caption.textContent = `${el.caption.textContent.split(" · ★")[0]} · ★ ${data.avg_stars} (${data.rating_count})`;
          }
        } catch (_) {}
      });
    });
  }

  if (el.prevBtn) el.prevBtn.addEventListener("click", showPrev);
  if (el.pauseBtn) el.pauseBtn.addEventListener("click", togglePause);
  if (el.nextBtn) el.nextBtn.addEventListener("click", showNext);
  if (el.zoomInBtn) el.zoomInBtn.addEventListener("click", () => adjustZoom(0.15));
  if (el.zoomOutBtn) el.zoomOutBtn.addEventListener("click", () => adjustZoom(-0.15));

  document.addEventListener("keydown", (e) => {
    if (e.code === "Space") { e.preventDefault(); togglePause(); }
    else if (e.code === "ArrowRight") showNext();
    else if (e.code === "ArrowLeft") showPrev();
    else if (e.key === "+" || e.key === "=") adjustZoom(0.15);
    else if (e.key === "-") adjustZoom(-0.15);
  });

  // Picks the next slide: queued items first, then the normal rotation.
  function showNext() {
    clearTimer();
    let photo = null;
    while (queue.length && !photo) {
      const id = queue.shift();
      if (known.has(id) && id !== currentId) {
        photo = known.get(id);
        // Keep the rotation in step, so the photo is not replayed right after it.
        rotIndex = rotation.indexOf(id);
      }
    }
    if (!photo) {
      if (!rotation.length) return showEmpty();
      rotIndex = (rotIndex + 1) % rotation.length;
      photo = known.get(rotation[rotIndex]);
      if (!photo) return showNext();
    }
    render(photo);
  }

  function applyServerList(data) {
    slideSeconds = data.slide_seconds || slideSeconds;
    publicUrlText = data.public_url || publicUrlText;

    const previouslyKnown = known;
    const newIds = [];
    const returningVisitors = new Set();

    for (const photo of data.photos) {
      const lastSeen = visitorSeen.get(photo.visitor_id);
      if (started && !previouslyKnown.has(photo.id)) newIds.push(photo.id);
      if (started && lastSeen !== undefined && lastSeen !== photo.visitor_active_at) {
        // This visitor checked in or uploaded again, so their photos come forward.
        returningVisitors.add(photo.visitor_id);
      }
      visitorSeen.set(photo.visitor_id, photo.visitor_active_at);
    }

    known = new Map(data.photos.map((p) => [p.id, p]));
    rotation = data.photos.map((p) => p.id);
    queue = queue.filter((id) => known.has(id));

    if (started) {
      const returningIds = data.photos
        .filter((p) => returningVisitors.has(p.visitor_id) && !newIds.includes(p.id))
        .map((p) => p.id);
      const forward = [...newIds, ...returningIds].filter((id) => id !== currentId && !queue.includes(id));
      if (forward.length) {
        queue = forward.concat(queue);
        showNext(); // new uploads play now rather than after the current slide ends
        return;
      }
    }

    started = true;
    if (!currentId || !known.has(currentId)) showNext();
  }

  async function poll() {
    try {
      const res = await fetch("api/slideshow.php", { cache: "no-store" });
      if (res.ok) applyServerList(await res.json());
    } catch (_) {
      // Keep showing what is on screen. The next poll tries again.
    } finally {
      setTimeout(poll, POLL_MS);
    }
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "f" || event.key === "F") {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    }
  });

  poll();
})();
