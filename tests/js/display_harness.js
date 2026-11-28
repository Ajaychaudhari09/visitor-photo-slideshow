// Runs the real display.js with a fake clock and a scripted server.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

let now = 0;
let timers = [];
let serverPhotos = [];
let slideSeconds = 8;

function schedule(fn, ms) { const t = { due: now + ms, fn, id: timers.length + Math.random() }; timers.push(t); return t; }
function clearTimer(t) { timers = timers.filter((x) => x !== t); }
function advance(ms) {
  const end = now + ms;
  while (true) {
    timers.sort((a, b) => a.due - b.due);
    const next = timers[0];
    if (!next || next.due > end) break;
    timers.shift();
    now = next.due;
    next.fn();
  }
  now = end;
}
// Flush pending microtasks/promises by yielding to the event loop.
const flush = () => new Promise((r) => setImmediate(r));

function makeEl() {
  const classes = new Set();
  return {
    hidden: false, src: "", alt: "", textContent: "", offsetWidth: 1,
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), has: (c) => classes.has(c) },
    style: { setProperty() {} },
  };
}
const elements = {};
["slide", "caption", "empty", "public-url", "progress"].forEach((id) => (elements[id] = makeEl()));

class FakeImage {
  set src(v) { this._src = v; schedule(() => { if (this.onload) this.onload(); }, 50); }
  get src() { return this._src; }
}

const context = {
  document: {
    getElementById: (id) => elements[id],
    addEventListener() {},
    documentElement: {},
  },
  Image: FakeImage,
  setTimeout: (fn, ms) => schedule(fn, ms),
  clearTimeout: (t) => clearTimer(t),
  fetch: async () => ({ ok: true, json: async () => ({ slide_seconds: slideSeconds, public_url: "http://x", photos: serverPhotos.map((p) => ({ ...p })) }) }),
  console,
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../../app/static/js/display.js"), "utf8"), context);

const shown = () => elements.slide.src;   // the URL currently on screen
const photo = (id, visitor, active) => ({ id, url: `/media/${id}`, visitor_id: visitor, visitor_name: visitor, visitor_active_at: active, created_at: active });

let failures = 0;
function check(label, cond, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${detail ? "  (" + detail + ")" : ""}`);
  if (!cond) failures++;
}

(async () => {
  // 1. Existing photo from visitor A is on the wall when the display opens.
  serverPhotos = [photo("A1", "Asha", "2026-01-01T00:00:01")];
  await flush(); advance(100); await flush(); advance(100);
  check("opens and shows the existing photo", shown() === "/media/A1", shown());

  // 2. Normal rotation: with two photos, each shows for slideSeconds.
  serverPhotos.push(photo("B1", "Ben", "2026-01-01T00:00:02"));
  advance(3000); await flush(); advance(100); await flush();
  const before = shown();
  advance(8200); await flush(); advance(100); await flush();
  check("rotation advances after the slide duration", shown() !== before, `${before} -> ${shown()}`);

  // 3. A new upload appears on the next poll and plays straight away.
  serverPhotos.push(photo("C1", "Chen", "2026-01-01T00:01:00"));
  advance(3100); await flush(); advance(100); await flush();
  check("new upload plays as soon as it is seen (interrupts the current slide)", shown() === "/media/C1", shown());

  // 4. A returning visitor (Asha) checks in again: her photos are brought forward.
  // Let the rotation move past C1 first so the test is clear about what changed.
  advance(8200); await flush(); advance(100); await flush();
  serverPhotos = serverPhotos.map((p) => (p.visitor_id === "Asha" ? { ...p, visitor_active_at: "2026-01-01T00:02:00" } : p));
  advance(3100); await flush(); advance(100); await flush();
  check("returning visitor's previous photo plays next", shown() === "/media/A1", shown());

  // 5. A removed photo that is on screen is replaced.
  const onScreen = shown().replace("/media/", "");
  serverPhotos = serverPhotos.filter((p) => p.id !== onScreen);
  advance(3100); await flush(); advance(100); await flush();
  check("removed photo leaves the screen immediately", shown() !== `/media/${onScreen}` && shown() !== "", shown());

  // 6. Everything removed: empty state appears.
  serverPhotos = [];
  advance(3100); await flush(); advance(100); await flush();
  check("empty wall shows the empty state", elements.empty.hidden === false && elements.slide.hidden === true);

  // 7. First photo after empty appears at once.
  serverPhotos = [photo("D1", "Dee", "2026-01-01T00:05:00")];
  advance(3100); await flush(); advance(100); await flush();
  check("first photo after an empty wall plays immediately", shown() === "/media/D1" && elements.empty.hidden === true, shown());

  console.log(failures === 0 ? "\nAll display checks passed." : `\n${failures} display check(s) failed.`);
  process.exit(failures ? 1 : 0);
})();
