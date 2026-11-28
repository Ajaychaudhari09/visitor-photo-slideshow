const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per file
const MAX_FILES_PER_BATCH = 5;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const nameInput = document.getElementById("visitorName");
const pinInput = document.getElementById("visitorPin");
const fileInput = document.getElementById("fileInput");
const dropzone = document.getElementById("dropzone");
const previews = document.getElementById("previews");
const consentCheck = document.getElementById("consentCheck");
const uploadForm = document.getElementById("uploadForm");
const submitBtn = document.getElementById("submitBtn");
const feedback = document.getElementById("feedback");
const loadMineBtn = document.getElementById("loadMineBtn");
const replayMineBtn = document.getElementById("replayMineBtn");
const manageGrid = document.getElementById("manageGrid");
const manageFeedback = document.getElementById("manageFeedback");
const tvLink = document.getElementById("tvLink");

let selectedFiles = [];
let backendAvailable = null;
const channel = "BroadcastChannel" in window ? new BroadcastChannel("visitor-photo-slideshow") : null;

// Restore returning visitor identity from localStorage
const savedName = localStorage.getItem("vps_name");
const savedPin = localStorage.getItem("vps_pin");
if (savedName) nameInput.value = savedName;
if (savedPin) pinInput.value = savedPin;

async function detectBackend() {
  if (backendAvailable !== null) return backendAvailable;
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    backendAvailable = res.ok;
  } catch {
    backendAvailable = false;
  }
  return backendAvailable;
}

// Lightweight IndexedDB fallback for static GitHub Pages mode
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

async function idbPut(item) {
  const db = await openDemoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("photos", "readwrite");
    tx.objectStore("photos").put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(photoId) {
  const db = await openDemoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("photos", "readwrite");
    tx.objectStore("photos").delete(photoId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function showFeedback(el, message, isError) {
  el.textContent = "";
  el.className = `alert ${isError ? "alert-error" : "alert-success"}`;
  el.textContent = message;
  el.classList.remove("hidden");
}

function renderPreviews(files) {
  previews.textContent = "";
  files.forEach((file) => {
    const box = document.createElement("div");
    box.className = "preview-item";
    const img = document.createElement("img");
    img.alt = file.name;
    img.src = URL.createObjectURL(file);
    box.appendChild(img);
    previews.appendChild(box);
  });
}

function validateSelectedFiles(fileList) {
  const arr = Array.from(fileList);
  if (arr.length > MAX_FILES_PER_BATCH) {
    showFeedback(feedback, `Please select at most ${MAX_FILES_PER_BATCH} photos per upload.`, true);
    return arr.slice(0, MAX_FILES_PER_BATCH);
  }
  for (const f of arr) {
    if (!ALLOWED_TYPES.has(f.type)) {
      showFeedback(feedback, `"${f.name}" is not a supported JPEG, PNG, or WebP image.`, true);
      return [];
    }
    if (f.size > MAX_FILE_SIZE_BYTES) {
      showFeedback(feedback, `"${f.name}" exceeds the 10 MB upload limit.`, true);
      return [];
    }
  }
  feedback.classList.add("hidden");
  return arr;
}

function setFiles(fileList) {
  selectedFiles = validateSelectedFiles(fileList);
  renderPreviews(selectedFiles);
}

dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});
fileInput.addEventListener("change", (e) => setFiles(e.target.files));

dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  if (e.dataTransfer.files.length) setFiles(e.dataTransfer.files);
});

async function handleBackendUpload(name, pin) {
  const formData = new FormData();
  formData.append("name", name);
  if (pin) formData.append("pin", pin);
  formData.append("consent", "true");
  selectedFiles.forEach((f) => formData.append("files", f));

  const res = await fetch("/api/upload", { method: "POST", body: formData });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Upload failed.");
  return data;
}

async function handleStaticDemoUpload(name, pin) {
  const resolvedPin = pin || String(Math.floor(1000 + Math.random() * 9000));
  const key = `${name.trim().toLowerCase()}::${resolvedPin}`;
  const existing = await idbGetAll();
  const prior = existing.filter((p) => p.visitor_key === key);
  const now = new Date().toISOString();

  for (const file of selectedFiles) {
    const dataUrl = await readFileAsDataUrl(file);
    await idbPut({
      photo_id: crypto.randomUUID(),
      visitor_key: key,
      visitor_name: name,
      pin: resolvedPin,
      image_url: dataUrl,
      uploaded_at: now,
      is_returning_history: false,
    });
  }

  if (channel) {
    channel.postMessage({ type: "refresh", latest_visitor_key: key });
  }

  return {
    visitor_name: name,
    pin: resolvedPin,
    is_returning_visitor: prior.length > 0,
    uploaded_count: selectedFiles.length,
    returning_history_queued: Math.min(prior.length, 10),
  };
}

uploadForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  feedback.classList.add("hidden");

  const name = nameInput.value.trim();
  const pin = pinInput.value.trim();
  if (!name) return showFeedback(feedback, "Please enter your name.", true);
  if (pin && !/^\d{4}$/.test(pin)) return showFeedback(feedback, "PIN must be 4 digits or left blank.", true);
  if (!selectedFiles.length) return showFeedback(feedback, "Please choose at least one photo (max 10 MB each).", true);
  if (!consentCheck.checked) return showFeedback(feedback, "Please confirm public display consent first.", true);

  submitBtn.disabled = true;
  submitBtn.textContent = "Uploading...";

  try {
    const hasApi = await detectBackend();
    const data = hasApi ? await handleBackendUpload(name, pin) : await handleStaticDemoUpload(name, pin);

    localStorage.setItem("vps_name", data.visitor_name);
    localStorage.setItem("vps_pin", data.pin);
    pinInput.value = data.pin;

    feedback.textContent = "";
    feedback.className = "alert alert-success";
    const msg = document.createElement("div");
    msg.textContent = data.is_returning_visitor
      ? `Welcome back, ${data.visitor_name}. Uploaded ${data.uploaded_count} photo(s) and queued ${data.returning_history_queued} previous photo(s).`
      : `Uploaded ${data.uploaded_count} photo(s) for ${data.visitor_name}. Playing on the TV display now.`;
    feedback.appendChild(msg);

    const pinInfo = document.createElement("div");
    pinInfo.className = "pin-banner";
    pinInfo.textContent = `Your Visitor PIN: ${data.pin} (save this to replay or remove your photos later)`;
    feedback.appendChild(pinInfo);
    feedback.classList.remove("hidden");

    selectedFiles = [];
    fileInput.value = "";
    previews.textContent = "";
  } catch (err) {
    showFeedback(feedback, err.message, true);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Upload & Play Now";
  }
});

async function loadMyPhotos() {
  manageFeedback.classList.add("hidden");
  manageGrid.textContent = "";
  const name = nameInput.value.trim();
  const pin = pinInput.value.trim();
  if (!name || !/^\d{4}$/.test(pin)) {
    return showFeedback(manageFeedback, "Enter your Name and 4-digit PIN above to load your photos.", true);
  }

  try {
    const hasApi = await detectBackend();
    let photos = [];
    if (hasApi) {
      const res = await fetch(`/api/visitor/photos?name=${encodeURIComponent(name)}`, {
        headers: { "X-Visitor-Pin": pin },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not load photos.");
      photos = data.photos;
    } else {
      const key = `${name.toLowerCase()}::${pin}`;
      const all = await idbGetAll();
      photos = all.filter((p) => p.visitor_key === key);
    }

    if (!photos.length) {
      return showFeedback(manageFeedback, "No active photos found for this visitor.", false);
    }

    photos.forEach((p) => {
      const card = document.createElement("div");
      card.className = "manage-item";
      const img = document.createElement("img");
      img.src = p.image_url;
      img.alt = "Uploaded visitor photo";
      const btn = document.createElement("button");
      btn.className = "btn-delete";
      btn.type = "button";
      btn.textContent = "Remove";
      btn.addEventListener("click", async () => {
        if (hasApi) {
          const delRes = await fetch(
            `/api/photos/${encodeURIComponent(p.photo_id)}?name=${encodeURIComponent(name)}`,
            { method: "DELETE", headers: { "X-Visitor-Pin": pin } }
          );
          if (!delRes.ok) return;
        } else {
          await idbDelete(p.photo_id);
          if (channel) channel.postMessage({ type: "refresh" });
        }
        card.remove();
        showFeedback(manageFeedback, "Photo removed from the live slideshow.", false);
      });
      card.appendChild(img);
      card.appendChild(btn);
      manageGrid.appendChild(card);
    });
  } catch (err) {
    showFeedback(manageFeedback, err.message, true);
  }
}

loadMineBtn.addEventListener("click", loadMyPhotos);

if (replayMineBtn) {
  replayMineBtn.addEventListener("click", async () => {
    manageFeedback.classList.add("hidden");
    const name = nameInput.value.trim();
    const pin = pinInput.value.trim();
    if (!name || !/^\d{4}$/.test(pin)) {
      return showFeedback(manageFeedback, "Enter your Name and 4-digit PIN above to replay your photos on TV.", true);
    }
    try {
      const hasApi = await detectBackend();
      if (hasApi) {
        const res = await fetch(`/api/visitor/replay?name=${encodeURIComponent(name)}`, {
          method: "POST",
          headers: { "X-Visitor-Pin": pin },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Could not replay photos.");
        showFeedback(manageFeedback, `Queued ${data.queued_count} of your photo(s) to play on the Smart TV now.`, false);
      } else if (channel) {
        channel.postMessage({ type: "refresh" });
        showFeedback(manageFeedback, "Refreshed the browser demo display.", false);
      }
    } catch (err) {
      showFeedback(manageFeedback, err.message, true);
    }
  });
}

// Ensure TV link works cleanly both on FastAPI (/display) and GitHub Pages (display.html)
detectBackend().then((hasApi) => {
  if (!hasApi && tvLink) {
    tvLink.setAttribute("href", "display.html");
  }
});
