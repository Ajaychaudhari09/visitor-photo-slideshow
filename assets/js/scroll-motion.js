(function () {
  "use strict";

  const sb = document.getElementById("scroll-bar");
  if (!sb) return;

  let ticking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        sb.style.width = max > 0 ? `${Math.min(100, (window.scrollY / max) * 100)}%` : "0%";
        ticking = false;
      });
    },
    { passive: true }
  );
})();
