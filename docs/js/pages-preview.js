const tvCounter = document.getElementById("tvCounter");
const tvEmpty = document.getElementById("tvEmpty");
const tvImg = document.getElementById("tvImg");
const tvAttribution = document.getElementById("tvAttribution");
const tvVisitorName = document.getElementById("tvVisitorName");
const tvSlideType = document.getElementById("tvSlideType");

let previewItems = [];
let previewIndex = 0;

function renderPreviewSlide() {
  if (!previewItems.length) {
    tvCounter.textContent = "0 photos";
    tvEmpty.classList.remove("hidden");
    tvImg.classList.add("hidden");
    tvAttribution.classList.add("hidden");
    return;
  }

  const visitors = new Set(previewItems.map((i) => i.visitor_key)).size;
  tvCounter.textContent = `${previewItems.length} photo${previewItems.length === 1 ? "" : "s"} • ${visitors} guest${visitors === 1 ? "" : "s"}`;

  const current = previewItems[previewIndex % previewItems.length];
  tvEmpty.classList.add("hidden");
  tvImg.classList.remove("hidden");
  tvAttribution.classList.remove("hidden");
  tvImg.src = current.image_url;
  tvImg.alt = `Photo shared by ${current.visitor_name}`;
  tvVisitorName.textContent = current.visitor_name;
  tvSlideType.textContent = current.is_returning_history ? "Returning Archive" : "Live Upload";
}

async function refreshPreviewQueue(jumpFirst = false) {
  if (typeof idbGetAll !== "function") return;
  previewItems = (await idbGetAll()).sort((a, b) => new Date(b.uploaded_at) - new Date(a.uploaded_at));
  if (jumpFirst) previewIndex = 0;
  renderPreviewSlide();
}

refreshPreviewQueue(true);
setInterval(() => {
  if (!previewItems.length) return;
  previewIndex = (previewIndex + 1) % previewItems.length;
  renderPreviewSlide();
}, 8000);

if ("BroadcastChannel" in window) {
  const previewChannel = new BroadcastChannel("visitor-photo-slideshow");
  previewChannel.onmessage = () => refreshPreviewQueue(true);
}
