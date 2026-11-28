/* Interactive 3D Home Living Room & Smart TV Stage (Three.js) */
(function (global) {
  "use strict";

  const PRESETS = {
    front:   { pos: [0, 1.55, 4.15], target: [0, 1.55, 0], fov: 44 },
    room:    { pos: [2.75, 1.85, 4.45], target: [0, 1.45, 0], fov: 46 },
    closeup: { pos: [0, 1.58, 2.55], target: [0, 1.58, 0], fov: 40 },
    wide:    { pos: [-2.6, 2.15, 5.4], target: [0, 1.35, 0], fov: 50 },
  };

  let renderer, scene, camera, screenMat, screenTex, screenCanvas, screenCtx;
  let containerEl = null;
  let active = false;
  let animId = null;

  let curPos = { x: 2.75, y: 1.85, z: 4.45 };
  let tgtPos = { x: 2.75, y: 1.85, z: 4.45 };
  let curLook = { x: 0, y: 1.45, z: 0 };
  let tgtLook = { x: 0, y: 1.45, z: 0 };
  let curFov = 46;
  let tgtFov = 46;

  let isDragging = false;
  let prevPtr = { x: 0, y: 0 };
  let orbitYaw = 0;
  let orbitPitch = 0;

  function drawIdleScreen() {
    if (!screenCtx) return;
    const w = screenCanvas.width;
    const h = screenCanvas.height;
    screenCtx.fillStyle = "#111418";
    screenCtx.fillRect(0, 0, w, h);

    screenCtx.strokeStyle = "rgba(255,255,255,0.12)";
    screenCtx.lineWidth = 4;
    screenCtx.strokeRect(48, 48, w - 96, h - 96);

    screenCtx.fillStyle = "#9ca3af";
    screenCtx.font = "600 22px monospace";
    screenCtx.textAlign = "center";
    screenCtx.fillText("VISITOR PHOTO SLIDESHOW", w / 2, h / 2 - 48);

    screenCtx.fillStyle = "#f4f2ed";
    screenCtx.font = "400 54px Georgia, serif";
    screenCtx.fillText("Living Room Smart TV", w / 2, h / 2 + 12);

    screenCtx.fillStyle = "#9ca3af";
    screenCtx.font = "400 24px sans-serif";
    screenCtx.fillText("Scan the QR code or open /upload to play photos here", w / 2, h / 2 + 68);
    if (screenTex) screenTex.needsUpdate = true;
  }

  function drawPhotoOnScreen(imgEl, visitorName) {
    if (!screenCtx || !imgEl || !imgEl.naturalWidth) return;
    const w = screenCanvas.width;
    const h = screenCanvas.height;
    screenCtx.fillStyle = "#0e1013";
    screenCtx.fillRect(0, 0, w, h);

    const pad = 28;
    const maxW = w - pad * 2;
    const maxH = h - pad * 2;
    const scale = Math.min(maxW / imgEl.naturalWidth, maxH / imgEl.naturalHeight);
    const dw = imgEl.naturalWidth * scale;
    const dh = imgEl.naturalHeight * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;

    screenCtx.drawImage(imgEl, dx, dy, dw, dh);
    if (visitorName) {
      screenCtx.fillStyle = "rgba(15, 17, 19, 0.72)";
      screenCtx.fillRect(pad + 14, h - pad - 54, Math.min(420, 48 + visitorName.length * 14), 40);
      screenCtx.fillStyle = "#f4f2ed";
      screenCtx.font = "400 22px Georgia, serif";
      screenCtx.textAlign = "left";
      screenCtx.fillText(visitorName, pad + 28, h - pad - 27);
    }
    if (screenTex) screenTex.needsUpdate = true;
  }

  function init(container) {
    if (typeof global.THREE === "undefined" || !container) return false;
    containerEl = container;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.textContent = "";
    container.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x141619);
    scene.fog = new THREE.Fog(0x141619, 7, 16);

    camera = new THREE.PerspectiveCamera(curFov, container.clientWidth / container.clientHeight, 0.1, 30);

    // Lighting: warm gallery ambient + overhead spot + subtle TV bounce
    scene.add(new THREE.AmbientLight(0xf4efe6, 0.75));
    const spot = new THREE.SpotLight(0xfff5e4, 2.2, 14, Math.PI / 4, 0.55, 1.2);
    spot.position.set(1.5, 4.4, 3.2);
    spot.castShadow = true;
    scene.add(spot);

    const fill = new THREE.DirectionalLight(0xcbd5e1, 0.45);
    fill.position.set(-3, 2, 3);
    scene.add(fill);

    // Architectural Back Wall
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 7),
      new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.92 })
    );
    wall.position.set(0, 2.2, -0.35);
    wall.receiveShadow = true;
    scene.add(wall);

    // Warm Wood Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 10),
      new THREE.MeshStandardMaterial({ color: 0x1b1917, roughness: 0.78, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    // Media Console under TV
    const consoleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.48, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.72 })
    );
    consoleMesh.position.set(0, 0.24, 0.02);
    consoleMesh.castShadow = true;
    consoleMesh.receiveShadow = true;
    scene.add(consoleMesh);

    // Smart TV Outer Bezel
    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(3.32, 1.9, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.35, metalness: 0.65 })
    );
    bezel.position.set(0, 1.58, -0.18);
    bezel.castShadow = true;
    scene.add(bezel);

    // TV Screen Canvas Texture
    screenCanvas = document.createElement("canvas");
    screenCanvas.width = 1280;
    screenCanvas.height = 720;
    screenCtx = screenCanvas.getContext("2d");
    screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    drawIdleScreen();

    screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.16, 1.77), screenMat);
    screen.position.set(0, 1.58, -0.135);
    scene.add(screen);

    // Subtle Accent Side Frame on Wall
    const sideFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.85, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.85 })
    );
    sideFrame.position.set(-2.55, 1.72, -0.32);
    scene.add(sideFrame);

    // Pointer orbit + wheel zoom
    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", (e) => {
      isDragging = true;
      prevPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("pointerup", () => { isDragging = false; });
    window.addEventListener("pointermove", (e) => {
      if (!isDragging || !active) return;
      const dx = e.clientX - prevPtr.x;
      const dy = e.clientY - prevPtr.y;
      prevPtr = { x: e.clientX, y: e.clientY };
      orbitYaw = Math.max(-0.9, Math.min(0.9, orbitYaw - dx * 0.004));
      orbitPitch = Math.max(-0.35, Math.min(0.45, orbitPitch + dy * 0.003));
    });
    dom.addEventListener("wheel", (e) => {
      if (!active) return;
      e.preventDefault();
      zoomBy(e.deltaY > 0 ? 4 : -4);
    }, { passive: false });

    window.addEventListener("resize", handleResize);
    setCameraPreset("room");
    active = true;
    animate();
    return true;
  }

  function handleResize() {
    if (!renderer || !camera || !containerEl) return;
    const w = containerEl.clientWidth || window.innerWidth;
    const h = containerEl.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  function animate() {
    animId = requestAnimationFrame(animate);
    if (!active || !renderer || !scene || !camera) return;

    const lerp = 0.07;
    curPos.x += (tgtPos.x - curPos.x) * lerp;
    curPos.y += (tgtPos.y - curPos.y) * lerp;
    curPos.z += (tgtPos.z - curPos.z) * lerp;
    curLook.x += (tgtLook.x - curLook.x) * lerp;
    curLook.y += (tgtLook.y - curLook.y) * lerp;
    curLook.z += (tgtLook.z - curLook.z) * lerp;

    if (Math.abs(tgtFov - curFov) > 0.05) {
      curFov += (tgtFov - curFov) * 0.12;
      camera.fov = curFov;
      camera.updateProjectionMatrix();
    }

    camera.position.set(curPos.x + orbitYaw * 1.4, curPos.y + orbitPitch * 0.9, curPos.z);
    camera.lookAt(curLook.x, curLook.y, curLook.z);
    renderer.render(scene, camera);
  }

  function setCameraPreset(name) {
    const p = PRESETS[name] || PRESETS.room;
    tgtPos = { x: p.pos[0], y: p.pos[1], z: p.pos[2] };
    tgtLook = { x: p.target[0], y: p.target[1], z: p.target[2] };
    tgtFov = p.fov;
    orbitYaw = 0;
    orbitPitch = 0;
  }

  function zoomBy(deltaFov) {
    tgtFov = Math.max(24, Math.min(68, tgtFov + deltaFov));
  }

  function setEnabled(enabled) {
    active = enabled;
    if (enabled) handleResize();
  }

  global.TV3DScene = {
    init,
    setCameraPreset,
    zoomBy,
    setEnabled,
    drawIdleScreen,
    drawPhotoOnScreen,
  };
})(window);
