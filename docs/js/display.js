const idleCard = document.getElementById("idleCard");
const slideFrame = document.getElementById("slideFrame");
const slideImg = document.getElementById("slideImg");
const attribution = document.getElementById("attribution");
const avatar = document.getElementById("avatar");
const visitorNameEl = document.getElementById("visitorName");
const slideBadge = document.getElementById("slideBadge");
const uploadTimeEl = document.getElementById("uploadTime");
const counterText = document.getElementById("counterText");
const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const progressFill = document.getElementById("progressFill");
const uploadUrlHint = document.getElementById("uploadUrlHint");
const uploadLinks = document.querySelectorAll("[data-upload-link]");
const qrBox = document.getElementById("qrBox");

function updateQrCode(url) {
  if (!qrBox || typeof window.renderQRSvg !== "function") return;
  qrBox.textContent = "";
  qrBox.appendChild(window.renderQRSvg(url));
}

let activeSlideId = null;
let progressTimer = null;
let isPaused = false;
let liveMode = false;

function handleDisplayKeydown(e) {
  if (e.code === "Space") {
    e.preventDefault();
    isPaused = !isPaused;
    statusText.textContent = isPaused ? "PAUSED" : (liveMode ? "LIVE" : "BROWSER DEMO");
  } else if (e.code === "ArrowRight" && liveMode) {
    fetch("/api/slideshow/next", { method: "POST" }).catch(() => {});
  } else if (e.key === "i" || e.key === "I") {
    const hud = document.querySelector(".hud-bottom");
    if (hud) hud.classList.toggle("hidden");
  }
}

document.addEventListener("keydown", handleDisplayKeydown);

function formatRelativeTime(isoString) {
  if (!isoString) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(isoString).toLocaleDateString();
}

function startProgressBar(durationSeconds) {
  if (progressTimer) cancelAnimationFrame(progressTimer);
  const start = performance.now();
  const totalMs = Math.max(1000, durationSeconds * 1000);
  function tick(now) {
    const pct = Math.min(100, ((now - start) / totalMs) * 100);
    progressFill.style.width = `${pct}%`;
    if (pct < 100) {
      progressTimer = requestAnimationFrame(tick);
    }
  }
  progressFill.style.width = "0%";
  progressTimer = requestAnimationFrame(tick);
}

function renderState(state) {
  const count = state.active_photo_count || 0;
  const visitors = state.active_visitor_count || 0;
  counterText.textContent = `${count} photo${count === 1 ? "" : "s"} • ${visitors} guest${visitors === 1 ? "" : "s"}`;

  const slide = state.current_slide;
  if (!slide) {
    activeSlideId = null;
    idleCard.classList.remove("hidden");
    slideFrame.classList.add("hidden");
    attribution.classList.add("hidden");
    progressFill.style.width = "0%";
    return;
  }

  idleCard.classList.add("hidden");
  slideFrame.classList.remove("hidden");
  attribution.classList.remove("hidden");

  // Strict textContent assignment prevents DOM XSS
  const safeName = slide.visitor_name || "Visitor";
  visitorNameEl.textContent = safeName;
  avatar.textContent = safeName.trim().charAt(0).toUpperCase() || "V";
  slideBadge.textContent = slide.is_returning_history ? "Returning Archive" : "Live Upload";
  uploadTimeEl.textContent = formatRelativeTime(slide.uploaded_at);

  if (activeSlideId !== slide.photo_id) {
    activeSlideId = slide.photo_id;
    slideImg.classList.remove("visible");
    const preloader = new Image();
    preloader.onload = () => {
      slideImg.src = slide.image_url;
      slideImg.alt = `Photo shared by ${safeName}`;
      requestAnimationFrame(() => slideImg.classList.add("visible"));
    };
    preloader.src = slide.image_url;
    startProgressBar(state.slide_duration_seconds || 8);
  }
}

function connectSseStream() {
  const es = new EventSource("/api/stream");
  es.onopen = () => {
    statusDot.classList.remove("offline");
    statusText.textContent = "LIVE";
  };
  es.addEventListener("state", (e) => renderState(JSON.parse(e.data)));
  es.addEventListener("slide_change", (e) => renderState(JSON.parse(e.data)));
  es.addEventListener("photo_removed", (e) => renderState(JSON.parse(e.data)));
  es.onerror = () => {
    statusDot.classList.add("offline");
    statusText.textContent = "RECONNECTING";
  };
}

// Browser-only IndexedDB + BroadcastChannel fallback when hosted on static GitHub Pages
function openDemoDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("VisitorPhotoSlideshowDB", 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("photos")) {
        db.createObjectStore("photos", { keyPath: "photo_id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll() {
  const db = await openDemoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("photos", "readonly");
    const req = tx.objectStore("photos").getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function startStaticDemoDisplay() {
  const demoUrl = new URL("upload.html", window.location.href).href;
  uploadUrlHint.textContent = "Open upload.html in a tab";
  uploadLinks.forEach((a) => a.setAttribute("href", "upload.html"));
  updateQrCode(demoUrl);
  statusText.textContent = "BROWSER DEMO";

  let items = [];
  let idx = 0;

  async function reloadQueue(jumpLatest = false) {
    items = (await idbGetAll()).sort((a, b) => new Date(b.uploaded_at) - new Date(a.uploaded_at));
    if (jumpLatest) idx = 0;
    const visitors = new Set(items.map((i) => i.visitor_key)).size;
    renderState({
      current_slide: items[idx] || null,
      slide_duration_seconds: 8,
      active_photo_count: items.length,
      active_visitor_count: visitors,
    });
  }

  await reloadQueue(true);
  setInterval(async () => {
    if (!items.length) return;
    idx = (idx + 1) % items.length;
    const visitors = new Set(items.map((i) => i.visitor_key)).size;
    renderState({
      current_slide: items[idx],
      slide_duration_seconds: 8,
      active_photo_count: items.length,
      active_visitor_count: visitors,
    });
  }, 8000);

  if ("BroadcastChannel" in window) {
    const ch = new BroadcastChannel("visitor-photo-slideshow");
    ch.onmessage = () => reloadQueue(true);
  }
}

async function init() {
  try {
    const res = await fetch("/api/slideshow/state", { cache: "no-store" });
    if (res.ok) {
      liveMode = true;
      const liveUrl = `${window.location.origin}/upload`;
      uploadUrlHint.textContent = liveUrl;
      updateQrCode(liveUrl);
      renderState(await res.json());
      connectSseStream();
      return;
    }
  } catch {
    // Fall back to static browser demo mode on GitHub Pages
  }
  await startStaticDemoDisplay();
}

init();
