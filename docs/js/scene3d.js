/* LumenWall 3D Cutaway House Interior with GLSL Day/Night Sky & Smooth Lighting (inspired by taro710/threejs-my-house-interior) */
(function (global) {
  "use strict";

  const PRESETS = {
    house:  { pos: [5.2, 4.2, 5.6],    target: [0, 1.3, 0.4],   fov: 42 },
    room:   { pos: [2.9, 2.0, 4.4],    target: [0, 1.35, 0.1],  fov: 45 },
    front:  { pos: [0, 1.56, 3.7],     target: [0, 1.54, -0.2], fov: 42 },
    sofa:   { pos: [-0.55, 1.52, 2.7], target: [0, 1.54, -0.2], fov: 44 },
    cinema: { pos: [0, 1.58, 2.25],    target: [0, 1.56, -0.2], fov: 36 },
  };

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
    renderer.toneMappingExposure = 1.12;
    container.textContent = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090e);

    let curFov = 45;
    let tgtFov = 45;
    const camera = new THREE.PerspectiveCamera(curFov, (container.clientWidth || 1280) / (container.clientHeight || 720), 0.1, 40);

    // Day/Night Sky Dome + Window Backdrop (GLSL Shader)
    const skyUniforms = { uNight: { value: 1.0 }, uTime: { value: 0 } };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uNight;
        uniform float uTime;
        varying vec3 vPos;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          float h = clamp((vPos.y + 2.0) / 14.0, 0.0, 1.0);
          vec3 dayCol = mix(vec3(0.78, 0.89, 0.98), vec3(0.24, 0.52, 0.92), h);
          vec3 nightCol = mix(vec3(0.03, 0.04, 0.08), vec3(0.06, 0.11, 0.24), h);
          vec3 col = mix(dayCol, nightCol, uNight);
          vec2 starUv = floor(vPos.xy * 18.0);
          float s = step(0.992, hash(starUv)) * uNight * smoothstep(0.15, 0.6, h);
          col += vec3(0.85, 0.93, 1.0) * s * (0.6 + 0.4 * sin(uTime * 2.0 + starUv.x));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), skyMat));

    // Proper Day & Night Lighting Rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.65);
    scene.add(hemi);

    const sunMoonLight = new THREE.DirectionalLight(0x93c5fd, 1.1);
    sunMoonLight.position.set(7.5, 5.2, 2.5);
    sunMoonLight.castShadow = true;
    sunMoonLight.shadow.mapSize.set(1024, 1024);
    sunMoonLight.shadow.camera.near = 1;
    sunMoonLight.shadow.camera.far = 20;
    sunMoonLight.shadow.bias = -0.0006;
    scene.add(sunMoonLight);

    const lampLight = new THREE.PointLight(0xffb563, 7.0, 8, 1.5);
    lampLight.position.set(-2.35, 1.85, 0.15);
    lampLight.castShadow = true;
    scene.add(lampLight);

    const tvGlow = new THREE.PointLight(0x2563eb, 3.0, 5.5, 1.6);
    tvGlow.position.set(0, 1.58, -0.45);
    scene.add(tvGlow);

    // Cutaway House Floor Platform (thick architectural slab)
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.72 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 6.4), floorMat);
    floor.position.set(0, -0.11, 1.6);
    floor.receiveShadow = true;
    scene.add(floor);

    // Back Wall (TV Wall) + Right Wall (Window Wall) in cutaway diorama style
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e2330, roughness: 0.88 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 0.18), wallMat);
    backWall.position.set(0, 1.8, -1.51);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    scene.add(backWall);

    // Wood slat panel behind TV
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x4b3628, roughness: 0.78 });
    for (let x = -1.9; x <= 1.9; x += 0.14) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.2, 0.04), slatMat);
      slat.position.set(x, 1.75, -1.4);
      scene.add(slat);
    }

    // Right Wall with Real Window Cutout (top, bottom, left, right segments)
    const rwBottom = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 6.4), wallMat);
    rwBottom.position.set(3.51, 0.5, 1.6);
    rwBottom.receiveShadow = true;
    scene.add(rwBottom);
    const rwTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.7, 6.4), wallMat);
    rwTop.position.set(3.51, 3.25, 1.6);
    scene.add(rwTop);
    const rwBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 1.8), wallMat);
    rwBack.position.set(3.51, 1.95, -0.7);
    scene.add(rwBack);
    const rwFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 2.2), wallMat);
    rwFront.position.set(3.51, 1.95, 3.7);
    scene.add(rwFront);

    // Window Frame + Glass
    const winFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 });
    const winGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.9),
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.16, roughness: 0.05 })
    );
    winGlass.rotation.y = -Math.PI / 2;
    winGlass.position.set(3.51, 1.95, 1.4);
    scene.add(winGlass);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 0.06), winFrameMat);
    mullion.position.set(3.51, 1.95, 1.4);
    scene.add(mullion);

    // Woven Rug
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.02, 3.0),
      new THREE.MeshStandardMaterial({ color: 0x242b3d, roughness: 0.95 })
    );
    rug.position.set(0, 0.01, 1.6);
    rug.receiveShadow = true;
    scene.add(rug);

    // Walnut Media Console + Soundbar
    const consoleBody = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.46, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x423126, roughness: 0.65 })
    );
    consoleBody.position.set(0, 0.35, -1.05);
    consoleBody.castShadow = true;
    consoleBody.receiveShadow = true;
    scene.add(consoleBody);

    // 4K Smart TV Bezel + Screen
    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(3.26, 1.86, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.3, metalness: 0.7 })
    );
    bezel.position.set(0, 1.62, -1.25);
    bezel.castShadow = true;
    scene.add(bezel);

    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 1.75), new THREE.MeshBasicMaterial({ map: tex }));
    screen.position.set(0, 1.62, -1.21);
    screen.userData.interactive = "tv";
    scene.add(screen);

    // Sofa + Cushions + Coffee Table
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
    const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.38, 0.95), sofaMat);
    sofaBase.position.set(0, 0.24, 2.85);
    sofaBase.castShadow = true;
    sofaBase.receiveShadow = true;
    scene.add(sofaBase);
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.52, 0.22), sofaMat);
    sofaBack.position.set(0, 0.62, 3.22);
    sofaBack.castShadow = true;
    scene.add(sofaBack);

    const coffeeTable = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.07, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x4f3a2c, roughness: 0.55 })
    );
    coffeeTable.position.set(0, 0.38, 1.35);
    coffeeTable.castShadow = true;
    scene.add(coffeeTable);

    // Interactive Floor Lamp
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.75, roughness: 0.3 });
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.85, 12), brassMat);
    lampPole.position.set(-2.35, 0.94, -0.8);
    scene.add(lampPole);
    const lampShadeMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xffb35c,
      emissiveIntensity: 0.85,
      roughness: 0.85,
    });
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.36, 24, 1, true), lampShadeMat);
    lampShade.position.set(-2.35, 1.92, -0.8);
    lampShade.userData.interactive = "lamp";
    scene.add(lampShade);

    // Potted Plant
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.38, 20),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 })
    );
    pot.position.set(2.4, 0.19, -0.95);
    scene.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e6f40, roughness: 0.68 });
    [[0, 0.55, 0, 0.28], [-0.14, 0.68, 0.08, 0.22], [0.15, 0.72, -0.06, 0.21]].forEach(([lx, ly, lz, r]) => {
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), leafMat);
      leaf.position.set(2.4 + lx, ly, -0.95 + lz);
      leaf.castShadow = true;
      scene.add(leaf);
    });

    let cutProgress = 1;
    let isDaylight = false;
    let tgtNight = 1.0;
    let curNight = 1.0;
    let lampOn = true;
    let curPos = { x: 2.9, y: 2.0, z: 4.4 };
    let tgtPos = { x: 2.9, y: 2.0, z: 4.4 };
    let curLook = { x: 0, y: 1.35, z: 0.1 };
    let tgtLook = { x: 0, y: 1.35, z: 0.1 };
    let orbitYaw = 0;
    let orbitPitch = 0;
    let dragging = false;
    let dragMoved = false;
    let prevPtr = { x: 0, y: 0 };
    let active = true;
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();

    function updateEnvironmentLighting() {
      skyUniforms.uNight.value = curNight;
      const day = 1.0 - curNight;
      hemi.intensity = 0.55 + day * 0.85;
      sunMoonLight.intensity = 1.1 + day * 2.1;
      sunMoonLight.color.setRGB(0.58 + day * 0.42, 0.77 + day * 0.21, 0.99 - day * 0.08);
      tvGlow.intensity = 3.2 - day * 1.8;
      lampLight.intensity = lampOn ? (7.0 - day * 4.0) : 0;
      lampShadeMat.emissiveIntensity = lampOn ? (0.85 - day * 0.55) : 0.05;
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
          if (h.object.userData.interactive === "lamp") { lampOn = !lampOn; updateEnvironmentLighting(); break; }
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
      skyUniforms.uTime.value += 0.016;
      if (Math.abs(tgtNight - curNight) > 0.005) {
        curNight += (tgtNight - curNight) * 0.06;
        updateEnvironmentLighting();
      }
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

    updateEnvironmentLighting();
    drawIdle("");
    animate();

    return {
      drawIdle,
      drawSlide,
      setCamera,
      zoomBy,
      toggleLighting() {
        isDaylight = !isDaylight;
        tgtNight = isDaylight ? 0.0 : 1.0;
        return isDaylight;
      },
      setEnabled(v) { active = v; if (v) resize(); },
    };
  }

  global.PhotoWall3D = { initDisplayTvScene };
})(window);
