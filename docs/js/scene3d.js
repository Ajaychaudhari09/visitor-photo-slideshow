/* Unified Three.js 3D Environment for Photo Wall (Upload, Moderation & Fast Video-Style Slideshow) */
(function (global) {
  "use strict";

  const PRESETS = {
    room:   { pos: [2.2, 1.65, 3.8],  target: [0, 1.48, -0.2], fov: 44 },
    front:  { pos: [0, 1.55, 3.35],   target: [0, 1.54, -0.2], fov: 40 },
    cinema: { pos: [0, 1.56, 2.25],   target: [0, 1.55, -0.2], fov: 36 },
    wide:   { pos: [-2.4, 1.95, 4.5], target: [0, 1.42, 0],    fov: 48 },
  };

  function initAmbientScrollScene(container) {
    if (typeof global.THREE === "undefined" || !container) return false;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.textContent = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 30);
    camera.position.set(0, 0, 7);

    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const key = new THREE.DirectionalLight(0x2440d6, 1.1);
    key.position.set(4, 5, 5);
    scene.add(key);

    // Floating gallery frames matching #f5f4f0 paper, #161616 ink, #2440d6 cobalt
    const items = [];
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.55, metalness: 0.25 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf5f4f0, roughness: 0.85 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x2440d6, roughness: 0.4, metalness: 0.2 });

    const specs = [
      [-3.6, 1.6, -1.5, 1.1, 1.4, false],
      [3.7, -0.9, -2.0, 1.3, 1.0, true],
      [-3.9, -1.8, -2.5, 0.9, 1.1, true],
      [3.5, 1.9, -2.2, 1.0, 1.3, false],
    ];

    specs.forEach(([x, y, z, w, h, useAccent], idx) => {
      const grp = new THREE.Group();
      const border = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), useAccent ? accentMat : frameMat);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, h * 0.82, 0.07), paperMat);
      grp.add(border, inner);
      grp.position.set(x, y, z);
      grp.userData = { baseY: y, phase: idx * 1.4 };
      scene.add(grp);
      items.push(grp);
    });

    let scrollY = window.scrollY || 0;
    let ptrX = 0;
    let ptrY = 0;

    window.addEventListener("scroll", () => { scrollY = window.scrollY || 0; }, { passive: true });
    window.addEventListener("pointermove", (e) => {
      ptrX = (e.clientX / window.innerWidth - 0.5) * 0.6;
      ptrY = (e.clientY / window.innerHeight - 0.5) * 0.4;
    }, { passive: true });
    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t = 0;
    function tick() {
      requestAnimationFrame(tick);
      if (!reduceMotion) t += 0.012;
      const scrollNorm = scrollY * 0.0025;
      items.forEach((grp) => {
        grp.position.y = grp.userData.baseY + Math.sin(t + grp.userData.phase) * 0.14 + scrollNorm * 0.6;
        grp.rotation.y = Math.sin(t * 0.6 + grp.userData.phase) * 0.22 + ptrX * 0.45;
        grp.rotation.x = scrollNorm * 0.35 + ptrY * 0.25;
      });
      renderer.render(scene, camera);
    }
    tick();
    return true;
  }

  function initDisplayTvScene(container) {
    if (typeof global.THREE === "undefined" || !container) return null;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      return null;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.textContent = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x16171b);
    scene.fog = new THREE.Fog(0x16171b, 6, 15);

    let curFov = 44;
    let tgtFov = 44;
    const camera = new THREE.PerspectiveCamera(curFov, (container.clientWidth || 1280) / (container.clientHeight || 720), 0.1, 30);

    scene.add(new THREE.HemisphereLight(0xf5f4f0, 0x161616, 0.85));
    const spot = new THREE.SpotLight(0xfff8ef, 30, 14, Math.PI / 3, 0.5, 1.4);
    spot.position.set(1.2, 4.0, 2.8);
    spot.castShadow = true;
    scene.add(spot);

    const accentGlow = new THREE.PointLight(0x2440d6, 2.2, 5);
    accentGlow.position.set(0, 1.55, -0.5);
    scene.add(accentGlow);

    // Room: floor, back wall, walnut console, 4K TV
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 10),
      new THREE.MeshStandardMaterial({ color: 0x201e1c, roughness: 0.72 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 5),
      new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.9 })
    );
    wall.position.set(0, 2.5, -0.55);
    wall.receiveShadow = true;
    scene.add(wall);

    const consoleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.45, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x382b22, roughness: 0.65 })
    );
    consoleMesh.position.set(0, 0.25, -0.15);
    consoleMesh.castShadow = true;
    scene.add(consoleMesh);

    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(3.26, 1.86, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.3, metalness: 0.65 })
    );
    bezel.position.set(0, 1.56, -0.34);
    bezel.castShadow = true;
    scene.add(bezel);

    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.12, 1.75),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    screen.position.set(0, 1.56, -0.3);
    scene.add(screen);

    // Fast edited-video transition state
    let cutProgress = 1;
    let curPos = { x: 2.2, y: 1.65, z: 3.8 };
    let tgtPos = { x: 2.2, y: 1.65, z: 3.8 };
    let curLook = { x: 0, y: 1.48, z: -0.2 };
    let tgtLook = { x: 0, y: 1.48, z: -0.2 };
    let orbitYaw = 0;
    let orbitPitch = 0;
    let dragging = false;
    let prevPtr = { x: 0, y: 0 };
    let active = true;

    function drawIdle(urlText) {
      ctx.fillStyle = "#141518";
      ctx.fillRect(0, 0, 1280, 720);
      ctx.strokeStyle = "#2440d6";
      ctx.lineWidth = 6;
      ctx.strokeRect(48, 48, 1184, 624);
      ctx.fillStyle = "#f5f4f0";
      ctx.font = "600 52px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("Photo Wall · Live Display", 640, 330);
      ctx.fillStyle = "#b6b3ac";
      ctx.font = "400 24px sans-serif";
      ctx.fillText(urlText ? `Open ${urlText} to add photos` : "Waiting for the first photo…", 640, 390);
      tex.needsUpdate = true;
    }

    function drawSlide(imgEl, caption) {
      if (!imgEl || !imgEl.naturalWidth) return;
      ctx.fillStyle = "#111215";
      ctx.fillRect(0, 0, 1280, 720);
      const pad = 24;
      const scale = Math.min((1280 - pad * 2) / imgEl.naturalWidth, (720 - pad * 2) / imgEl.naturalHeight);
      const dw = imgEl.naturalWidth * scale;
      const dh = imgEl.naturalHeight * scale;
      ctx.drawImage(imgEl, (1280 - dw) / 2, (720 - dh) / 2, dw, dh);
      if (caption) {
        ctx.fillStyle = "rgba(22,22,22,0.78)";
        ctx.fillRect(pad + 12, 720 - pad - 54, Math.min(460, 48 + caption.length * 14), 42);
        ctx.fillStyle = "#2440d6";
        ctx.fillRect(pad + 12, 720 - pad - 54, 5, 42);
        ctx.fillStyle = "#f5f4f0";
        ctx.font = "400 22px Georgia, serif";
        ctx.textAlign = "left";
        ctx.fillText(caption, pad + 30, 720 - pad - 25);
      }
      tex.needsUpdate = true;
      // Fast edited-video punch-in cut!
      cutProgress = 0;
    }

    function setCamera(name) {
      const p = PRESETS[name] || PRESETS.room;
      tgtPos = { x: p.pos[0], y: p.pos[1], z: p.pos[2] };
      tgtLook = { x: p.target[0], y: p.target[1], z: p.target[2] };
      tgtFov = p.fov;
      orbitYaw = 0;
      orbitPitch = 0;
    }

    function zoomBy(delta) {
      tgtFov = Math.max(24, Math.min(65, tgtFov + delta));
    }

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", (e) => { dragging = true; prevPtr = { x: e.clientX, y: e.clientY }; });
    window.addEventListener("pointerup", () => { dragging = false; });
    window.addEventListener("pointermove", (e) => {
      if (!dragging || !active) return;
      orbitYaw = Math.max(-0.9, Math.min(0.9, orbitYaw - (e.clientX - prevPtr.x) * 0.004));
      orbitPitch = Math.max(-0.3, Math.min(0.4, orbitPitch + (e.clientY - prevPtr.y) * 0.003));
      prevPtr = { x: e.clientX, y: e.clientY };
    });
    dom.addEventListener("wheel", (e) => {
      if (!active) return;
      e.preventDefault();
      zoomBy(e.deltaY > 0 ? 4 : -4);
    }, { passive: false });

    function resize() {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", resize);

    function animate() {
      requestAnimationFrame(animate);
      if (!active) return;
      if (cutProgress < 1) cutProgress = Math.min(1, cutProgress + 0.08);
      const punch = (1 - cutProgress) * 0.22; // fast 12-frame kinetic zoom-punch on new slide
      const lerp = 0.09;
      curPos.x += (tgtPos.x - curPos.x) * lerp;
      curPos.y += (tgtPos.y - curPos.y) * lerp;
      curPos.z += (tgtPos.z - curPos.z) * lerp;
      curLook.x += (tgtLook.x - curLook.x) * lerp;
      curLook.y += (tgtLook.y - curLook.y) * lerp;
      curLook.z += (tgtLook.z - curLook.z) * lerp;

      if (Math.abs(tgtFov - curFov) > 0.05) {
        curFov += (tgtFov - curFov) * 0.14;
        camera.fov = curFov;
        camera.updateProjectionMatrix();
      }
      camera.position.set(curPos.x + orbitYaw * 1.3, curPos.y + orbitPitch * 0.8, curPos.z - punch);
      camera.lookAt(curLook.x, curLook.y, curLook.z);
      renderer.render(scene, camera);
    }

    drawIdle("");
    animate();

    return {
      drawIdle,
      drawSlide,
      setCamera,
      zoomBy,
      setEnabled(v) { active = v; if (v) resize(); },
    };
  }

  global.PhotoWall3D = { initAmbientScrollScene, initDisplayTvScene };
})(window);
