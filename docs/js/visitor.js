/* Pure HTML/CSS/JS Visitor Upload Portal (IndexedDB + BroadcastChannel + Auth Gate for GitHub Pages) */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const ACCEPT = ["image/jpeg", "image/png", "image/webp"];
  const MAX_PHOTOS = 10;
  const MAX_MB = 5;
  const ch = "BroadcastChannel" in window ? new BroadcastChannel("photo-wall") : null;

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

  let currentUser = null;
  let ownPhotos = [];

  function getUsers() {
    try { return JSON.parse(localStorage.getItem("lw_demo_users") || "[]"); } catch { return []; }
  }
  function saveUsers(users) {
    localStorage.setItem("lw_demo_users", JSON.stringify(users));
  }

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
      const tx = db.transaction("photos", "readonly");
      const req = tx.objectStore("photos").getAll();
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

  function showError(node, msg) {
    if (!node) return;
    node.textContent = msg;
    node.hidden = !msg;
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

  function showAuthGate(tab = "login") {
    if (el.upload) el.upload.hidden = true;
    if (el.authGate) el.authGate.hidden = false;
    switchAuthTab(tab);
  }

  async function showUpload(returning) {
    if (el.authGate) el.authGate.hidden = true;
    if (el.upload) el.upload.hidden = false;
    if (el.greeting) el.greeting.textContent = `Welcome, ${currentUser.name}`;
    if (el.returningBadge) el.returningBadge.hidden = !returning;
    const all = await dbAll();
    ownPhotos = all.filter((p) => p.visitor_id === currentUser.id);
    renderOwn();
    updateCount();
  }

  function updateCount() {
    const count = ownPhotos.length;
    if (el.countLabel) el.countLabel.textContent = `${count} of ${MAX_PHOTOS} photos on the wall`;
    const full = count >= MAX_PHOTOS;
    if (el.fileInput) el.fileInput.disabled = full;
    if (el.removeAll) el.removeAll.hidden = count === 0;
    showError(el.uploadError, full ? `Limit of ${MAX_PHOTOS} photos reached. Remove one to add another.` : "");
  }

  function renderOwn() {
    if (!el.grid) return;
    el.grid.replaceChildren();
    if (el.emptyOwn) el.emptyOwn.hidden = ownPhotos.length > 0;
    for (const p of ownPhotos) {
      const fig = document.createElement("figure");
      const img = document.createElement("img");
      img.src = p.dataUrl;
      img.alt = "Uploaded photo";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn small danger";
      btn.textContent = "Remove";
      btn.addEventListener("click", async () => {
        await dbDelete(p.id);
        ownPhotos = ownPhotos.filter((x) => x.id !== p.id);
        renderOwn();
        updateCount();
        ch && ch.postMessage("refresh");
      });
      fig.append(img, btn);
      el.grid.appendChild(fig);
    }
  }

  if (el.tabLogin) el.tabLogin.addEventListener("click", () => switchAuthTab("login"));
  if (el.tabSignup) el.tabSignup.addEventListener("click", () => switchAuthTab("signup"));

  if (el.loginForm) {
    el.loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const iden = el.loginIdentifier.value.trim().toLowerCase();
      const pass = el.loginPass.value;
      const user = getUsers().find((u) => (u.name.toLowerCase() === iden || (u.email && u.email.toLowerCase() === iden)) && u.password === pass);
      if (!user) return showError(el.loginError, "Invalid name/email or password. (First-time visitors: use Sign Up)");
      currentUser = user;
      localStorage.setItem("pw_visitor_id", user.id);
      localStorage.setItem("pw_visitor_name", user.name);
      await showUpload(true);
    });
  }

  if (el.signupForm) {
    el.signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = el.signupName.value.trim();
      const email = el.signupEmail.value.trim().toLowerCase();
      const password = el.signupPass.value;
      if (name.length < 2) return showError(el.signupError, "Name must be at least 2 characters.");
      if (password.length < 6) return showError(el.signupError, "Password must be at least 6 characters.");
      if (!el.signupConsent.checked) return showError(el.signupError, "Please tick the consent box to continue.");
      const users = getUsers();
      if (users.some((u) => u.name.toLowerCase() === name.toLowerCase())) {
        return showError(el.signupError, "That visitor name is already registered. Please Sign In.");
      }
      const user = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name, email, password };
      users.push(user);
      saveUsers(users);
      currentUser = user;
      localStorage.setItem("pw_visitor_id", user.id);
      localStorage.setItem("pw_visitor_name", user.name);
      await showUpload(false);
    });
  }

  if (el.signOutBtn) {
    el.signOutBtn.addEventListener("click", () => {
      localStorage.removeItem("pw_visitor_id");
      localStorage.removeItem("pw_visitor_name");
      currentUser = null;
      showAuthGate("login");
    });
  }

  if (el.fileInput) {
    el.fileInput.addEventListener("change", async () => {
      const files = Array.from(el.fileInput.files || []);
      el.fileInput.value = "";
      el.statusList.replaceChildren();
      for (const file of files) {
        if (ownPhotos.length >= MAX_PHOTOS) break;
        const li = document.createElement("li");
        const nm = document.createElement("span");
        nm.className = "name";
        nm.textContent = file.name;
        const st = document.createElement("span");
        li.append(nm, st);
        el.statusList.appendChild(li);

        if (!ACCEPT.includes(file.type) || file.size > MAX_MB * 1024 * 1024) {
          li.classList.add("bad");
          st.textContent = "Invalid type or > 5 MB";
          continue;
        }
        const dataUrl = await new Promise((res) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.readAsDataURL(file);
        });
        const item = {
          id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
          visitor_id: currentUser.id,
          visitor_name: currentUser.name,
          dataUrl,
          created_at: new Date().toISOString(),
        };
        await dbPut(item);
        ownPhotos.push(item);
        li.classList.add("ok");
        st.textContent = "On the TV";
        ch && ch.postMessage("refresh");
      }
      renderOwn();
      updateCount();
    });
  }

  if (el.removeAll) {
    el.removeAll.addEventListener("click", async () => {
      for (const p of ownPhotos) await dbDelete(p.id);
      ownPhotos = [];
      renderOwn();
      updateCount();
      ch && ch.postMessage("refresh");
    });
  }

  (function init() {
    if (el.maxMb) el.maxMb.textContent = MAX_MB;
    if (el.loading) el.loading.hidden = true;
    const savedId = localStorage.getItem("pw_visitor_id");
    const savedUser = getUsers().find((u) => u.id === savedId);
    if (savedUser) {
      currentUser = savedUser;
      showUpload(true);
    } else {
      showAuthGate("login");
    }
  })();
})();
