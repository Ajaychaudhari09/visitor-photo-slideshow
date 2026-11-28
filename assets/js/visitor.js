(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const ACCEPT = ["image/jpeg", "image/png", "image/webp"];
  const PARALLEL_UPLOADS = 3;

  const el = {
    loading: $("loading"),
    authGate: $("auth-gate-section"),
    tabLogin: $("tab-login"),
    tabSignup: $("tab-signup"),
    loginForm: $("gate-login-form"),
    loginIdentifier: $("gate-login-identifier"),
    loginPass: $("gate-login-pass"),
    loginError: $("gate-login-error"),
    loginSubmit: $("gate-login-submit"),
    signupForm: $("gate-signup-form"),
    signupName: $("gate-signup-name"),
    signupEmail: $("gate-signup-email"),
    signupPass: $("gate-signup-pass"),
    signupConsent: $("gate-signup-consent"),
    signupError: $("gate-signup-error"),
    signupSubmit: $("gate-signup-submit"),
    upload: $("upload-section"),
    greeting: $("upload-title"),
    returningBadge: $("returning-badge"),
    countLabel: $("count-label"),
    signOutBtn: $("signout-btn"),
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
    if (!node) return;
    node.textContent = message;
    node.hidden = !message;
  }

  function switchAuthTab(mode) {
    const isLogin = mode === "login";
    if (el.tabLogin) el.tabLogin.classList.toggle("is-active", isLogin);
    if (el.tabSignup) el.tabSignup.classList.toggle("is-active", !isLogin);
    if (el.loginForm) el.loginForm.hidden = !isLogin;
    if (el.signupForm) el.signupForm.hidden = isLogin;
    showError(el.loginError, "");
    showError(el.signupError, "");
  }

  function showAuthGate(defaultTab = "signup") {
    if (el.upload) el.upload.hidden = true;
    if (el.authGate) el.authGate.hidden = false;
    switchAuthTab(defaultTab);
  }

  function showUpload() {
    if (el.authGate) el.authGate.hidden = true;
    if (el.upload) el.upload.hidden = false;
    if (el.greeting) el.greeting.textContent = `Welcome, ${state.visitor.name}`;
    if (el.returningBadge) {
      el.returningBadge.hidden = !state.visitor.returning;
    }
    renderOwnPhotos();
    updateCount();
  }

  function updateCount() {
    const count = state.photos.length;
    const max = state.limits.max_photos;
    if (el.countLabel) el.countLabel.textContent = `${count} of ${max} photos on the wall`;
    const full = count >= max;
    if (el.fileInput) el.fileInput.disabled = full;
    if (el.removeAll) el.removeAll.hidden = count === 0;
    showError(el.uploadError, full ? `You have reached the limit of ${max} photos. Remove one to add another.` : "");
  }

  function renderOwnPhotos() {
    if (!el.grid) return;
    el.grid.replaceChildren();
    if (el.emptyOwn) el.emptyOwn.hidden = state.photos.length > 0;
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
    try {
      const res = await fetch("api/me.php", { cache: "no-store" });
      const data = await res.json();
      state.limits = data.limits || state.limits;
      if (el.maxMb) el.maxMb.textContent = state.limits.max_mb;
      if (el.loading) el.loading.hidden = true;
      if (data.visitor) {
        state.visitor = data.visitor;
        state.photos = data.photos || [];
        showUpload();
      } else {
        showAuthGate("login");
      }
    } catch {
      if (el.loading) el.loading.hidden = true;
      showAuthGate("login");
    }
  }

  if (el.tabLogin) el.tabLogin.addEventListener("click", () => switchAuthTab("login"));
  if (el.tabSignup) el.tabSignup.addEventListener("click", () => switchAuthTab("signup"));

  if (el.loginForm) {
    el.loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const identifier = el.loginIdentifier.value.trim();
      const password = el.loginPass.value;
      if (!identifier) return showError(el.loginError, "Enter your visitor name or email.");
      if (password.length < 6) return showError(el.loginError, "Password must be at least 6 characters.");

      el.loginSubmit.disabled = true;
      showError(el.loginError, "");
      try {
        const res = await fetch("api/auth.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "login", identifier, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Sign in failed.");
        state.visitor = data.visitor;
        state.photos = data.photos || [];
        state.limits = data.limits || state.limits;
        showUpload();
      } catch (err) {
        showError(el.loginError, err.message);
      } finally {
        el.loginSubmit.disabled = false;
      }
    });
  }

  if (el.signupForm) {
    el.signupForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = el.signupName.value.trim();
      const email = el.signupEmail.value.trim();
      const password = el.signupPass.value;
      const consent = el.signupConsent.checked;
      if (name.length < 2) return showError(el.signupError, "Name must be at least 2 characters.");
      if (password.length < 6) return showError(el.signupError, "Password must be at least 6 characters.");
      if (!consent) return showError(el.signupError, "Please tick the public display consent box to continue.");

      el.signupSubmit.disabled = true;
      showError(el.signupError, "");
      try {
        const res = await fetch("api/auth.php", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "signup", name, email, password, consent }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Sign up failed.");
        state.visitor = data.visitor;
        state.photos = data.photos || [];
        state.limits = data.limits || state.limits;
        showUpload();
      } catch (err) {
        showError(el.signupError, err.message);
      } finally {
        el.signupSubmit.disabled = false;
      }
    });
  }

  if (el.signOutBtn) {
    el.signOutBtn.addEventListener("click", async () => {
      await fetch("api/auth.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      state.visitor = null;
      state.photos = [];
      showAuthGate("login");
    });
  }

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
    return new Promise((resolve) => {
      const form = new FormData();
      form.append("photo", file);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "api/photos.php");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) setRow(row, "busy", "Uploading…", Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch {}
        if (xhr.status >= 200 && xhr.status < 300) {
          setRow(row, "ok", "On the TV", 100);
          resolve(data.photo);
        } else {
          setRow(row, "bad", data.error || "Upload failed");
          resolve(null);
        }
      };
      xhr.onerror = () => { setRow(row, "bad", "Network error"); resolve(null); };
      setRow(row, "busy", "Uploading…", 0);
      xhr.send(form);
    });
  }

  async function uploadBatch(files) {
    el.statusList.replaceChildren();
    const queue = [];
    for (const file of files) {
      const row = addStatusRow(file);
      const bad = rejectReason(file);
      if (bad) setRow(row, "bad", bad);
      else queue.push({ file, row });
    }
    const workers = Array.from({ length: Math.min(PARALLEL_UPLOADS, queue.length) }, async () => {
      while (queue.length) {
        const next = queue.shift();
        const saved = await sendPhoto(next.file, next.row);
        if (saved) {
          state.photos.push(saved);
          el.grid.appendChild(buildThumb(saved));
          el.emptyOwn.hidden = true;
          updateCount();
        }
      }
    });
    await Promise.all(workers);
  }

  if (el.fileInput) {
    el.fileInput.addEventListener("change", () => {
      const files = Array.from(el.fileInput.files || []);
      el.fileInput.value = "";
      if (files.length) uploadBatch(files);
    });
  }

  async function removeOne(id) {
    const res = await fetch(`api/photos.php?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) return;
    state.photos = state.photos.filter((p) => p.id !== id);
    renderOwnPhotos();
    updateCount();
  }

  if (el.removeAll) {
    el.removeAll.addEventListener("click", async () => {
      const res = await fetch("api/photos.php?all=1", { method: "DELETE" });
      if (!res.ok) return;
      state.photos = [];
      renderOwnPhotos();
      updateCount();
    });
  }

  loadMe();
})();
