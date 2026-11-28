/* Unified Three.js 3D Environment for LumenWall (60% Alabaster #F6F4EF, 30% Obsidian #15161A, 10% Cobalt #2440D6) */
(function (global) {
  "use strict";

  const PRESETS = {
    house:  { pos: [5.4, 3.0, 8.2],    target: [0, 1.45, 0.8],  fov: 46 },
    room:   { pos: [2.8, 1.9, 4.5],    target: [0, 1.35, 0.2],  fov: 46 },
    front:  { pos: [0, 1.56, 3.8],     target: [0, 1.54, -0.2], fov: 42 },
    sofa:   { pos: [-0.55, 1.52, 2.7], target: [0, 1.54, -0.2], fov: 44 },
    cinema: { pos: [0, 1.58, 2.3],     target: [0, 1.56, -0.2], fov: 36 },
    wide:   { pos: [-3.0, 2.2, 5.1],   target: [0, 1.35, 0.1],  fov: 50 },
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
    const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 30);
    camera.position.set(0, 0, 7.2);

    scene.add(new THREE.AmbientLight(0xf6f4ef, 0.95));
    const cobaltKey = new THREE.DirectionalLight(0x2440d6, 1.2);
    cobaltKey.position.set(4, 5, 5);
    scene.add(cobaltKey);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.5, metalness: 0.25 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.85 });
    const cobaltMat = new THREE.MeshStandardMaterial({ color: 0x2440d6, roughness: 0.35, metalness: 0.25 });

    const items = [];
    const specs = [
      [-3.8, 1.65, -1.6, 1.15, 1.45, false],
      [3.8, -0.95, -2.0, 1.35, 1.0, true],
      [-3.9, -1.85, -2.4, 0.95, 1.15, true],
      [3.6, 1.9, -2.1, 1.05, 1.35, false],
    ];
    specs.forEach(([x, y, z, w, h, useCobalt], idx) => {
      const grp = new THREE.Group();
      const border = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), useCobalt ? cobaltMat : frameMat);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, h * 0.82, 0.075), paperMat);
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

  function makeWoodTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#2b211a";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = y % 128 === 0 ? "#31251d" : "#251c16";
      ctx.fillRect(0, y, 512, 62);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(0, y + 62, 512, 2);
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
    ctx.strokeStyle = "rgba(36, 64, 214, 0.35)";
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 228, 228);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.textContent = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x15161a);
    scene.fog = new THREE.Fog(0x15161a, 7, 16);

    let curFov = 46;
    let tgtFov = 46;
    const camera = new THREE.PerspectiveCamera(curFov, (container.clientWidth || 1280) / (container.clientHeight || 720), 0.1, 30);

    const hemi = new THREE.HemisphereLight(0xf6f4ef, 0x15161a, 0.65);
    scene.add(hemi);

    const spot = new THREE.SpotLight(0xfff5e4, 28, 14, Math.PI / 3.2, 0.55, 1.5);
    spot.position.set(0.8, 3.95, 2.3);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.bias = -0.0005;
    scene.add(spot);

    const lampLight = new THREE.PointLight(0xffb563, 6.2, 8, 1.6);
    lampLight.position.set(-2.45, 1.85, 0.15);
    lampLight.castShadow = true;
    scene.add(lampLight);

    const cobaltBackLight = new THREE.PointLight(0x2563eb, 3.2, 5.5, 1.6);
    cobaltBackLight.position.set(0, 1.58, -0.45);
    scene.add(cobaltBackLight);

    // Custom GLSL Wall-Wash Halo Shader behind the Smart TV (inspired by taro710/threejs-my-house-interior)
    const haloUniforms = { uTime: { value: 0 } };
    const haloMat = new THREE.ShaderMaterial({
      uniforms: haloUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float d = distance(vUv, vec2(0.5, 0.5));
          float pulse = 0.85 + 0.15 * sin(uTime * 1.4);
          float alpha = smoothstep(0.52, 0.08, d) * 0.42 * pulse;
          vec3 col = mix(vec3(0.145, 0.388, 0.922), vec3(0.220, 0.741, 0.973), 1.0 - d * 1.6);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const haloPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.9), haloMat);
    haloPlane.position.set(0, 1.58, -0.49);
    scene.add(haloPlane);

    // Full Home Room: wood floor, ceiling, 3 walls, wood slats, rug, sofa, coffee table, console, lamp, plant, 4K TV
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.68 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.95 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = 4.1;
    scene.add(ceiling);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x26282e, roughness: 0.92 });
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x202227, roughness: 0.94 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.1), wallMat);
    backWall.position.set(0, 2.05, -0.55);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.1), sideMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-4.6, 2.05, 4.45);
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.1), sideMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(4.6, 2.05, 4.45);
    scene.add(rightWall);

    const slatMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.78 });
    for (let x = -1.95; x <= 1.95; x += 0.13) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.6, 0.03), slatMat);
      slat.position.set(x, 1.85, -0.53);
      scene.add(slat);
    }

    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.015, 3.2),
      new THREE.MeshStandardMaterial({ map: makeRugTexture(), roughness: 0.95 })
    );
    rug.position.set(0, 0.008, 2.15);
    rug.receiveShadow = true;
    scene.add(rug);

    const consoleBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.46, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x423126, roughness: 0.65 })
    );
    consoleBody.position.set(0, 0.35, -0.15);
    consoleBody.castShadow = true;
    consoleBody.receiveShadow = true;
    scene.add(consoleBody);

    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(3.26, 1.86, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.3, metalness: 0.7 })
    );
    bezel.position.set(0, 1.58, -0.34);
    bezel.castShadow = true;
    scene.add(bezel);

    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 1.75), new THREE.MeshBasicMaterial({ map: tex }));
    screen.position.set(0, 1.58, -0.3);
    screen.userData.interactive = "tv";
    scene.add(screen);

    // Sofa + Coffee Table
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x4b525c, roughness: 0.88 });
    const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.36, 0.95), sofaMat);
    sofaBase.position.set(0, 0.24, 3.25);
    sofaBase.castShadow = true;
    scene.add(sofaBase);
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.52, 0.22), sofaMat);
    sofaBack.position.set(0, 0.62, 3.62);
    scene.add(sofaBack);

    const coffeeTable = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.06, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x4f3a2c, roughness: 0.55 })
    );
    coffeeTable.position.set(0, 0.38, 1.85);
    coffeeTable.castShadow = true;
    scene.add(coffeeTable);

    // Interactive Floor Lamp
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.75, roughness: 0.3 });
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.85, 12), brassMat);
    lampPole.position.set(-2.45, 0.94, 0.15);
    scene.add(lampPole);
    const lampShadeMat = new THREE.MeshStandardMaterial({
      color: 0xf6f4ef,
      emissive: 0xffb35c,
      emissiveIntensity: 0.85,
      roughness: 0.85,
    });
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.36, 24, 1, true), lampShadeMat);
    lampShade.position.set(-2.45, 1.92, 0.15);
    lampShade.userData.interactive = "lamp";
    scene.add(lampShade);

    // Potted Plant
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.38, 20),
      new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.75 })
    );
    pot.position.set(2.35, 0.19, 0.05);
    scene.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x355e3b, roughness: 0.7 });
    [[0, 0.55, 0, 0.28], [-0.14, 0.68, 0.08, 0.22], [0.15, 0.72, -0.06, 0.21]].forEach(([lx, ly, lz, r]) => {
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), leafMat);
      leaf.position.set(2.35 + lx, ly, 0.05 + lz);
      scene.add(leaf);
    });

    // Full House Exterior Shell (Front Entry Porch, Glass Facade, Pitched Roof, Lawn & Pathway)
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: 0x0f1b16, roughness: 0.95 })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, -0.02, 2.5);
    scene.add(lawn);

    const pathway = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.03, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    pathway.position.set(0, 0.0, 6.8);
    scene.add(pathway);

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.25 });
    const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 6.4), roofMat);
    roofLeft.rotation.z = 0.34;
    roofLeft.position.set(-2.35, 4.9, 1.7);
    scene.add(roofLeft);

    const roofRight = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.18, 6.4), roofMat);
    roofRight.rotation.z = -0.34;
    roofRight.position.set(2.35, 4.9, 1.7);
    scene.add(roofRight);

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      roughness: 0.1,
      metalness: 0.4,
    });
    const frontGlassLeft = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.8, 0.06), glassMat);
    frontGlassLeft.position.set(-2.9, 1.9, 4.45);
    scene.add(frontGlassLeft);

    const frontGlassRight = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.8, 0.06), glassMat);
    frontGlassRight.position.set(2.9, 1.9, 4.45);
    scene.add(frontGlassRight);

    const porchLight = new THREE.PointLight(0x38bdf8, 2.8, 7);
    porchLight.position.set(0, 3.3, 4.8);
    scene.add(porchLight);

    let cutProgress = 1;
    let isDaylight = false;
    let lampOn = true;
    let curPos = { x: 2.75, y: 1.82, z: 4.35 };
    let tgtPos = { x: 2.75, y: 1.82, z: 4.35 };
    let curLook = { x: 0, y: 1.45, z: -0.2 };
    let tgtLook = { x: 0, y: 1.45, z: -0.2 };
    let orbitYaw = 0;
    let orbitPitch = 0;
    let dragging = false;
    let dragMoved = false;
    let prevPtr = { x: 0, y: 0 };
    let active = true;
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();

    function applyLights() {
      scene.background.setHex(isDaylight ? 0x162033 : 0x07090e);
      scene.fog.color.setHex(isDaylight ? 0x162033 : 0x07090e);
      hemi.intensity = isDaylight ? 1.25 : 0.62;
      spot.intensity = isDaylight ? 40 : 26;
      cobaltBackLight.intensity = isDaylight ? 2.2 : 3.4;
      lampLight.intensity = lampOn ? 6.2 : 0;
      lampShadeMat.emissiveIntensity = lampOn ? 0.85 : 0.05;
    }

    function drawIdle(urlText) {
      ctx.fillStyle = "#07090e";
      ctx.fillRect(0, 0, 1280, 720);
      ctx.strokeStyle = "#2563eb";
      ctx.lineWidth = 6;
      ctx.strokeRect(48, 48, 1184, 624);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "600 52px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("LumenWall · Home Smart TV", 640, 330);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "400 24px sans-serif";
      ctx.fillText(urlText ? `Open ${urlText} to add photos` : "Waiting for the first photo…", 640, 390);
      tex.needsUpdate = true;
    }

    function drawSlide(imgEl, caption) {
      if (!imgEl || !imgEl.naturalWidth) return;
      ctx.fillStyle = "#05070b";
      ctx.fillRect(0, 0, 1280, 720);
      const pad = 24;
      const scale = Math.min((1280 - pad * 2) / imgEl.naturalWidth, (720 - pad * 2) / imgEl.naturalHeight);
      const dw = imgEl.naturalWidth * scale;
      const dh = imgEl.naturalHeight * scale;
      ctx.drawImage(imgEl, (1280 - dw) / 2, (720 - dh) / 2, dw, dh);
      if (caption) {
        ctx.fillStyle = "rgba(7,9,14,0.85)";
        ctx.fillRect(pad + 12, 720 - pad - 54, Math.min(460, 48 + caption.length * 14), 42);
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(pad + 12, 720 - pad - 54, 6, 42);
        ctx.fillStyle = "#f8fafc";
        ctx.font = "600 22px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(caption, pad + 30, 720 - pad - 25);
      }
      tex.needsUpdate = true;
      cutProgress = 0; // fast edited-video zoom-punch cut
    }

    function setCamera(name) {
      const p = PRESETS[name] || PRESETS.room;
      tgtPos = { x: p.pos[0], y: p.pos[1], z: p.pos[2] };
      tgtLook = { x: p.target[0], y: p.target[1], z: p.target[2] };
      tgtFov = p.fov;
      orbitYaw = 0;
      orbitPitch = 0;
    }

    function zoomBy(delta) { tgtFov = Math.max(24, Math.min(65, tgtFov + delta)); }

    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", (e) => {
      dragging = true;
      dragMoved = false;
      prevPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener("pointerup", (e) => {
      if (dragging && !dragMoved && active) {
        const rect = dom.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObjects(scene.children, false);
        for (const h of hits) {
          if (h.object.userData.interactive === "lamp") { lampOn = !lampOn; applyLights(); break; }
          if (h.object.userData.interactive === "tv") { setCamera("cinema"); break; }
        }
      }
      dragging = false;
    });
    window.addEventListener("pointermove", (e) => {
      if (!dragging || !active) return;
      const dx = e.clientX - prevPtr.x;
      const dy = e.clientY - prevPtr.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;
      prevPtr = { x: e.clientX, y: e.clientY };
      orbitYaw = Math.max(-1.0, Math.min(1.0, orbitYaw - dx * 0.004));
      orbitPitch = Math.max(-0.35, Math.min(0.45, orbitPitch + dy * 0.003));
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
      haloUniforms.uTime.value += 0.016;
      if (cutProgress < 1) cutProgress = Math.min(1, cutProgress + 0.085);
      const punch = (1 - cutProgress) * 0.25;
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
      camera.position.set(curPos.x + orbitYaw * 1.4, curPos.y + orbitPitch * 0.85, curPos.z - punch);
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
      toggleLighting() { isDaylight = !isDaylight; applyLights(); return isDaylight; },
      setEnabled(v) { active = v; if (v) resize(); },
    };
  }

  global.PhotoWall3D = { initAmbientScrollScene, initDisplayTvScene };
})(window);
