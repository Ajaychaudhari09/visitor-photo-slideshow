/* LumenWall 3D Bungalow — Realistic Interactive House
   Inspired by taro710/threejs-my-house-interior
   Three.js r160 · GLSL Shaders · Day/Sunset/Night · Interior + Exterior */
(function (global) {
  "use strict";

  /* ───── Camera Presets ───── */
  const PRESETS = {
    house:    { pos: [18, 12, 18],    target: [0, 2, 0],     fov: 42 },
    room:     { pos: [2.5, 2.7, 5],   target: [0, 2.35, 0],  fov: 48 },
    front:    { pos: [0, 4, 14],      target: [0, 3, 0],     fov: 40 },
    sofa:     { pos: [1.5, 2.5, 4.5], target: [0, 2.45, -1], fov: 50 },
    cinema:   { pos: [0, 2.55, 3.8],  target: [0, 2.5, -1],  fov: 38 },
    garden:   { pos: [14, 6, -6],     target: [0, 1, 0],     fov: 45 },
    balcony:  { pos: [-4, 7.5, 8],    target: [0, 6.5, 0],   fov: 42 },
    interior: { pos: [3, 3.2, 2],     target: [-2, 2.8, -2], fov: 52 },
  };

  /* ───── Color Palette ───── */
  const C = {
    wallExt: 0xf5f0eb,     // warm white exterior
    wallInt: 0xf0ece6,     // interior walls
    concrete: 0xbcb5aa,    // concrete/porch
    roof: 0x3a3a3a,        // dark slate roof
    wood: 0x8b6914,        // warm wood
    woodDark: 0x5c4a1e,    // dark wood trim
    glass: 0x87ceeb,       // glass tint
    metal: 0x888888,       // metal elements
    floor: 0xd4a574,       // wooden floor
    tile: 0xe8e0d4,        // tile floor
    grass: 0x4a8c3f,       // lawn
    driveway: 0x9e9589,    // paving
    soil: 0x6b5b3e,        // soil/planters
    door: 0x654321,        // main door
    sofa: 0x4a5568,        // sofa color
    kitchen: 0xf5f0eb,     // kitchen cabinets
    bed: 0xdcd0c0,         // bedding
    sky: 0x87ceeb,         // day sky
  };

  function initDisplayTvScene(container) {
    if (typeof global.THREE === "undefined" || !container) return null;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch { return null; }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.textContent = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    let curFov = 42, tgtFov = 42;
    const camera = new THREE.PerspectiveCamera(curFov,
      (container.clientWidth || 1280) / (container.clientHeight || 720), 0.1, 200);

    /* ════════════════════════════════════════════
       GLSL SKY DOME — Day / Sunset / Night
       ════════════════════════════════════════════ */
    const skyUniforms = {
      uMode: { value: 0.0 },   // 0=day, 0.5=sunset, 1=night
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.3, 0.8).normalize() },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uMode;
        uniform float uTime;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = max(dir.y, 0.0);

          // Day gradient
          vec3 dayLow = vec3(0.65, 0.82, 0.96);
          vec3 dayHigh = vec3(0.25, 0.52, 0.88);
          vec3 day = mix(dayLow, dayHigh, pow(h, 0.6));

          // Sun disc (day)
          float sunDot = max(dot(dir, uSunDir), 0.0);
          day += vec3(1.0, 0.95, 0.8) * pow(sunDot, 256.0) * 2.0;
          day += vec3(1.0, 0.8, 0.5) * pow(sunDot, 32.0) * 0.3;

          // Sunset gradient
          vec3 sunsetLow = vec3(0.95, 0.45, 0.2);
          vec3 sunsetMid = vec3(0.85, 0.55, 0.65);
          vec3 sunsetHigh = vec3(0.25, 0.22, 0.52);
          vec3 sunset = h < 0.3 ? mix(sunsetLow, sunsetMid, h / 0.3)
                                : mix(sunsetMid, sunsetHigh, (h - 0.3) / 0.7);
          float sunsetSun = pow(max(dot(dir, normalize(vec3(0.8, 0.1, 0.5))), 0.0), 64.0);
          sunset += vec3(1.0, 0.6, 0.2) * sunsetSun * 1.5;

          // Night gradient
          vec3 nightLow = vec3(0.03, 0.04, 0.08);
          vec3 nightHigh = vec3(0.06, 0.09, 0.22);
          vec3 night = mix(nightLow, nightHigh, pow(h, 0.4));

          // Stars
          vec2 starUv = floor(dir.xz * 40.0 + dir.y * 60.0);
          float star = step(0.993, hash(starUv)) * smoothstep(0.1, 0.4, h);
          float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + hash(starUv) * 6.28);
          night += vec3(0.9, 0.95, 1.0) * star * twinkle;

          // Moon
          vec3 moonDir = normalize(vec3(-0.4, 0.6, -0.5));
          float moonDot = max(dot(dir, moonDir), 0.0);
          night += vec3(0.7, 0.75, 0.85) * pow(moonDot, 400.0) * 1.2;
          night += vec3(0.3, 0.35, 0.45) * pow(moonDot, 20.0) * 0.15;

          // Blend based on mode
          vec3 col;
          if (uMode < 0.5) {
            col = mix(day, sunset, uMode * 2.0);
          } else {
            col = mix(sunset, night, (uMode - 0.5) * 2.0);
          }

          // Horizon haze
          float haze = exp(-h * 4.0) * 0.15;
          vec3 hazeCol = uMode < 0.5 ? vec3(0.9, 0.85, 0.8) : vec3(0.1, 0.1, 0.15);
          col = mix(col, hazeCol, haze);

          // Ground plane fade
          if (dir.y < 0.0) {
            col = mix(col, vec3(0.15, 0.18, 0.12), smoothstep(0.0, -0.3, dir.y));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(80, 32, 20), skyMat));

    /* ════════════════════════════════════════════
       LIGHTING RIG — Day / Sunset / Night
       ════════════════════════════════════════════ */
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3d5a1e, 0.6);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5e6, 2.0);
    sun.position.set(15, 20, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -25;
    sun.shadow.camera.right = 25;
    sun.shadow.camera.top = 25;
    sun.shadow.camera.bottom = -25;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 50;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    const fillLight = new THREE.DirectionalLight(0xc8d8f0, 0.4);
    fillLight.position.set(-10, 8, -5);
    scene.add(fillLight);

    // Interior ambient
    const intAmbient = new THREE.PointLight(0xfff0d6, 1.5, 15, 1.5);
    intAmbient.position.set(0, 4, 1);
    scene.add(intAmbient);

    // TV glow
    const tvGlow = new THREE.PointLight(0x2563eb, 2.5, 8, 1.5);
    tvGlow.position.set(0, 2.55, -2.3);
    scene.add(tvGlow);

    // Porch light
    const porchLight = new THREE.PointLight(0xffcc66, 1.0, 10, 1.5);
    porchLight.position.set(0, 4.5, 8);
    scene.add(porchLight);

    // Floor lamp light
    const floorLampLight = new THREE.PointLight(0xffb563, 3.0, 8, 1.5);
    floorLampLight.position.set(-4.5, 3.5, 1);
    floorLampLight.castShadow = true;
    scene.add(floorLampLight);

    let lampOn = true;
    let lightMode = 0; // 0=day, 1=sunset, 2=night
    let curMode = 0.0;
    let tgtMode = 0.0;

    function updateLighting() {
      const m = curMode;
      skyUniforms.uMode.value = m;

      // Sun intensity & color
      const dayFactor = 1.0 - m;
      const nightFactor = Math.max(0, (m - 0.5) * 2);
      const sunsetFactor = m < 0.5 ? m * 2 : (1 - m) * 2;

      sun.intensity = 2.0 * dayFactor + 1.5 * sunsetFactor + 0.1 * nightFactor;
      sun.color.setRGB(
        1.0 * dayFactor + 1.0 * sunsetFactor + 0.2 * nightFactor,
        0.96 * dayFactor + 0.6 * sunsetFactor + 0.22 * nightFactor,
        0.9 * dayFactor + 0.3 * sunsetFactor + 0.35 * nightFactor
      );

      hemi.intensity = 0.6 * dayFactor + 0.4 * sunsetFactor + 0.15 * nightFactor;
      fillLight.intensity = 0.4 * dayFactor + 0.3 * sunsetFactor + 0.05 * nightFactor;

      // Interior lights brighten at night
      const intMul = 0.3 + nightFactor * 1.2 + sunsetFactor * 0.5;
      intAmbient.intensity = 1.5 * intMul;
      tvGlow.intensity = 2.5 + nightFactor * 2.0;
      porchLight.intensity = nightFactor * 2.5 + sunsetFactor * 1.0;
      floorLampLight.intensity = lampOn ? (3.0 * intMul) : 0;

      renderer.toneMappingExposure = 1.1 - nightFactor * 0.3 + sunsetFactor * 0.15;
    }

    /* ════════════════════════════════════════════
       MATERIALS
       ════════════════════════════════════════════ */
    const mat = {
      wallExt: new THREE.MeshStandardMaterial({ color: C.wallExt, roughness: 0.85 }),
      wallInt: new THREE.MeshStandardMaterial({ color: C.wallInt, roughness: 0.9 }),
      concrete: new THREE.MeshStandardMaterial({ color: C.concrete, roughness: 0.75 }),
      roof: new THREE.MeshStandardMaterial({ color: C.roof, roughness: 0.6, metalness: 0.1 }),
      wood: new THREE.MeshStandardMaterial({ color: C.wood, roughness: 0.65 }),
      woodDark: new THREE.MeshStandardMaterial({ color: C.woodDark, roughness: 0.6 }),
      glass: new THREE.MeshPhysicalMaterial({
        color: C.glass, transparent: true, opacity: 0.2,
        roughness: 0.05, metalness: 0.0, transmission: 0.7,
        thickness: 0.1, clearcoat: 1.0,
      }),
      metal: new THREE.MeshStandardMaterial({ color: C.metal, metalness: 0.8, roughness: 0.3 }),
      floor: new THREE.MeshStandardMaterial({ color: C.floor, roughness: 0.7 }),
      tile: new THREE.MeshStandardMaterial({ color: C.tile, roughness: 0.6 }),
      door: new THREE.MeshStandardMaterial({ color: C.door, roughness: 0.55 }),
      sofa: new THREE.MeshStandardMaterial({ color: C.sofa, roughness: 0.88 }),
      kitchen: new THREE.MeshStandardMaterial({ color: C.kitchen, roughness: 0.5, metalness: 0.05 }),
      bed: new THREE.MeshStandardMaterial({ color: C.bed, roughness: 0.9 }),
      grass: new THREE.MeshStandardMaterial({ color: C.grass, roughness: 0.95 }),
      driveway: new THREE.MeshStandardMaterial({ color: C.driveway, roughness: 0.8 }),
      soil: new THREE.MeshStandardMaterial({ color: C.soil, roughness: 0.9 }),
      railing: new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.7, roughness: 0.3 }),
      tvBezel: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3, metalness: 0.6 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 0.75, roughness: 0.3 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x3a7a2e, roughness: 0.75 }),
      leafDark: new THREE.MeshStandardMaterial({ color: 0x2a5a1e, roughness: 0.8 }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x5a4530, roughness: 0.9 }),
      fence: new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.5, roughness: 0.4 }),
      cushion: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.85 }),
      lampShade: new THREE.MeshStandardMaterial({
        color: 0xf8fafc, emissive: 0xffb35c, emissiveIntensity: 0.7, roughness: 0.85
      }),
    };

    // Shadow helpers
    function addMesh(geo, material, pos, castS, recS) {
      const m = new THREE.Mesh(geo, material);
      m.position.set(pos[0], pos[1], pos[2]);
      if (castS) m.castShadow = true;
      if (recS) m.receiveShadow = true;
      scene.add(m);
      return m;
    }

    /* ════════════════════════════════════════════
       GROUND & LANDSCAPE
       ════════════════════════════════════════════ */

    // GLSL Grass ground plane
    const grassUniforms = {
      uTime: { value: 0 },
      uMode: skyUniforms.uMode,
    };
    const grassMat = new THREE.ShaderMaterial({
      uniforms: grassUniforms,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uMode;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                     mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
        }

        void main() {
          float n = noise(vWorldPos.xz * 3.0 + uTime * 0.1);
          float n2 = noise(vWorldPos.xz * 8.0);

          vec3 dayGrass = mix(vec3(0.28, 0.55, 0.22), vec3(0.35, 0.65, 0.3), n);
          dayGrass += (n2 - 0.5) * 0.08;

          vec3 sunsetGrass = mix(vec3(0.35, 0.4, 0.15), vec3(0.45, 0.35, 0.2), n);
          vec3 nightGrass = mix(vec3(0.05, 0.1, 0.06), vec3(0.08, 0.14, 0.08), n);

          vec3 col;
          if (uMode < 0.5) col = mix(dayGrass, sunsetGrass, uMode * 2.0);
          else col = mix(sunsetGrass, nightGrass, (uMode - 0.5) * 2.0);

          // Subtle blade pattern
          float blades = sin(vWorldPos.x * 25.0 + n * 3.0) * sin(vWorldPos.z * 30.0 + n * 2.0);
          col += blades * 0.015;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const groundPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80, 1, 1),
      grassMat
    );
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = 0;
    groundPlane.receiveShadow = true;
    scene.add(groundPlane);

    // Driveway
    addMesh(new THREE.BoxGeometry(6, 0.08, 20), mat.driveway, [8, 0.04, 2], false, true);

    // Walkway to front door
    addMesh(new THREE.BoxGeometry(3, 0.06, 6), mat.driveway, [0, 0.03, 9.5], false, true);

    /* ════════════════════════════════════════════
       BUNGALOW — GROUND FLOOR STRUCTURE
       ════════════════════════════════════════════ */
    const W = 0.25;  // Wall thickness
    const GF_H = 3.5;  // Ground floor height
    const FF_H = 3.2;  // First floor height
    const GF_W = 14;   // House width (X)
    const GF_D = 10;   // House depth (Z)

    // Foundation / Floor Slab
    addMesh(new THREE.BoxGeometry(GF_W + 0.6, 0.4, GF_D + 0.6), mat.concrete,
      [0, 0.2, 0], false, true);

    // Ground floor interior floor
    addMesh(new THREE.BoxGeometry(GF_W - W * 2, 0.1, GF_D - W * 2), mat.floor,
      [0, 0.45, 0], false, true);

    /* --- Exterior Walls (Ground Floor) --- */
    // Back wall (Z = -GF_D/2)
    addMesh(new THREE.BoxGeometry(GF_W, GF_H, W), mat.wallExt,
      [0, 0.4 + GF_H / 2, -GF_D / 2], true, true);

    // Front wall — with opening for door and windows
    // Left section
    addMesh(new THREE.BoxGeometry(4, GF_H, W), mat.wallExt,
      [-5, 0.4 + GF_H / 2, GF_D / 2], true, true);
    // Right section
    addMesh(new THREE.BoxGeometry(4, GF_H, W), mat.wallExt,
      [5, 0.4 + GF_H / 2, GF_D / 2], true, true);
    // Above door
    addMesh(new THREE.BoxGeometry(3, 0.5, W), mat.wallExt,
      [0, 0.4 + GF_H - 0.25, GF_D / 2], true, false);
    // Door pillars
    addMesh(new THREE.BoxGeometry(0.5, GF_H - 0.5, W), mat.wallExt,
      [-1.5, 0.4 + (GF_H - 0.5) / 2, GF_D / 2], true, false);
    addMesh(new THREE.BoxGeometry(0.5, GF_H - 0.5, W), mat.wallExt,
      [1.5, 0.4 + (GF_H - 0.5) / 2, GF_D / 2], true, false);

    // Left wall (X = -GF_W/2)
    addMesh(new THREE.BoxGeometry(W, GF_H, GF_D), mat.wallExt,
      [-GF_W / 2, 0.4 + GF_H / 2, 0], true, true);

    // Right wall — with large window cutout
    // Bottom strip
    addMesh(new THREE.BoxGeometry(W, 1.0, GF_D), mat.wallExt,
      [GF_W / 2, 0.4 + 0.5, 0], true, true);
    // Top strip
    addMesh(new THREE.BoxGeometry(W, 0.8, GF_D), mat.wallExt,
      [GF_W / 2, 0.4 + GF_H - 0.4, 0], true, false);
    // Window dividers on right wall
    for (let z = -3; z <= 3; z += 3) {
      addMesh(new THREE.BoxGeometry(W + 0.02, 1.7, 0.08), mat.metal,
        [GF_W / 2, 0.4 + 1.0 + 0.85, z], false, false);
    }
    // Right wall glass panels
    for (let z = -4.5; z < 4.5; z += 3) {
      addMesh(new THREE.BoxGeometry(0.05, 1.7, 2.8), mat.glass,
        [GF_W / 2, 0.4 + 1.0 + 0.85, z + 1.5], false, false);
    }

    /* --- Interior Dividing Walls --- */
    // Kitchen/Living divider (partial wall)
    addMesh(new THREE.BoxGeometry(0.15, GF_H, 4), mat.wallInt,
      [-2, 0.4 + GF_H / 2, -1], false, false);

    /* --- First Floor Slab --- */
    addMesh(new THREE.BoxGeometry(GF_W, 0.3, GF_D), mat.concrete,
      [0, 0.4 + GF_H + 0.15, 0], true, true);

    // First floor interior
    addMesh(new THREE.BoxGeometry(GF_W - W * 2, 0.1, GF_D - W * 2), mat.floor,
      [0, 0.4 + GF_H + 0.35, 0], false, true);

    /* ════════════════════════════════════════════
       BUNGALOW — FIRST FLOOR STRUCTURE
       ════════════════════════════════════════════ */
    const ff_base = 0.4 + GF_H + 0.3;

    // Back wall (1st floor)
    addMesh(new THREE.BoxGeometry(GF_W, FF_H, W), mat.wallExt,
      [0, ff_base + FF_H / 2, -GF_D / 2], true, true);

    // Front wall (1st floor) — with balcony opening
    addMesh(new THREE.BoxGeometry(4, FF_H, W), mat.wallExt,
      [-5, ff_base + FF_H / 2, GF_D / 2], true, true);
    addMesh(new THREE.BoxGeometry(4, FF_H, W), mat.wallExt,
      [5, ff_base + FF_H / 2, GF_D / 2], true, true);
    // Above sliding door
    addMesh(new THREE.BoxGeometry(6, 0.6, W), mat.wallExt,
      [0, ff_base + FF_H - 0.3, GF_D / 2], true, false);
    // Sliding glass door
    addMesh(new THREE.BoxGeometry(5.5, FF_H - 0.6, 0.06), mat.glass,
      [0, ff_base + (FF_H - 0.6) / 2, GF_D / 2], false, false);
    // Door frame
    addMesh(new THREE.BoxGeometry(0.1, FF_H - 0.6, 0.12), mat.metal,
      [-2.75, ff_base + (FF_H - 0.6) / 2, GF_D / 2], false, false);
    addMesh(new THREE.BoxGeometry(0.1, FF_H - 0.6, 0.12), mat.metal,
      [2.75, ff_base + (FF_H - 0.6) / 2, GF_D / 2], false, false);

    // Left wall (1st floor)
    addMesh(new THREE.BoxGeometry(W, FF_H, GF_D), mat.wallExt,
      [-GF_W / 2, ff_base + FF_H / 2, 0], true, true);

    // Right wall (1st floor) — windows
    addMesh(new THREE.BoxGeometry(W, 1.0, GF_D), mat.wallExt,
      [GF_W / 2, ff_base + 0.5, 0], true, true);
    addMesh(new THREE.BoxGeometry(W, 0.8, GF_D), mat.wallExt,
      [GF_W / 2, ff_base + FF_H - 0.4, 0], true, false);
    for (let z = -3; z <= 3; z += 3) {
      addMesh(new THREE.BoxGeometry(W + 0.02, 1.4, 0.08), mat.metal,
        [GF_W / 2, ff_base + 1.0 + 0.7, z], false, false);
    }
    for (let z = -4.5; z < 4.5; z += 3) {
      addMesh(new THREE.BoxGeometry(0.05, 1.4, 2.8), mat.glass,
        [GF_W / 2, ff_base + 1.0 + 0.7, z + 1.5], false, false);
    }

    // 1st floor interior divider (bedroom/bathroom)
    addMesh(new THREE.BoxGeometry(0.15, FF_H, 4.5), mat.wallInt,
      [2, ff_base + FF_H / 2, -1.25], false, false);

    /* ════════════════════════════════════════════
       ROOF
       ════════════════════════════════════════════ */
    const roofBase = ff_base + FF_H;

    // Flat roof slab with slight overhang
    addMesh(new THREE.BoxGeometry(GF_W + 1.5, 0.35, GF_D + 1.5), mat.roof,
      [0, roofBase + 0.175, 0], true, true);

    // Parapet walls
    addMesh(new THREE.BoxGeometry(GF_W + 1.5, 0.6, 0.15), mat.wallExt,
      [0, roofBase + 0.35 + 0.3, -(GF_D + 1.5) / 2], false, false);
    addMesh(new THREE.BoxGeometry(GF_W + 1.5, 0.6, 0.15), mat.wallExt,
      [0, roofBase + 0.35 + 0.3, (GF_D + 1.5) / 2], false, false);
    addMesh(new THREE.BoxGeometry(0.15, 0.6, GF_D + 1.5), mat.wallExt,
      [-(GF_W + 1.5) / 2, roofBase + 0.35 + 0.3, 0], false, false);
    addMesh(new THREE.BoxGeometry(0.15, 0.6, GF_D + 1.5), mat.wallExt,
      [(GF_W + 1.5) / 2, roofBase + 0.35 + 0.3, 0], false, false);

    /* ════════════════════════════════════════════
       BALCONY
       ════════════════════════════════════════════ */
    // Balcony floor slab
    addMesh(new THREE.BoxGeometry(6, 0.15, 2.5), mat.concrete,
      [0, ff_base + 0.075, GF_D / 2 + 1.25], true, true);

    // Railing posts
    for (let x = -2.8; x <= 2.8; x += 0.7) {
      addMesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), mat.railing,
        [x, ff_base + 0.15 + 0.55, GF_D / 2 + 2.4], true, false);
    }
    // Railing top bar
    addMesh(new THREE.BoxGeometry(6, 0.06, 0.06), mat.railing,
      [0, ff_base + 0.15 + 1.1, GF_D / 2 + 2.4], false, false);
    // Side railings
    addMesh(new THREE.BoxGeometry(0.06, 1.1, 2.5), mat.railing,
      [-3, ff_base + 0.15 + 0.55, GF_D / 2 + 1.25], false, false);
    addMesh(new THREE.BoxGeometry(0.06, 1.1, 2.5), mat.railing,
      [3, ff_base + 0.15 + 0.55, GF_D / 2 + 1.25], false, false);
    // Glass panels
    addMesh(new THREE.BoxGeometry(5.9, 0.9, 0.04), mat.glass,
      [0, ff_base + 0.15 + 0.55, GF_D / 2 + 2.4], false, false);

    /* ════════════════════════════════════════════
       FRONT PORCH & ENTRANCE
       ════════════════════════════════════════════ */
    // Porch slab
    addMesh(new THREE.BoxGeometry(5, 0.15, 3), mat.concrete,
      [0, 0.4 + 0.075, GF_D / 2 + 1.5], false, true);

    // Porch columns
    for (const x of [-2, 2]) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.2, GF_H, 16),
        mat.concrete
      );
      col.position.set(x, 0.4 + GF_H / 2, GF_D / 2 + 2.8);
      col.castShadow = true;
      scene.add(col);
    }

    // Porch roof
    addMesh(new THREE.BoxGeometry(5.5, 0.2, 3.5), mat.roof,
      [0, 0.4 + GF_H + 0.1, GF_D / 2 + 1.5], true, true);

    // Main door
    const doorMesh = addMesh(new THREE.BoxGeometry(2.4, 2.8, 0.1), mat.door,
      [0, 0.4 + 1.4, GF_D / 2 - 0.08], true, false);
    // Door handle
    addMesh(new THREE.BoxGeometry(0.08, 0.3, 0.08), mat.brass,
      [0.9, 0.4 + 1.5, GF_D / 2 + 0.02], false, false);

    // Steps to porch
    for (let i = 0; i < 3; i++) {
      addMesh(new THREE.BoxGeometry(3, 0.15, 0.4), mat.concrete,
        [0, 0.1 + i * 0.15, GF_D / 2 + 3.2 + i * 0.4], false, true);
    }

    /* ════════════════════════════════════════════
       FRONT WINDOWS (Ground Floor)
       ════════════════════════════════════════════ */
    // Left large window
    addMesh(new THREE.BoxGeometry(2.5, 2.0, 0.05), mat.glass,
      [-5, 0.4 + 1.5, GF_D / 2 + 0.05], false, false);
    addMesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), mat.metal,
      [-5, 0.4 + 1.5, GF_D / 2 + 0.05], false, false);  // mullion

    // Right large window
    addMesh(new THREE.BoxGeometry(2.5, 2.0, 0.05), mat.glass,
      [5, 0.4 + 1.5, GF_D / 2 + 0.05], false, false);
    addMesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), mat.metal,
      [5, 0.4 + 1.5, GF_D / 2 + 0.05], false, false);

    /* ════════════════════════════════════════════
       INTERIOR — LIVING ROOM (front-right quadrant)
       ════════════════════════════════════════════ */

    // TV on back wall
    const bezel = addMesh(new THREE.BoxGeometry(3.4, 1.9, 0.08), mat.tvBezel,
      [0, 0.4 + 2.15, -GF_D / 2 + 0.3], true, false);

    // TV Canvas for slideshow
    const canvas = document.createElement("canvas");
    canvas.width = 1280; canvas.height = 720;
    const ctx = canvas.getContext("2d");
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const tvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 1.78),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    tvScreen.position.set(0, 0.4 + 2.15, -GF_D / 2 + 0.35);
    tvScreen.userData.interactive = "tv";
    scene.add(tvScreen);

    // Media console
    addMesh(new THREE.BoxGeometry(3.8, 0.5, 0.65), mat.wood,
      [0, 0.4 + 0.65, -GF_D / 2 + 0.5], true, true);

    // Wood slat wall behind TV
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x6b4e28, roughness: 0.75 });
    for (let x = -2.2; x <= 2.2; x += 0.15) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.8, 0.05), slatMat);
      slat.position.set(x, 0.4 + 1.85, -GF_D / 2 + 0.18);
      scene.add(slat);
    }

    // Sofa
    const sofaBase = addMesh(new THREE.BoxGeometry(3.2, 0.42, 1.0), mat.sofa,
      [0, 0.4 + 0.61, 2.0], true, true);
    addMesh(new THREE.BoxGeometry(3.2, 0.55, 0.22), mat.sofa,
      [0, 0.4 + 0.98, 2.42], true, false);
    // Sofa arms
    addMesh(new THREE.BoxGeometry(0.22, 0.6, 1.0), mat.sofa,
      [-1.6, 0.4 + 0.7, 2.0], true, false);
    addMesh(new THREE.BoxGeometry(0.22, 0.6, 1.0), mat.sofa,
      [1.6, 0.4 + 0.7, 2.0], true, false);
    // Cushions
    addMesh(new THREE.BoxGeometry(0.5, 0.5, 0.15), mat.cushion,
      [-1.1, 0.4 + 1.1, 2.3], false, false);
    addMesh(new THREE.BoxGeometry(0.5, 0.5, 0.15), mat.cushion,
      [1.1, 0.4 + 1.1, 2.3], false, false);

    // Coffee table
    addMesh(new THREE.BoxGeometry(1.5, 0.08, 0.8), mat.woodDark,
      [0, 0.4 + 0.5, 0.6], true, true);
    // Table legs
    for (const [x, z] of [[-0.65, 0.2], [0.65, 0.2], [-0.65, 1.0], [0.65, 1.0]]) {
      addMesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), mat.metal,
        [x, 0.4 + 0.3, z], false, false);
    }

    // Rug under coffee table
    addMesh(new THREE.BoxGeometry(4.5, 0.02, 3.5), 
      new THREE.MeshStandardMaterial({ color: 0x2a3545, roughness: 0.95 }),
      [0, 0.46, 1.3], false, true);

    // Floor lamp (interactive)
    const lampPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 2.4, 10),
      mat.brass
    );
    lampPole.position.set(-4.5, 0.4 + 1.2, 1);
    scene.add(lampPole);

    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.3, 0.4, 20, 1, true),
      mat.lampShade
    );
    lampShade.position.set(-4.5, 0.4 + 2.5, 1);
    lampShade.userData.interactive = "lamp";
    scene.add(lampShade);

    /* ════════════════════════════════════════════
       INTERIOR — KITCHEN (front-left behind divider)
       ════════════════════════════════════════════ */
    // Kitchen counter
    addMesh(new THREE.BoxGeometry(4, 0.9, 0.7), mat.kitchen,
      [-4.5, 0.4 + 0.85, -GF_D / 2 + 0.55], true, true);
    // Counter top
    addMesh(new THREE.BoxGeometry(4.1, 0.08, 0.75), mat.concrete,
      [-4.5, 0.4 + 1.34, -GF_D / 2 + 0.55], false, false);

    // Upper cabinets
    addMesh(new THREE.BoxGeometry(4, 0.8, 0.4), mat.kitchen,
      [-4.5, 0.4 + 2.5, -GF_D / 2 + 0.4], true, false);

    // Kitchen island
    addMesh(new THREE.BoxGeometry(2.5, 0.9, 0.8), mat.kitchen,
      [-4, 0.4 + 0.85, -1], true, true);
    addMesh(new THREE.BoxGeometry(2.6, 0.08, 0.85), mat.concrete,
      [-4, 0.4 + 1.34, -1], false, false);

    /* ════════════════════════════════════════════
       INTERIOR — STAIRCASE
       ════════════════════════════════════════════ */
    const stairX = -5.5;
    const stairZ = -3;
    const nSteps = 14;
    const stepH = (GF_H + 0.3) / nSteps;
    const stepD = 0.3;

    for (let i = 0; i < nSteps; i++) {
      addMesh(new THREE.BoxGeometry(1.2, stepH, stepD), mat.wood,
        [stairX, 0.4 + stepH * (i + 0.5), stairZ + i * stepD], true, true);
    }
    // Stair railing
    for (let i = 0; i < nSteps; i += 3) {
      addMesh(new THREE.BoxGeometry(0.04, 1.0, 0.04), mat.metal,
        [stairX + 0.65, 0.4 + stepH * i + 0.5, stairZ + i * stepD], false, false);
    }

    /* ════════════════════════════════════════════
       INTERIOR — FIRST FLOOR: BEDROOM
       ════════════════════════════════════════════ */
    // Bed frame
    addMesh(new THREE.BoxGeometry(2.0, 0.4, 2.5), mat.woodDark,
      [-3, ff_base + 0.5, -1.5], true, true);
    // Mattress
    addMesh(new THREE.BoxGeometry(1.9, 0.25, 2.4), mat.bed,
      [-3, ff_base + 0.73, -1.5], false, false);
    // Pillows
    addMesh(new THREE.BoxGeometry(0.6, 0.15, 0.4), mat.bed,
      [-3.3, ff_base + 0.9, -2.5], false, false);
    addMesh(new THREE.BoxGeometry(0.6, 0.15, 0.4), mat.bed,
      [-2.7, ff_base + 0.9, -2.5], false, false);
    // Headboard
    addMesh(new THREE.BoxGeometry(2.1, 1.2, 0.15), mat.woodDark,
      [-3, ff_base + 1.0, -2.72], true, false);
    // Wardrobe
    addMesh(new THREE.BoxGeometry(1.8, 2.4, 0.6), mat.wood,
      [-5.8, ff_base + 1.5, -1.5], true, true);

    // Nightstand
    addMesh(new THREE.BoxGeometry(0.5, 0.5, 0.45), mat.wood,
      [-1.7, ff_base + 0.6, -2.5], true, true);

    /* ════════════════════════════════════════════
       INTERIOR — FIRST FLOOR: BATHROOM
       ════════════════════════════════════════════ */
    // Bathroom floor tile
    addMesh(new THREE.BoxGeometry(4.5, 0.08, 4), mat.tile,
      [4.5, ff_base + 0.39, -1.5], false, true);
    // Bathtub
    addMesh(new THREE.BoxGeometry(1.8, 0.6, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.3 }),
      [5.5, ff_base + 0.7, -3], true, true);
    // Sink vanity
    addMesh(new THREE.BoxGeometry(1.2, 0.8, 0.5), mat.kitchen,
      [3.5, ff_base + 0.8, -4], true, true);

    /* ════════════════════════════════════════════
       EXTERIOR — TREES, PLANTS, GARDEN
       ════════════════════════════════════════════ */

    function createTree(x, z, height, radius) {
      // Trunk
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.25, height * 0.5, 8),
        mat.trunk
      );
      trunk.position.set(x, height * 0.25, z);
      trunk.castShadow = true;
      scene.add(trunk);

      // Foliage (layered spheres)
      const layers = 3;
      for (let i = 0; i < layers; i++) {
        const r = radius * (1 - i * 0.2);
        const foliage = new THREE.Mesh(
          new THREE.DodecahedronGeometry(r, 1),
          i % 2 === 0 ? mat.leaf : mat.leafDark
        );
        foliage.position.set(x + (i - 1) * 0.2, height * 0.5 + i * r * 0.6, z + (i - 1) * 0.1);
        foliage.castShadow = true;
        scene.add(foliage);
      }
    }

    // Trees around property
    createTree(-12, -6, 6, 2.0);
    createTree(-10, 8, 5, 1.8);
    createTree(12, -8, 7, 2.2);
    createTree(14, 6, 5.5, 1.6);
    createTree(-14, 2, 6, 1.9);
    createTree(10, 12, 4.5, 1.5);
    createTree(-8, 12, 5, 1.7);
    createTree(16, 0, 6.5, 2.1);

    // Smaller decorative plants / shrubs near house
    function createShrub(x, z) {
      const shrub = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.6, 0),
        mat.leaf
      );
      shrub.position.set(x, 0.5, z);
      shrub.castShadow = true;
      scene.add(shrub);
    }
    createShrub(-3.5, GF_D / 2 + 0.5);
    createShrub(3.5, GF_D / 2 + 0.5);
    createShrub(-6.5, GF_D / 2 + 0.5);
    createShrub(6.5, GF_D / 2 + 0.5);

    // Flower beds along front
    for (let x = -5; x <= 5; x += 1.2) {
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 8, 6),
        new THREE.MeshStandardMaterial({
          color: [0xff6b6b, 0xffd93d, 0xc77dff, 0xff9eaa][Math.floor(Math.random() * 4)],
          roughness: 0.8
        })
      );
      flower.position.set(x, 0.3, GF_D / 2 + 3.8);
      scene.add(flower);
    }

    // Potted plants on porch
    for (const x of [-1.8, 1.8]) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.17, 0.4, 16),
        new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.75 })
      );
      pot.position.set(x, 0.4 + 0.2, GF_D / 2 + 2.5);
      scene.add(pot);
      const plant = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.35, 0),
        mat.leaf
      );
      plant.position.set(x, 0.4 + 0.6, GF_D / 2 + 2.5);
      plant.castShadow = true;
      scene.add(plant);
    }

    // Balcony planters
    for (const x of [-2, 0, 2]) {
      const planter = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.3, 0.3),
        new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.6 })
      );
      planter.position.set(x, ff_base + 0.3, GF_D / 2 + 2.2);
      scene.add(planter);
      const pPlant = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.25, 0),
        mat.leaf
      );
      pPlant.position.set(x, ff_base + 0.55, GF_D / 2 + 2.2);
      scene.add(pPlant);
    }

    /* ════════════════════════════════════════════
       BOUNDARY WALL & GATE
       ════════════════════════════════════════════ */
    const fenceH = 1.5;
    const fenceDist = 18;

    // Front fence with gate opening
    addMesh(new THREE.BoxGeometry(fenceDist - 4, fenceH, 0.12), mat.fence,
      [-(fenceDist - 4) / 2 - 2, fenceH / 2, fenceDist], false, false);
    addMesh(new THREE.BoxGeometry(fenceDist - 10, fenceH, 0.12), mat.fence,
      [(fenceDist - 10) / 2 + 5, fenceH / 2, fenceDist], false, false);
    // Gate posts
    addMesh(new THREE.BoxGeometry(0.3, fenceH + 0.5, 0.3), mat.concrete,
      [-2, (fenceH + 0.5) / 2, fenceDist], false, false);
    addMesh(new THREE.BoxGeometry(0.3, fenceH + 0.5, 0.3), mat.concrete,
      [5, (fenceH + 0.5) / 2, fenceDist], false, false);
    // Gate
    addMesh(new THREE.BoxGeometry(7, fenceH, 0.08), mat.metal,
      [1.5, fenceH / 2, fenceDist], false, false);

    // Side fences
    addMesh(new THREE.BoxGeometry(0.12, fenceH, fenceDist * 2), mat.fence,
      [-fenceDist, fenceH / 2, 0], false, false);
    addMesh(new THREE.BoxGeometry(0.12, fenceH, fenceDist * 2), mat.fence,
      [fenceDist, fenceH / 2, 0], false, false);
    // Back fence
    addMesh(new THREE.BoxGeometry(fenceDist * 2, fenceH, 0.12), mat.fence,
      [0, fenceH / 2, -fenceDist], false, false);

    /* ════════════════════════════════════════════
       EXTERIOR LIGHTING FIXTURES
       ════════════════════════════════════════════ */
    // Garden path lights
    for (let z = 7; z <= 16; z += 3) {
      for (const x of [-1.8, 1.8]) {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.03, 0.8, 8),
          mat.metal
        );
        pole.position.set(x, 0.4, z);
        scene.add(pole);
        const globe = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 8, 6),
          new THREE.MeshStandardMaterial({
            color: 0xfff5e6, emissive: 0xffcc66, emissiveIntensity: 0.5, roughness: 0.5
          })
        );
        globe.position.set(x, 0.85, z);
        scene.add(globe);
      }
    }

    // Garage (right side)
    addMesh(new THREE.BoxGeometry(4, 3, 5), mat.wallExt,
      [9, 1.9, -2], true, true);
    addMesh(new THREE.BoxGeometry(4.2, 0.3, 5.2), mat.roof,
      [9, 3.55, -2], true, true);
    // Garage door
    addMesh(new THREE.BoxGeometry(3.2, 2.5, 0.1), mat.metal,
      [9, 1.65, 0.5], true, false);
    // Garage door lines
    for (let y = 0.6; y < 2.8; y += 0.6) {
      addMesh(new THREE.BoxGeometry(3.0, 0.03, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x666666, metalness: 0.5, roughness: 0.4 }),
        [9, y, 0.52], false, false);
    }

    /* ════════════════════════════════════════════
       CAR IN DRIVEWAY (Simple procedural)
       ════════════════════════════════════════════ */
    const carGroup = new THREE.Group();
    const carMat = new THREE.MeshStandardMaterial({
      color: 0x1a1a2e, metalness: 0.6, roughness: 0.3
    });
    // Body
    carGroup.add((() => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 4.5), carMat);
      m.position.y = 0.5; m.castShadow = true; return m;
    })());
    // Cabin
    carGroup.add((() => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 2.5), carMat);
      m.position.set(0, 0.95, -0.3); m.castShadow = true; return m;
    })());
    // Windshield
    carGroup.add((() => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.04), mat.glass);
      m.position.set(0, 0.95, 0.9); return m;
    })());
    // Wheels
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 });
    for (const [x, z] of [[-0.9, -1.3], [0.9, -1.3], [-0.9, 1.3], [0.9, 1.3]]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 0.2, 16),
        wheelMat
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.35, z);
      carGroup.add(wheel);
    }
    // Headlights
    for (const x of [-0.65, 0.65]) {
      const hl = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 8, 6),
        new THREE.MeshStandardMaterial({
          color: 0xffffff, emissive: 0xffee88, emissiveIntensity: 0.3
        })
      );
      hl.position.set(x, 0.5, 2.26);
      carGroup.add(hl);
    }
    carGroup.position.set(8, 0, 6);
    carGroup.rotation.y = Math.PI;
    scene.add(carGroup);

    /* ════════════════════════════════════════════
       OUTDOOR SEATING AREA
       ════════════════════════════════════════════ */
    addMesh(new THREE.BoxGeometry(1.6, 0.06, 1.0), mat.wood,
      [-10, 0.5, 4], true, true);
    // Benches
    addMesh(new THREE.BoxGeometry(1.6, 0.4, 0.4), mat.wood,
      [-10, 0.3, 3.4], true, true);
    addMesh(new THREE.BoxGeometry(1.6, 0.4, 0.4), mat.wood,
      [-10, 0.3, 4.6], true, true);

    /* ════════════════════════════════════════════
       DRAINAGE PIPES
       ════════════════════════════════════════════ */
    for (const x of [-GF_W / 2 - 0.15, GF_W / 2 + 0.15]) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, roofBase + 0.5, 8),
        mat.metal
      );
      pipe.position.set(x, (roofBase + 0.5) / 2, GF_D / 2 - 0.5);
      scene.add(pipe);
    }

    /* ════════════════════════════════════════════
       CAMERA & INTERACTION
       ════════════════════════════════════════════ */
    let curPos = { x: 18, y: 12, z: 18 };
    let tgtPos = { x: 18, y: 12, z: 18 };
    let curLook = { x: 0, y: 2, z: 0 };
    let tgtLook = { x: 0, y: 2, z: 0 };
    let orbitYaw = 0, orbitPitch = 0;
    let dragging = false, dragMoved = false;
    let prevPtr = { x: 0, y: 0 };
    let active = true;
    let isDaylight = true;
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();

    function setCamera(name) {
      const p = PRESETS[name] || PRESETS.house;
      tgtPos = { x: p.pos[0], y: p.pos[1], z: p.pos[2] };
      tgtLook = { x: p.target[0], y: p.target[1], z: p.target[2] };
      tgtFov = p.fov;
      orbitYaw = 0;
      orbitPitch = 0;
    }

    function zoomBy(delta) {
      tgtFov = Math.max(20, Math.min(70, tgtFov + delta));
    }

    // TV rendering functions
    let cutProgress = 1;

    function drawIdle(urlText) {
      ctx.fillStyle = "#07090e";
      ctx.fillRect(0, 0, 1280, 720);
      ctx.strokeStyle = "#2563eb";
      ctx.lineWidth = 4;
      ctx.strokeRect(40, 40, 1200, 640);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "600 48px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("LumenWall · Home Smart TV", 640, 320);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "400 22px sans-serif";
      ctx.fillText(urlText ? `Open ${urlText} to add photos` : "Waiting for the first photo…", 640, 380);
      tex.needsUpdate = true;
    }

    function drawSlide(imgEl, caption) {
      if (!imgEl || !imgEl.naturalWidth) return;
      ctx.fillStyle = "#05070b";
      ctx.fillRect(0, 0, 1280, 720);
      const pad = 20;
      const scale = Math.min((1280 - pad * 2) / imgEl.naturalWidth, (720 - pad * 2) / imgEl.naturalHeight);
      const dw = imgEl.naturalWidth * scale;
      const dh = imgEl.naturalHeight * scale;
      ctx.drawImage(imgEl, (1280 - dw) / 2, (720 - dh) / 2, dw, dh);
      if (caption) {
        ctx.fillStyle = "rgba(7,9,14,0.85)";
        ctx.fillRect(pad + 10, 720 - pad - 50, Math.min(450, 45 + caption.length * 13), 40);
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(pad + 10, 720 - pad - 50, 5, 40);
        ctx.fillStyle = "#f8fafc";
        ctx.font = "600 20px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(caption, pad + 25, 720 - pad - 23);
      }
      tex.needsUpdate = true;
      cutProgress = 0;
    }

    // Input handlers
    const dom = renderer.domElement;
    dom.addEventListener("pointerdown", (e) => {
      dragging = true; dragMoved = false;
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
          if (h.object.userData.interactive === "lamp") {
            lampOn = !lampOn;
            updateLighting();
            break;
          }
          if (h.object.userData.interactive === "tv") {
            setCamera("cinema");
            break;
          }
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
      orbitYaw = Math.max(-2.0, Math.min(2.0, orbitYaw - dx * 0.005));
      orbitPitch = Math.max(-0.6, Math.min(0.8, orbitPitch + dy * 0.004));
    });
    dom.addEventListener("wheel", (e) => {
      if (!active) return;
      e.preventDefault();
      zoomBy(e.deltaY > 0 ? 3 : -3);
    }, { passive: false });

    // Resize
    function resize() {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", resize);

    /* ════════════════════════════════════════════
       ANIMATION LOOP
       ════════════════════════════════════════════ */
    updateLighting();
    drawIdle("");

    function animate() {
      requestAnimationFrame(animate);
      if (!active) return;

      const dt = 0.016;
      skyUniforms.uTime.value += dt;
      grassUniforms.uTime.value += dt;

      // Smooth lighting transition
      if (Math.abs(tgtMode - curMode) > 0.003) {
        curMode += (tgtMode - curMode) * 0.04;
        updateLighting();
      }

      // Camera interpolation
      if (cutProgress < 1) cutProgress = Math.min(1, cutProgress + 0.07);

      const lerp = 0.06;
      curPos.x += (tgtPos.x - curPos.x) * lerp;
      curPos.y += (tgtPos.y - curPos.y) * lerp;
      curPos.z += (tgtPos.z - curPos.z) * lerp;
      curLook.x += (tgtLook.x - curLook.x) * lerp;
      curLook.y += (tgtLook.y - curLook.y) * lerp;
      curLook.z += (tgtLook.z - curLook.z) * lerp;

      if (Math.abs(tgtFov - curFov) > 0.05) {
        curFov += (tgtFov - curFov) * 0.1;
        camera.fov = curFov;
        camera.updateProjectionMatrix();
      }

      const orbitDist = Math.sqrt(
        (curPos.x - curLook.x) ** 2 + (curPos.z - curLook.z) ** 2
      );
      camera.position.set(
        curPos.x + orbitYaw * orbitDist * 0.3,
        curPos.y + orbitPitch * orbitDist * 0.2,
        curPos.z
      );
      camera.lookAt(curLook.x, curLook.y, curLook.z);
      renderer.render(scene, camera);
    }
    animate();

    /* ════════════════════════════════════════════
       PUBLIC API
       ════════════════════════════════════════════ */
    return {
      drawIdle,
      drawSlide,
      setCamera,
      zoomBy,
      toggleLighting() {
        lightMode = (lightMode + 1) % 3;
        tgtMode = lightMode * 0.5;
        return lightMode; // 0=day, 1=sunset, 2=night
      },
      getLightMode() { return lightMode; },
      setEnabled(v) { active = v; if (v) resize(); },
    };
  }

  global.PhotoWall3D = { initDisplayTvScene };
})(window);
