(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const ACCEPT = ["image/jpeg", "image/png", "image/webp"];
  const PARALLEL_UPLOADS = 3;

  const el = {
    loading: $("loading"),
    checkin: $("checkin-section"),
    checkinForm: $("checkin-form"),
    name: $("name"),
    consent: $("consent"),
    checkinError: $("checkin-error"),
    checkinSubmit: $("checkin-submit"),
    upload: $("upload-section"),
    greeting: $("upload-title"),
    countLabel: $("count-label"),
    changeName: $("change-name"),
    fileInput: $("file-input"),
    uploadError: $("upload-error"),
    statusList: $("status-list"),
    grid: $("photo-grid"),
    emptyOwn: $("empty-own"),
    removeAll: $("remove-all"),
    maxMb: $("max-mb"),
  };

  const state = { visitor: null, photos: [], limits: { max_photos: 10, max_mb: 5 } };

  function showError(node, message) {
    node.textContent = message;
    node.hidden = !message;
  }

  function showCheckin(prefillName) {
    el.upload.hidden = true;
    el.checkin.hidden = false;
    el.name.value = prefillName || "";
    el.consent.checked = false; // consent is asked again on every check-in
    showError(el.checkinError, "");
    el.name.focus();
  }

  function showUpload() {
    el.checkin.hidden = true;
    el.upload.hidden = false;
    el.greeting.textContent = `Hello, ${state.visitor.name}`;
    renderOwnPhotos();
    updateCount();
  }

  function updateCount() {
    const count = state.photos.length;
    const max = state.limits.max_photos;
    el.countLabel.textContent = `${count} of ${max} photos on the wall`;
    const full = count >= max;
    el.fileInput.disabled = full;
    el.removeAll.hidden = count === 0;
    showError(el.uploadError, full ? `You have reached the limit of ${max} photos. Remove one to add another.` : "");
  }

  function renderOwnPhotos() {
    el.grid.replaceChildren();
    el.emptyOwn.hidden = state.photos.length > 0;
    for (const photo of state.photos) {
      el.grid.appendChild(buildThumb(photo));
    }
  }

  function buildThumb(photo) {
    const figure = document.createElement("figure");
    const img = document.createElement("img");
    img.src = photo.url;
    img.alt = "A photo you added";
    img.loading = "lazy";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn small danger";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => removeOne(photo.id));
    figure.append(img, remove);
    return figure;
  }

  async function loadMe() {
    const res = await fetch("api/me.php", { cache: "no-store" });
    const data = await res.json();
    state.limits = data.limits || state.limits;
    el.maxMb.textContent = state.limits.max_mb;
    el.loading.hidden = true;
    if (data.visitor) {
      state.visitor = data.visitor;
      state.photos = data.photos;
      showUpload();
    } else {
      showCheckin("");
    }
  }

  el.checkinForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = el.name.value.trim();
    if (!name) return showError(el.checkinError, "Enter your name to continue.");
    if (!el.consent.checked) return showError(el.checkinError, "Tick the box to agree before continuing.");

    el.checkinSubmit.disabled = true;
    showError(el.checkinError, "");
    try {
      const res = await fetch("api/checkin.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, consent: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not check in. Try again.");
      state.visitor = data.visitor;
      state.photos = data.photos;
      state.limits = data.limits || state.limits;
      showUpload();
    } catch (err) {
      showError(el.checkinError, err.message);
    } finally {
      el.checkinSubmit.disabled = false;
    }
  });

  el.changeName.addEventListener("click", () => showCheckin(state.visitor && state.visitor.name));

  function rejectReason(file) {
    if (!ACCEPT.includes(file.type)) return "Not a JPG, PNG, or WEBP photo.";
    if (file.size > state.limits.max_mb * 1024 * 1024) return `Larger than ${state.limits.max_mb} MB.`;
    return null;
  }

  function addStatusRow(file) {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = file.name;
    const status = document.createElement("span");
    status.textContent = "Waiting";
    const meter = document.createElement("div");
    meter.className = "meter";
    const bar = document.createElement("span");
    meter.appendChild(bar);
    li.append(name, status, meter);
    el.statusList.appendChild(li);
    return { li, status, bar, meter };
  }

  function setRow(row, state_, text, percent) {
    row.li.classList.toggle("ok", state_ === "ok");
    row.li.classList.toggle("bad", state_ === "bad");
    row.status.textContent = text;
    row.meter.hidden = state_ !== "busy";
    if (percent !== undefined) row.bar.style.width = `${percent}%`;
  }

  function sendPhoto(file, row) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "api/photos.php");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setRow(row, "busy", `Uploading ${Math.round((e.loaded / e.total) * 100)}%`, (e.loaded / e.total) * 100);
      };
      xhr.onload = () => {
        let body = {};
        try { body = JSON.parse(xhr.responseText); } catch (_) { /* non-JSON error page */ }
        if (xhr.status === 201) resolve(body.photo);
        else reject(new Error(body.error || "Upload failed. Try again."));
      };
      xhr.onerror = () => reject(new Error("Network problem. Check the connection and try again."));
      const form = new FormData();
      form.append("photo", file);
      setRow(row, "busy", "Uploading 0%", 0);
      xhr.send(form);
    });
  }

  async function uploadFiles(files) {
    const queue = Array.from(files);
    const rows = queue.map(addStatusRow);
    const remaining = state.limits.max_photos - state.photos.length;
    let index = 0;

    async function worker() {
      while (index < queue.length) {
        const i = index++;
        const file = queue[i];
        const row = rows[i];
        const reason = rejectReason(file);
        if (reason) { setRow(row, "bad", reason); row.meter.hidden = true; continue; }
        if (state.photos.length >= state.limits.max_photos) {
          setRow(row, "bad", "Limit reached. Remove a photo to add more.");
          row.meter.hidden = true;
          continue;
        }
        try {
          const photo = await sendPhoto(file, row);
          state.photos.push(photo);
          setRow(row, "ok", "On the wall. It will show on the display soon.");
          row.meter.hidden = true;
          renderOwnPhotos();
          updateCount();
        } catch (err) {
          setRow(row, "bad", err.message);
          row.meter.hidden = true;
        }
      }
    }

    if (remaining <= 0 && queue.length) showError(el.uploadError, "You have reached the photo limit.");
    await Promise.all(Array.from({ length: Math.min(PARALLEL_UPLOADS, queue.length) }, worker));
    el.fileInput.value = "";
  }

  el.fileInput.addEventListener("change", () => {
    if (el.fileInput.files.length) {
      showError(el.uploadError, "");
      uploadFiles(el.fileInput.files);
    }
  });

  async function removeOne(photoId) {
    const res = await fetch(`api/photos.php?id=${encodeURIComponent(photoId)}`, { method: "DELETE" });
    if (!res.ok) return showError(el.uploadError, "Could not remove that photo. Refresh and try again.");
    state.photos = state.photos.filter((p) => p.id !== photoId);
    renderOwnPhotos();
    updateCount();
  }

  el.removeAll.addEventListener("click", async () => {
    if (!window.confirm("Remove all of your photos from the wall? This cannot be undone.")) return;
    const res = await fetch("api/photos.php?all=1", { method: "DELETE" });
    if (!res.ok) return showError(el.uploadError, "Could not remove your photos. Try again.");
    state.photos = [];
    renderOwnPhotos();
    updateCount();
  });

  loadMe().catch(() => {
    el.loading.textContent = "Could not load the page. Refresh to try again.";
  });
})();
