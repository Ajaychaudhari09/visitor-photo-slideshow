/* Interactive 3D Home Living Room & Smart TV Stage (Three.js) */
(function (global) {
  "use strict";

  const PRESETS = {
    room:    { pos: [2.85, 1.82, 4.35], target: [0, 1.42, -0.2], fov: 46 },
    front:   { pos: [0, 1.56, 3.85],    target: [0, 1.54, -0.2], fov: 42 },
    closeup: { pos: [0, 1.58, 2.35],    target: [0, 1.56, -0.2], fov: 38 },
    sofa:    { pos: [-0.35, 1.38, 3.1], target: [0, 1.55, -0.2], fov: 44 },
    wide:    { pos: [-3.1, 2.25, 5.2],  target: [0, 1.32, 0.1],  fov: 50 },
  };

  let renderer, scene, camera, screenMat, screenTex, screenCanvas, screenCtx;
  let tvMesh, lampShadeMat, lampLight, hemiLight, ceilingSpot, tvBackLight;
  let containerEl = null;
  let active = false;
  let isDaylight = false;
  let lampOn = true;

  let curPos = { x: 2.85, y: 1.82, z: 4.35 };
  let tgtPos = { x: 2.85, y: 1.82, z: 4.35 };
  let curLook = { x: 0, y: 1.42, z: -0.2 };
  let tgtLook = { x: 0, y: 1.42, z: -0.2 };
  let curFov = 46;
  let tgtFov = 46;

  let isDragging = false;
  let dragMoved = false;
  let prevPtr = { x: 0, y: 0 };
  let orbitYaw = 0;
  let orbitPitch = 0;
  let raycaster = null;
  let pointerNDC = null;

  function makeWoodTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#2b211a";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = y % 128 === 0 ? "#31251d" : "#261d17";
      ctx.fillRect(0, y, 512, 62);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(0, y + 62, 512, 2);
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = "rgba(255,220,185,0.025)";
        ctx.fillRect(0, y + ((i * 7) % 60), 512, 1);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makeRugTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#3a3834";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.05)";
      ctx.fillRect(0, i, 256, 2);
      ctx.fillRect(i, 0, 2, 256);
    }
    ctx.strokeStyle = "rgba(244,242,237,0.12)";
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 228, 228);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function drawIdleScreen() {
    if (!screenCtx) return;
    const w = screenCanvas.width;
    const h = screenCanvas.height;
    const grad = screenCtx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#101317");
    grad.addColorStop(1, "#181c22");
    screenCtx.fillStyle = grad;
    screenCtx.fillRect(0, 0, w, h);

    screenCtx.strokeStyle = "rgba(255,255,255,0.12)";
    screenCtx.lineWidth = 3;
    screenCtx.strokeRect(48, 48, w - 96, h - 96);

    screenCtx.fillStyle = "#9ca3af";
    screenCtx.font = "600 22px monospace";
    screenCtx.textAlign = "center";
    screenCtx.fillText("VISITOR PHOTO SLIDESHOW", w / 2, h / 2 - 48);

    screenCtx.fillStyle = "#f4f2ed";
    screenCtx.font = "400 54px Georgia, serif";
    screenCtx.fillText("Home Gallery Smart TV", w / 2, h / 2 + 12);

    screenCtx.fillStyle = "#9ca3af";
    screenCtx.font = "400 23px sans-serif";
    screenCtx.fillText("Scan the QR code or open /upload to play photos here", w / 2, h / 2 + 68);
    if (screenTex) screenTex.needsUpdate = true;
  }

  function drawPhotoOnScreen(imgEl, visitorName) {
    if (!screenCtx || !imgEl || !imgEl.naturalWidth) return;
    const w = screenCanvas.width;
    const h = screenCanvas.height;
    screenCtx.fillStyle = "#0e1013";
    screenCtx.fillRect(0, 0, w, h);

    const pad = 26;
    const maxW = w - pad * 2;
    const maxH = h - pad * 2;
    const scale = Math.min(maxW / imgEl.naturalWidth, maxH / imgEl.naturalHeight);
    const dw = imgEl.naturalWidth * scale;
    const dh = imgEl.naturalHeight * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;

    screenCtx.drawImage(imgEl, dx, dy, dw, dh);
    if (visitorName) {
      screenCtx.fillStyle = "rgba(15, 17, 19, 0.76)";
      screenCtx.fillRect(pad + 14, h - pad - 54, Math.min(440, 52 + visitorName.length * 14), 40);
      screenCtx.fillStyle = "#f4f2ed";
      screenCtx.font = "400 22px Georgia, serif";
      screenCtx.textAlign = "left";
      screenCtx.fillText(visitorName, pad + 28, h - pad - 27);
    }
    if (screenTex) screenTex.needsUpdate = true;
  }

  function buildRoomGeometry() {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x26292f, roughness: 0.92 });
    const sideWallMat = new THREE.MeshStandardMaterial({ color: 0x202328, roughness: 0.94 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.7 });

    // Floor with procedural wood planks
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.68, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Ceiling
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.95 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 4.1;
    scene.add(ceiling);

    // Back, Left, Right Walls
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.1), wallMat);
    backWall.position.set(0, 2.05, -0.55);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.1), sideWallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-4.6, 2.05, 4.45);
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.1), sideWallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(4.6, 2.05, 4.45);
    rightWall.receiveShadow = true;
    scene.add(rightWall);

    // Baseboard along back wall
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(10, 0.14, 0.04), trimMat);
    baseboard.position.set(0, 0.07, -0.53);
    scene.add(baseboard);

    // Architectural wood slat accent behind TV
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.78 });
    for (let x = -1.95; x <= 1.95; x += 0.13) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.6, 0.03), slatMat);
      slat.position.set(x, 1.85, -0.53);
      slat.receiveShadow = true;
      scene.add(slat);
    }

    // Woven Area Rug
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.015, 3.2),
      new THREE.MeshStandardMaterial({ map: makeRugTexture(), roughness: 0.95 })
    );
    rug.position.set(0, 0.008, 2.15);
    rug.receiveShadow = true;
    scene.add(rug);

    // Walnut Media Console
    const consoleBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.46, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x423126, roughness: 0.65 })
    );
    consoleBody.position.set(0, 0.35, -0.15);
    consoleBody.castShadow = true;
    consoleBody.receiveShadow = true;
    scene.add(consoleBody);

    const legMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.7 });
    [[-1.65, -0.38], [1.65, -0.38], [-1.65, 0.08], [1.65, 0.08]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.12, 10), legMat);
      leg.position.set(lx, 0.06, lz);
      scene.add(leg);
    });

    // Soundbar on console
    const soundbar = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.065, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.5, metalness: 0.4 })
    );
    soundbar.position.set(0, 0.615, -0.05);
    soundbar.castShadow = true;
    scene.add(soundbar);

    // Smart TV Bezel + Screen
    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(3.26, 1.86, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.3, metalness: 0.7 })
    );
    bezel.position.set(0, 1.58, -0.34);
    bezel.castShadow = true;
    scene.add(bezel);

    screenCanvas = document.createElement("canvas");
    screenCanvas.width = 1280;
    screenCanvas.height = 720;
    screenCtx = screenCanvas.getContext("2d");
    screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    drawIdleScreen();

    screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
    tvMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 1.75), screenMat);
    tvMesh.position.set(0, 1.58, -0.3);
    tvMesh.userData.interactive = "tv";
    scene.add(tvMesh);

    // Modern Low-Profile Sofa (facing TV)
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x4b525c, roughness: 0.88 });
    const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.36, 0.95), sofaMat);
    sofaBase.position.set(0, 0.24, 3.25);
    sofaBase.castShadow = true;
    sofaBase.receiveShadow = true;
    scene.add(sofaBase);

    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.52, 0.22), sofaMat);
    sofaBack.position.set(0, 0.62, 3.62);
    sofaBack.castShadow = true;
    scene.add(sofaBack);

    [-1.34, 1.34].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.45, 0.95), sofaMat);
      arm.position.set(ax, 0.44, 3.25);
      arm.castShadow = true;
      scene.add(arm);
    });

    // Coffee Table on Rug
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.06, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x4f3a2c, roughness: 0.55 })
    );
    tableTop.position.set(0, 0.38, 1.85);
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    scene.add(tableTop);

    [[-0.62, 1.54], [0.62, 1.54], [-0.62, 2.16], [0.62, 2.16]].forEach(([tx, tz]) => {
      const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.35, 10), legMat);
      tLeg.position.set(tx, 0.175, tz);
      scene.add(tLeg);
    });

    // Interactive Floor Lamp (Left side)
    const lampBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.22, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.75, roughness: 0.3 })
    );
    lampBase.position.set(-2.45, 0.02, 0.15);
    scene.add(lampBase);

    const lampPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 1.85, 12),
      new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.75, roughness: 0.3 })
    );
    lampPole.position.set(-2.45, 0.94, 0.15);
    lampPole.castShadow = true;
    scene.add(lampPole);

    lampShadeMat = new THREE.MeshStandardMaterial({
      color: 0xf6ebd8,
      emissive: 0xffb35c,
      emissiveIntensity: 0.85,
      roughness: 0.85,
    });
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.36, 24, 1, true), lampShadeMat);
    lampShade.position.set(-2.45, 1.92, 0.15);
    lampShade.userData.interactive = "lamp";
    scene.add(lampShade);

    // Potted Indoor Plant (Right side)
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.38, 20),
      new THREE.MeshStandardMaterial({ color: 0xd6d1c7, roughness: 0.75 })
    );
    pot.position.set(2.35, 0.19, 0.05);
    pot.castShadow = true;
    scene.add(pot);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x355e3b, roughness: 0.7 });
    [[0, 0.55, 0, 0.28], [-0.14, 0.68, 0.08, 0.22], [0.15, 0.72, -0.06, 0.21], [0.02, 0.84, 0.04, 0.18]].forEach(
      ([lx, ly, lz, r]) => {
        const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), leafMat);
        leaf.position.set(2.35 + lx, ly, 0.05 + lz);
        leaf.castShadow = true;
        scene.add(leaf);
      }
    );

    // Framed Gallery Art on Left Wall
    const artFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 1.05, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.5 })
    );
    artFrame.position.set(-4.56, 1.75, 1.4);
    scene.add(artFrame);
    const artMat = new THREE.MeshStandardMaterial({ color: 0xe7e3da, roughness: 0.9 });
    const artCanvas = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.92), artMat);
    artCanvas.rotation.y = Math.PI / 2;
    artCanvas.position.set(-4.53, 1.75, 1.4);
    scene.add(artCanvas);
  }

  function setupLighting() {
    hemiLight = new THREE.HemisphereLight(0xfff4e2, 0x26201a, 0.65);
    scene.add(hemiLight);

    ceilingSpot = new THREE.SpotLight(0xfff1dc, 28, 14, Math.PI / 3.2, 0.55, 1.6);
    ceilingSpot.position.set(0.6, 3.95, 2.2);
    ceilingSpot.target.position.set(0, 0.8, 0.4);
    ceilingSpot.castShadow = true;
    ceilingSpot.shadow.mapSize.set(1024, 1024);
    ceilingSpot.shadow.bias = -0.0005;
    scene.add(ceilingSpot);
    scene.add(ceilingSpot.target);

    lampLight = new THREE.PointLight(0xffb563, 6.5, 8, 1.6);
    lampLight.position.set(-2.45, 1.85, 0.15);
    lampLight.castShadow = true;
    scene.add(lampLight);

    tvBackLight = new THREE.PointLight(0xdbeafe, 2.2, 4.5, 1.8);
    tvBackLight.position.set(0, 1.58, -0.45);
    scene.add(tvBackLight);
  }

  function applyLightingTheme() {
    if (!scene || !hemiLight || !ceilingSpot || !tvBackLight) return;
    if (isDaylight) {
      scene.background = new THREE.Color(0x2d3239);
      scene.fog.color = new THREE.Color(0x2d3239);
      hemiLight.intensity = 1.25;
      ceilingSpot.intensity = 42;
      tvBackLight.intensity = 1.5;
    } else {
      scene.background = new THREE.Color(0x121417);
      scene.fog.color = new THREE.Color(0x121417);
      hemiLight.intensity = 0.58;
      ceilingSpot.intensity = 24;
      tvBackLight.intensity = 2.4;
    }
    if (lampLight && lampShadeMat) {
      lampLight.intensity = lampOn ? 6.5 : 0;
      lampShadeMat.emissiveIntensity = lampOn ? 0.85 : 0.05;
    }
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.textContent = "";
    container.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x121417);
    scene.fog = new THREE.Fog(0x121417, 7, 16);

    camera = new THREE.PerspectiveCamera(curFov, container.clientWidth / container.clientHeight, 0.1, 30);
    raycaster = new THREE.Raycaster();
    pointerNDC = new THREE.Vector2();

    setupLighting();
    buildRoomGeometry();
    applyLightingTheme();

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", (e) => {
      isDragging = true;
      dragMoved = false;
      prevPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("pointerup", (e) => {
      if (isDragging && !dragMoved && active) {
        handleRoomClick(e);
      }
      isDragging = false;
    });
    window.addEventListener("pointermove", (e) => {
      if (!isDragging || !active) return;
      const dx = e.clientX - prevPtr.x;
      const dy = e.clientY - prevPtr.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;
      prevPtr = { x: e.clientX, y: e.clientY };
      orbitYaw = Math.max(-1.05, Math.min(1.05, orbitYaw - dx * 0.004));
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

  function handleRoomClick(e) {
    if (!raycaster || !camera || !scene || !renderer) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(scene.children, false);
    for (const hit of hits) {
      const kind = hit.object.userData.interactive;
      if (kind === "lamp") {
        lampOn = !lampOn;
        applyLightingTheme();
        break;
      }
      if (kind === "tv") {
        setCameraPreset("closeup");
        break;
      }
    }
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
    requestAnimationFrame(animate);
    if (!active || !renderer || !scene || !camera) return;

    const lerp = 0.075;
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

    camera.position.set(curPos.x + orbitYaw * 1.5, curPos.y + orbitPitch * 0.9, curPos.z);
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

  function toggleLighting() {
    isDaylight = !isDaylight;
    applyLightingTheme();
    return isDaylight;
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
    toggleLighting,
    zoomBy,
    setEnabled,
    drawIdleScreen,
    drawPhotoOnScreen,
  };
})(window);
