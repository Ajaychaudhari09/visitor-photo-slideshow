/* Pure HTML/CSS/JS Visitor Upload Portal (IndexedDB + BroadcastChannel) */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const ACCEPT = ["image/jpeg", "image/png", "image/webp"];
  const MAX_PHOTOS = 10;
  const MAX_MB = 5;
  const ch = "BroadcastChannel" in window ? new BroadcastChannel("photo-wall") : null;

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

  let visitorId = localStorage.getItem("pw_visitor_id");
  let visitorName = localStorage.getItem("pw_visitor_name") || "";
  let ownPhotos = [];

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

  async function dbAll() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction("photos", "readonly").objectStore("photos").getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(item) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("photos", "readwrite");
      tx.objectStore("photos").put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbDelete(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("photos", "readwrite");
      tx.objectStore("photos").delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function showError(node, message) {
    node.textContent = message;
    node.hidden = !message;
  }

  function showCheckin(prefill) {
    el.upload.hidden = true;
    el.checkin.hidden = false;
    el.name.value = prefill || "";
    el.consent.checked = false;
    showError(el.checkinError, "");
    el.name.focus();
  }

  function updateCount() {
    const count = ownPhotos.length;
    el.countLabel.textContent = `${count} of ${MAX_PHOTOS} photos on the wall`;
    el.fileInput.disabled = count >= MAX_PHOTOS;
    el.removeAll.hidden = count === 0;
    showError(el.uploadError, count >= MAX_PHOTOS ? `You have reached the limit of ${MAX_PHOTOS} photos.` : "");
  }

  function renderOwnPhotos() {
    el.grid.replaceChildren();
    el.emptyOwn.hidden = ownPhotos.length > 0;
    for (const photo of ownPhotos) {
      const fig = document.createElement("figure");
      const img = document.createElement("img");
      img.src = photo.url;
      img.alt = "A photo you added";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small danger";
      btn.textContent = "Remove";
      btn.addEventListener("click", async () => {
        await dbDelete(photo.id);
        ownPhotos = ownPhotos.filter((p) => p.id !== photo.id);
        renderOwnPhotos();
        updateCount();
        if (ch) ch.postMessage({ type: "sync" });
      });
      fig.append(img, btn);
      el.grid.appendChild(fig);
    }
  }

  async function showUpload() {
    el.checkin.hidden = true;
    el.upload.hidden = false;
    el.greeting.textContent = `Hello, ${visitorName}`;
    const all = await dbAll();
    ownPhotos = all.filter((p) => p.visitor_id === visitorId);
    renderOwnPhotos();
    updateCount();
  }

  el.checkinForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = el.name.value.trim();
    if (!name || name.length > 40) return showError(el.checkinError, "Enter a name between 1 and 40 characters.");
    if (!el.consent.checked) return showError(el.checkinError, "Tick the box to agree before continuing.");
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem("pw_visitor_id", visitorId);
    }
    visitorName = name;
    localStorage.setItem("pw_visitor_name", visitorName);
    localStorage.setItem("pw_consented", "true");
    await showUpload();
    if (ch) ch.postMessage({ type: "returning", visitor_id: visitorId });
  });

  el.changeName.addEventListener("click", () => showCheckin(visitorName));

  function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });
  }

  el.fileInput.addEventListener("change", async () => {
    showError(el.uploadError, "");
    const files = Array.from(el.fileInput.files || []);
    for (const file of files) {
      const li = document.createElement("li");
      const n = document.createElement("span");
      n.className = "name";
      n.textContent = file.name;
      const s = document.createElement("span");
      li.append(n, s);
      el.statusList.appendChild(li);

      if (!ACCEPT.includes(file.type)) {
        li.className = "bad";
        s.textContent = "Not a JPG, PNG, or WEBP photo.";
        continue;
      }
      if (file.size > MAX_MB * 1024 * 1024) {
        li.className = "bad";
        s.textContent = `Larger than ${MAX_MB} MB.`;
        continue;
      }
      if (ownPhotos.length >= MAX_PHOTOS) {
        li.className = "bad";
        s.textContent = "Limit reached.";
        continue;
      }

      const dataUrl = await readAsDataUrl(file);
      const item = {
        id: crypto.randomUUID(),
        visitor_id: visitorId,
        visitor_name: visitorName,
        url: dataUrl,
        created_at: new Date().toISOString(),
      };
      await dbPut(item);
      ownPhotos.push(item);
      li.className = "ok";
      s.textContent = "On the wall.";
      renderOwnPhotos();
      updateCount();
      if (ch) ch.postMessage({ type: "new_photo", id: item.id });
    }
    el.fileInput.value = "";
  });

  el.removeAll.addEventListener("click", async () => {
    if (!window.confirm("Remove all of your photos from the wall?")) return;
    for (const p of ownPhotos) await dbDelete(p.id);
    ownPhotos = [];
    renderOwnPhotos();
    updateCount();
    if (ch) ch.postMessage({ type: "sync" });
  });

  (async () => {
    el.maxMb.textContent = MAX_MB;
    el.loading.hidden = true;
    if (visitorId && visitorName && localStorage.getItem("pw_consented") === "true") {
      await showUpload();
    } else {
      showCheckin(visitorName);
    }
  })();
})();
