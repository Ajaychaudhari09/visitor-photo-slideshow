/* Minimal zero-dependency QR Code Model 2 (Byte mode, ECC Level L) SVG renderer */
(function (global) {
  "use strict";

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, eccCount) {
    const gen = rsGeneratorPoly(eccCount);
    const res = new Uint8Array(data.length + eccCount);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Version specs for ECC Level L (versions 1..6): [totalCodewords, eccPerBlock, blocks, alignPos]
  const SPECS = [
    null,
    [26, 7, 1, []],
    [44, 10, 1, [6, 18]],
    [70, 15, 1, [6, 22]],
    [100, 20, 1, [6, 26]],
    [134, 26, 1, [6, 30]],
    [172, 18, 2, [6, 34]],
  ];

  function encodeQRMatrix(text) {
    const bytes = new TextEncoder().encode(text);
    let ver = 1;
    while (ver < SPECS.length) {
      const [total, eccPer, blocks] = SPECS[ver];
      const dataCap = total - eccPer * blocks;
      if (bytes.length + 2 <= dataCap) break;
      ver++;
    }
    if (ver >= SPECS.length) ver = SPECS.length - 1;

    const [totalCW, eccPerBlock, numBlocks, alignCoords] = SPECS[ver];
    const dataCW = totalCW - eccPerBlock * numBlocks;

    // Bit buffer: mode=0100 (4 bits), length (8 bits), payload, terminator + padding
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(Math.min(bytes.length, dataCW - 2), 8);
    for (let i = 0; i < Math.min(bytes.length, dataCW - 2); i++) pushBits(bytes[i], 8);
    pushBits(0, Math.min(4, dataCW * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      codewords.push(b);
    }
    const pads = [0xec, 0x11];
    for (let i = 0; codewords.length < dataCW; i++) codewords.push(pads[i % 2]);

    // Split into blocks & compute RS ECC
    const blockSize = Math.floor(dataCW / numBlocks);
    const dataBlocks = [];
    const eccBlocks = [];
    for (let b = 0; b < numBlocks; b++) {
      const slice = codewords.slice(b * blockSize, (b + 1) * blockSize);
      dataBlocks.push(slice);
      eccBlocks.push(Array.from(rsRemainder(slice, eccPerBlock)));
    }

    const finalBits = [];
    for (let i = 0; i < blockSize; i++) {
      for (let b = 0; b < numBlocks; b++) {
        for (let bit = 7; bit >= 0; bit--) finalBits.push((dataBlocks[b][i] >>> bit) & 1);
      }
    }
    for (let i = 0; i < eccPerBlock; i++) {
      for (let b = 0; b < numBlocks; b++) {
        for (let bit = 7; bit >= 0; bit--) finalBits.push((eccBlocks[b][i] >>> bit) & 1);
      }
    }

    const size = ver * 4 + 17;
    const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const fixed = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, v, isFixed = true) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        grid[r][c] = v ? 1 : 0;
        if (isFixed) fixed[r][c] = 1;
      }
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark =
            inBox &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setMod(r0 + dr, c0 + dc, dark, true);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setMod(6, i, i % 2 === 0, true);
      setMod(i, 6, i % 2 === 0, true);
    }

    // Alignment patterns
    for (const r of alignCoords) {
      for (const c of alignCoords) {
        if (fixed[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setMod(r + dr, c + dc, dark, true);
          }
        }
      }
    }

    // Dark module + reserve format info
    setMod(size - 8, 8, 1, true);
    for (let i = 0; i < 9; i++) {
      if (!fixed[8][i]) setMod(8, i, 0, true);
      if (!fixed[i][8]) setMod(i, 8, 0, true);
    }
    for (let i = 0; i < 8; i++) {
      setMod(8, size - 1 - i, 0, true);
      if (i < 7) setMod(size - 1 - i, 8, 0, true);
    }

    // Data zig-zag placement
    let bitIdx = 0;
    let up = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < size; step++) {
        const r = up ? size - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!fixed[r][c]) {
            const bit = bitIdx < finalBits.length ? finalBits[bitIdx++] : 0;
            // Apply mask 0: (r + c) % 2 === 0
            grid[r][c] = bit ^ ((r + c) % 2 === 0 ? 1 : 0);
          }
        }
      }
      up = !up;
    }

    // Format info for ECC L (01) + Mask 0 (000) -> 01000 -> BCH(15,5) + mask 101010000010010 = 0x77C4
    const fmt = 0x77c4;
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >>> i) & 1;
      if (i < 6) grid[8][i] = bit;
      else if (i < 8) grid[8][i + 1] = bit;
      else grid[8][size - 15 + i] = bit;

      if (i < 8) grid[size - 1 - i][8] = bit;
      else if (i < 9) grid[7][8] = bit;
      else grid[14 - i][8] = bit;
    }

    return grid;
  }

  function renderQRSvg(text) {
    const grid = encodeQRMatrix(text);
    const n = grid.length;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${n} ${n}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `QR code to ${text}`);
    let d = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (grid[r][c] === 1) d += `M${c},${r}h1v1h-1z`;
      }
    }
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "#0f1113");
    svg.appendChild(path);
    return svg;
  }

  global.renderQRSvg = renderQRSvg;
})(window);
