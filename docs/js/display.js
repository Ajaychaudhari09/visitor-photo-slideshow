/* Pure HTML/CSS/JS Slideshow Player (IndexedDB + BroadcastChannel) */
(function () {
  "use strict";

  const SLIDE_SECONDS = 8;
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
  };

  let photos = [];
  let idx = 0;
  let timer = null;
  let paused = false;
  let zoomScale = 1;

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("PhotoWallStaticDB", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("photos")) {
          req.result.createObjectStore("photos", { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function loadPhotos() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction("photos", "readonly").objectStore("photos").getAll();
      req.onsuccess = () => resolve((req.result || []).sort((a, b) => a.created_at.localeCompare(b.created_at)));
      req.onerror = () => reject(req.error);
    });
  }

  function startProgress() {
    el.progress.classList.remove("run");
    el.progress.style.setProperty("--dur", `${SLIDE_SECONDS}s`);
    void el.progress.offsetWidth;
    el.progress.classList.add("run");
  }

  function renderCurrent() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!photos.length) {
      el.slide.hidden = true;
      el.caption.textContent = "";
      el.progress.classList.remove("run");
      el.publicUrl.textContent = new URL("index.html", window.location.href).href;
      el.empty.hidden = false;
      return;
    }
    el.empty.hidden = true;
    el.slide.hidden = false;
    const p = photos[idx % photos.length];
    el.slide.src = p.url;
    el.slide.alt = p.visitor_name ? `Photo from ${p.visitor_name}` : "Photo from the wall";
    el.caption.textContent = p.visitor_name || "";
    startProgress();
    if (!paused) timer = setTimeout(showNext, SLIDE_SECONDS * 1000);
  }

  function showNext() {
    if (!photos.length) return renderCurrent();
    idx = (idx + 1) % photos.length;
    renderCurrent();
  }

  function showPrev() {
    if (!photos.length) return renderCurrent();
    idx = (idx - 1 + photos.length) % photos.length;
    renderCurrent();
  }

  function togglePause() {
    paused = !paused;
    if (el.pauseBtn) el.pauseBtn.textContent = paused ? "Resume" : "Pause";
    if (paused) {
      if (timer) { clearTimeout(timer); timer = null; }
      el.progress.classList.remove("run");
    } else {
      renderCurrent();
    }
  }

  function adjustZoom(delta) {
    zoomScale = Math.max(0.85, Math.min(1.6, zoomScale + delta));
    el.slide.style.transform = `scale(${zoomScale.toFixed(2)})`;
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

  async function refresh(jumpLatest = false) {
    photos = await loadPhotos();
    if (jumpLatest && photos.length) idx = photos.length - 1;
    renderCurrent();
  }

  if ("BroadcastChannel" in window) {
    const ch = new BroadcastChannel("photo-wall");
    ch.onmessage = (e) => refresh(e.data && e.data.type === "new_photo");
  }

  refresh(false);
})();
