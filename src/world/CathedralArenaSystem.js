import * as THREE from 'three';
import { CathedralFoliage } from './CathedralFoliage.js';

export const CATHEDRAL_HALF_W = 11.4; // Inner walkable width (22.8m)
export const CATHEDRAL_HALF_L = 18.2; // Inner walkable length (36.4m)
export const NAVE_PILLAR_X = 7.15;
export const PILLAR_Z_POSITIONS = [-13.2, -6.6, 0.0, 6.6, 13.2];
export const ARENA_RADIUS = 16.5; // Compatibility reference

// Grand Chancel Staircase begins at exact 2/3 distance from entrance door (+18.2) to altar (-16.65) -> z = -5.0m!
export const STAIR_START_Z = -5.0;
export const STAIR_STEPS = 8;
export const STAIR_STEP_DEPTH = 0.60;
export const STAIR_STEP_RISE = 0.24;
export const STAIR_END_Z = STAIR_START_Z - STAIR_STEPS * STAIR_STEP_DEPTH; // -9.8m
export const CHANCEL_Y = STAIR_STEPS * STAIR_STEP_RISE; // 1.92m elevated upper sanctuary!
export const ALTAR_STEP1_Y = CHANCEL_Y + 0.22; // 2.14m
export const ALTAR_PODIUM_Y = CHANCEL_Y + 0.44; // 2.36m high altar podium!

// Seeded deterministic PRNG so sandstone & stained-glass textures look crisp & consistent
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Convert a grayscale height canvas into a tangent-space RGB Normal Map (Sobel filter)
function heightCanvasToNormalTexture(heightCanvas, strength = 1.6, repeatX = 1, repeatY = 1) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

function createContactShadowTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.14, size * 0.5, size * 0.5, size * 0.5);
  g.addColorStop(0.0, 'rgba(10, 8, 6, 0.72)');
  g.addColorStop(0.42, 'rgba(12, 9, 7, 0.44)');
  g.addColorStop(0.75, 'rgba(14, 11, 8, 0.14)');
  g.addColorStop(1.0, 'rgba(14, 11, 8, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPuddleAlphaTexture(seed = 5501) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  // Organic multi-lobe standing water puddle silhouette
  for (let i = 0; i < 14; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = rand() * size * 0.22;
    const cx = size * 0.5 + Math.cos(ang) * dist;
    const cy = size * 0.5 + Math.sin(ang) * dist;
    const rx = 32 + rand() * 58;
    const g = ctx.createRadialGradient(cx, cy, rx * 0.2, cx, cy, rx);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
    g.addColorStop(0.65, 'rgba(255, 255, 255, 0.62)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function createMistyWindowTexture() {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Cool pale overcast misty daylight glowing behind weathered gothic stone windows
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, '#eff6fa');
  g.addColorStop(0.45, '#cfdce4');
  g.addColorStop(0.85, '#9cb0be');
  g.addColorStop(1.0, '#728594');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal overcast cloud & rain streaks
  for (let i = 0; i < 40; i++) {
    const rx = (i * 19) % w;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(90,115,135,0.12)';
    ctx.fillRect(rx, 0, 4 + (i % 5) * 3, h);
  }

  // Subtle gothic leaded mullions
  ctx.strokeStyle = 'rgba(42, 50, 58, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.stroke();
  for (const y of [128, 256, 384]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLinearAoTexture() {
  const w = 64;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, 'rgba(10, 8, 6, 0.58)');
  g.addColorStop(0.45, 'rgba(12, 9, 7, 0.22)');
  g.addColorStop(1.0, 'rgba(12, 9, 7, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFlagstoneSlabMaps() {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const bctx = heightCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');

  const rand = mulberry32(7331);

  // Bright neutral warm-limestone base so InstancedMesh.setColorAt tints cleanly without double-darkening
  ctx.fillStyle = '#ddd0be';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(186, 186, 186)'; // ~0.73 baseline stone roughness
  rctx.fillRect(0, 0, size, size);

  // Subtle sedimentary sandstone strata & mineral clouding
  for (let i = 0; i < 65; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 38 + rand() * 115;
    const ry = 22 + rand() * 75;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
    const dark = rand() > 0.45;
    g.addColorStop(0, dark ? 'rgba(52, 38, 26, 0.14)' : 'rgba(222, 198, 168, 0.13)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    // Matching height/roughness variation (worn smooth spots vs gritty pores)
    const hg = bctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry) * 0.85);
    hg.addColorStop(0, dark ? 'rgba(65, 65, 65, 0.24)' : 'rgba(198, 198, 198, 0.22)');
    hg.addColorStop(1, 'rgba(128, 128, 128, 0)');
    bctx.fillStyle = hg;
    bctx.beginPath();
    bctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    bctx.fill();

    const rg = rctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry) * 0.9);
    const rv = dark ? 214 : 152; // 0.60 worn center sheen to 0.84 rough pitted spots
    rg.addColorStop(0, `rgba(${rv}, ${rv}, ${rv}, 0.34)`);
    rg.addColorStop(1, 'rgba(186, 186, 186, 0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();
  }

  // Fine mineral grain, chisel pitting & weathered stone pores
  for (let i = 0; i < 3200; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const sz = 1 + rand() * 3.4;
    const isPit = rand() < 0.56;
    ctx.fillStyle = isPit
      ? `rgba(38, 28, 19, ${0.06 + rand() * 0.13})`
      : `rgba(228, 206, 178, ${0.04 + rand() * 0.09})`;
    ctx.fillRect(px, py, sz, sz);

    bctx.fillStyle = isPit
      ? `rgba(38, 38, 38, ${0.14 + rand() * 0.24})`
      : `rgba(215, 215, 215, ${0.10 + rand() * 0.18})`;
    bctx.fillRect(px, py, sz, sz);
  }

  // Subtle hairline fracture cracks across the stone slab
  for (let k = 0; k < 5; k++) {
    let x = 40 + rand() * (size - 80);
    let y = 40 + rand() * (size - 80);
    let ang = rand() * Math.PI * 2;
    ctx.strokeStyle = 'rgba(34, 24, 16, 0.24)';
    ctx.lineWidth = 1.2 + rand() * 1.1;
    bctx.strokeStyle = 'rgba(24, 24, 24, 0.42)';
    bctx.lineWidth = 2.0;
    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(x, y);
    bctx.moveTo(x, y);
    const segs = 4 + Math.floor(rand() * 5);
    for (let s = 0; s < segs; s++) {
      ang += (rand() - 0.5) * 0.9;
      x += Math.cos(ang) * (18 + rand() * 34);
      y += Math.sin(ang) * (18 + rand() * 34);
      ctx.lineTo(x, y);
      bctx.lineTo(x, y);
    }
    ctx.stroke();
    bctx.stroke();
  }

  // Soft aged perimeter grime / bevel darkening around slab edges
  const edgeW = 34;
  const gTop = ctx.createLinearGradient(0, 0, 0, edgeW);
  gTop.addColorStop(0, 'rgba(36, 26, 18, 0.34)');
  gTop.addColorStop(1, 'rgba(36, 26, 18, 0)');
  ctx.fillStyle = gTop;
  ctx.fillRect(0, 0, size, edgeW);

  const gBot = ctx.createLinearGradient(0, size, 0, size - edgeW);
  gBot.addColorStop(0, 'rgba(36, 26, 18, 0.34)');
  gBot.addColorStop(1, 'rgba(36, 26, 18, 0)');
  ctx.fillStyle = gBot;
  ctx.fillRect(0, size - edgeW, size, edgeW);

  const gLeft = ctx.createLinearGradient(0, 0, edgeW, 0);
  gLeft.addColorStop(0, 'rgba(36, 26, 18, 0.34)');
  gLeft.addColorStop(1, 'rgba(36, 26, 18, 0)');
  ctx.fillStyle = gLeft;
  ctx.fillRect(0, 0, edgeW, size);

  const gRight = ctx.createLinearGradient(size, 0, size - edgeW, 0);
  gRight.addColorStop(0, 'rgba(36, 26, 18, 0.34)');
  gRight.addColorStop(1, 'rgba(36, 26, 18, 0)');
  ctx.fillStyle = gRight;
  ctx.fillRect(size - edgeW, 0, edgeW, size);

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = heightCanvasToNormalTexture(heightCanvas, 2.2, 1, 1);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;

  return { map, normalMap, roughnessMap };
}

// Sculpt a single 3D weathered sandstone flagstone geometry (1.0 x 0.088 x 1.0, top centered near y = 0)
// Features organic chamfered/chipped edges, undulating imperfect top surface, subtle bowls & worn corners!
function createWeatheredFlagstoneGeometry(seed = 101) {
  const rand = mulberry32(seed);
  const slabH = 0.088;
  const geo = new THREE.BoxGeometry(1.0, slabH, 1.0, 10, 2, 10);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  // Deterministic per-variant surface relief parameters
  const p1 = rand() * Math.PI * 2;
  const p2 = rand() * Math.PI * 2;
  const p3 = rand() * Math.PI * 2;
  const p4 = rand() * Math.PI * 2;
  const bowlX = (rand() - 0.5) * 0.35;
  const bowlZ = (rand() - 0.5) * 0.35;
  const bowlDepth = (rand() - 0.42) * 0.015; // slight concave wear or convex crown

  // 2-3 subtle chipped edge nicks per stone variant (kept tight so they never open black holes in seams)
  const chips = [];
  const chipCount = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < chipCount; i++) {
    const edgeSide = Math.floor(rand() * 4);
    const t = (rand() - 0.5) * 0.78;
    let cx = 0;
    let cz = 0;
    if (edgeSide === 0) { cx = 0.49; cz = t; }
    else if (edgeSide === 1) { cx = -0.49; cz = t; }
    else if (edgeSide === 2) { cx = t; cz = 0.49; }
    else { cx = t; cz = -0.49; }
    chips.push({
      x: cx,
      z: cz,
      r: 0.11 + rand() * 0.08,
      drop: 0.005 + rand() * 0.006
    });
  }

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ax = Math.abs(x);
    const az = Math.abs(z);
    const edgeDist = Math.max(ax, az); // 0 at center -> 0.5 at perimeter

    // Subtle hand-dressed edge irregularity (kept tight so adjacent stones lock flush together with no open gaps)
    const edgeWave =
      Math.sin(x * 9.5 + z * 7.2 + p1) * 0.0045 +
      Math.cos(x * 15.1 - z * 12.8 + p2) * 0.0028;
    if (edgeDist > 0.40) {
      const edgeW = (edgeDist - 0.40) / 0.10;
      x *= 1.0 + edgeWave * edgeW;
      z *= 1.0 + edgeWave * edgeW;
    }

    // Shift slab so its nominal top face sits right around y = 0 (bottom buried solidly at y = -slabH)
    let yShifted = y - slabH * 0.5;

    // Only sculpt upper/side bevel vertices (leave lower skirt full-width so seams stay sealed even on tilted blocks!)
    if (y > -slabH * 0.25) {
      const topBlend = THREE.MathUtils.clamp((y + slabH * 0.25) / (slabH * 0.75), 0, 1);

      // 1) Multi-frequency imperfect stone surface undulation (hand-dressed sandstone, never flat!)
      const undulation =
        Math.sin(x * 5.2 + p1) * Math.cos(z * 4.8 + p2) * 0.0072 +
        Math.sin((x + z) * 9.8 + p3) * 0.0036 +
        Math.cos((x * 1.4 - z * 1.2) * 14.5 + p4) * 0.0022;

      // 2) Subtle worn central dish or gentle crown
      const distBowl = Math.hypot(x - bowlX, z - bowlZ);
      const wearBowl = Math.exp(-distBowl * distBowl * 5.5) * bowlDepth;

      // 3) Crisp tight chamfered V-joint bevel along perimeter (stays tightly fitted against neighbors!)
      const bevelMask = THREE.MathUtils.smoothstep(edgeDist, 0.43, 0.50);
      const bevelDrop = bevelMask * (0.012 + Math.abs(edgeWave) * 0.35);
      // Slight inward chamfer only on the very top lip; lower skirt remains full width to seal the mortar joint
      const rimPull = bevelMask * topBlend * 0.014;
      x *= 1.0 - rimPull;
      z *= 1.0 - rimPull;

      // 4) Local chipped stone edge scars
      let chipDrop = 0;
      for (const ch of chips) {
        const d = Math.hypot(x - ch.x, z - ch.z);
        if (d < ch.r) {
          const k = 1.0 - d / ch.r;
          chipDrop += k * k * ch.drop;
        }
      }

      yShifted += (undulation + wearBowl - bevelDrop - chipDrop) * topBlend;
    }

    pos.setXYZ(i, x, yShifted, z);
    // Clean planar stone UVs across top and chamfered sides
    uv.setXY(i, x + 0.5, z + 0.5);
  }

  geo.computeVertexNormals();
  return geo;
}

function createSandstoneTileMaps() {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const bctx = heightCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');

  const rand = mulberry32(4109);

  // Rich aged damp sandstone mortar (deep warm brown-slate for authentic carved slab depth)
  ctx.fillStyle = '#5e4b3c';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#565656';
  bctx.fillRect(0, 0, size, size);
  // Matte grout roughness ~0.84
  rctx.fillStyle = 'rgb(214, 214, 214)';
  rctx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 4;
  const tileW = size / cols;
  const tileH = size / rows;
  const grout = 5;

  const palette = [
    [156, 122, 92],
    [144, 112, 84],
    [164, 130, 98],
    [132, 102, 76],
    [150, 116, 86]
  ];

  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 0 ? 0 : tileW * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * tileW + offset;
      const y = row * tileH;
      const base = palette[Math.floor(rand() * palette.length)];
      const shift = (rand() - 0.5) * 14;
      const r = Math.min(255, Math.max(0, Math.round(base[0] + shift)));
      const g = Math.min(255, Math.max(0, Math.round(base[1] + shift * 0.9)));
      const b = Math.min(255, Math.max(0, Math.round(base[2] + shift * 0.8)));

      const tx = x + grout * 0.5;
      const ty = y + grout * 0.5;
      const tw = tileW - grout;
      const th = tileH - grout;

      const grad = ctx.createLinearGradient(tx, ty, tx + tw, ty + th);
      grad.addColorStop(0, `rgb(${Math.min(255, r + 7)}, ${Math.min(255, g + 6)}, ${Math.min(255, b + 5)})`);
      grad.addColorStop(0.55, `rgb(${r}, ${g}, ${b})`);
      grad.addColorStop(1, `rgb(${Math.max(0, r - 10)}, ${Math.max(0, g - 9)}, ${Math.max(0, b - 8)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(tx, ty, tw, th);

      // Gentle raised tile face + softly beveled edges for realistic normalMap light scatter
      bctx.fillStyle = '#c2c2c2';
      bctx.fillRect(tx + 3, ty + 3, tw - 6, th - 6);
      bctx.strokeStyle = '#929292';
      bctx.lineWidth = 3;
      bctx.strokeRect(tx + 1.5, ty + 1.5, tw - 3, th - 3);

      // Natural stone roughness variation strictly within 0.55 - 0.84 (140 - 214)
      const rVal = Math.round(142 + rand() * 56);
      rctx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      rctx.fillRect(tx + 3, ty + 3, tw - 6, th - 6);

      // Subtle worn specular patch in center of some tiles
      if (rand() > 0.45) {
        const wearVal = Math.max(140, rVal - 16);
        rctx.fillStyle = `rgba(${wearVal}, ${wearVal}, ${wearVal}, 0.65)`;
        rctx.beginPath();
        rctx.arc(tx + tw * (0.35 + rand() * 0.3), ty + th * (0.35 + rand() * 0.3), tw * 0.24, 0, Math.PI * 2);
        rctx.fill();
      }

      // Subtle hairline stone veins (low contrast so tiles feel authentic)
      if (rand() > 0.52) {
        ctx.strokeStyle = 'rgba(98, 82, 66, 0.22)';
        ctx.lineWidth = 1.0;
        bctx.strokeStyle = '#949494';
        bctx.lineWidth = 1.1;
        const cx0 = tx + 14 + rand() * (tw - 28);
        const cy0 = ty + 14 + rand() * (th - 28);
        const cx1 = cx0 + (rand() - 0.5) * 38;
        const cy1 = cy0 + (rand() - 0.5) * 38;
        ctx.beginPath();
        ctx.moveTo(cx0, cy0);
        ctx.lineTo(cx1, cy1);
        ctx.stroke();
        bctx.beginPath();
        bctx.moveTo(cx0, cy0);
        bctx.lineTo(cx1, cy1);
        bctx.stroke();
      }
    }
  }

  // Fine mineral grain & micro-roughness noise (clean dry stone base — zero repeating wet stamps!)
  for (let i = 0; i < 4200; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 0.9 + rand() * 2.3;
    const bright = rand() > 0.48;
    ctx.fillStyle = bright ? 'rgba(225, 198, 165, 0.055)' : 'rgba(42, 32, 22, 0.07)';
    ctx.fillRect(px, py, rad, rad);
    bctx.fillStyle = bright ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    bctx.fillRect(px, py, rad, rad);
    rctx.fillStyle = bright ? 'rgba(214,214,214,0.10)' : 'rgba(154,154,154,0.10)';
    rctx.fillRect(px, py, rad * 1.4, rad * 1.4);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 9);
  map.anisotropy = 8;

  const normalMap = heightCanvasToNormalTexture(heightCanvas, 1.35, 6, 9);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 9);
  roughnessMap.anisotropy = 8;

  return { map, normalMap, roughnessMap };
}

function createSandstoneMasonryMaps() {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  const rand = mulberry32(9901);
  ctx.fillStyle = '#6f5843';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#242424';
  bctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + off;
      const y = r * rowH;
      const v = (rand() - 0.5) * 18;
      const cr = Math.min(255, Math.max(0, Math.round(188 + v)));
      const cg = Math.min(255, Math.max(0, Math.round(158 + v * 0.9)));
      const cb = Math.min(255, Math.max(0, Math.round(126 + v * 0.8)));

      ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);
    }
  }

  for (let i = 0; i < 3200; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const s = 1 + rand() * 3;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(246, 226, 198, 0.065)' : 'rgba(50, 36, 24, 0.08)';
    ctx.fillRect(px, py, s, s);
  }

  // Subtle vertical atmospheric weathering streaks
  for (let i = 0; i < 36; i++) {
    const sx = rand() * size;
    const sw = 6 + rand() * 20;
    const g = ctx.createLinearGradient(sx, 0, sx, size);
    g.addColorStop(0, 'rgba(65, 48, 34, 0.14)');
    g.addColorStop(0.5, 'rgba(65, 48, 34, 0.03)');
    g.addColorStop(1, 'rgba(48, 34, 22, 0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, 0, sw, size);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

function createBlueCarpetTextures() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = w;
  heightCanvas.height = h;
  const hctx = heightCanvas.getContext('2d');

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  const rand = mulberry32(7711);

  // Rich weathered deep royal indigo carpet base (moody damp cathedral tone matching reference!)
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, '#0d2038');
  grad.addColorStop(0.09, '#15365e');
  grad.addColorStop(0.5, '#1b4574');
  grad.addColorStop(0.91, '#15365e');
  grad.addColorStop(1.0, '#0d2038');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Clean matte wool carpet roughness base (world-space shader adds non-repeating damp edge variation!)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = 'rgb(235, 235, 235)';
  rctx.fillRect(0, 0, w, h);

  // Neutral woven fabric height base for procedural fabric normalMap
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, w, h);

  // Seamless woven herringbone/twill textile threads (exact periodic tile spacing dividing 512)
  for (let y = 0; y < h; y += 4) {
    for (let x = 0; x < w; x += 4) {
      const diag = ((x + y) >> 2) & 1;
      const shade = diag ? 148 : 108;
      hctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      hctx.fillRect(x, y, 3, 3);
    }
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(8,18,36,0.038)';
    ctx.fillRect(0, y, w, 2);
  }
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = 'rgba(180,220,255,0.020)';
    ctx.fillRect(x, 0, 1.5, h);
  }

  // Subtle woven fiber variation wrapped seamlessly across top/bottom boundary
  for (let i = 0; i < 1800; i++) {
    const px = 48 + rand() * (w - 96);
    const py = rand() * h;
    const fw = 2 + rand() * 4;
    const fh = 2 + rand() * 4;
    ctx.fillStyle = rand() > 0.55 ? 'rgba(210, 195, 170, 0.04)' : 'rgba(10, 22, 42, 0.05)';
    ctx.fillRect(px, py, fw, fh);
    if (py + fh > h) ctx.fillRect(px, py - h, fw, fh);
  }

  // Seamless heraldic diamond motif (period = 128px divides 512px cleanly -> zero seam!)
  ctx.strokeStyle = 'rgba(110, 196, 248, 0.22)';
  ctx.lineWidth = 3;
  hctx.strokeStyle = '#c8c8c8';
  hctx.lineWidth = 4;
  for (let y = 64; y < h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y - 28);
    ctx.lineTo(w * 0.5 + 36, y);
    ctx.lineTo(w * 0.5, y + 28);
    ctx.lineTo(w * 0.5 - 36, y);
    ctx.closePath();
    ctx.stroke();

    hctx.beginPath();
    hctx.moveTo(w * 0.5, y - 28);
    hctx.lineTo(w * 0.5 + 36, y);
    hctx.lineTo(w * 0.5, y + 28);
    hctx.lineTo(w * 0.5 - 36, y);
    hctx.closePath();
    hctx.stroke();
  }

  // Raised embroidered cyan-blue borders with soft luminous trim
  const borderX = [18, w - 34];
  for (const bx of borderX) {
    ctx.fillStyle = '#3cbef0';
    ctx.fillRect(bx, 0, 16, h);
    ctx.fillStyle = '#92e2ff';
    ctx.fillRect(bx + 5, 0, 6, h);

    hctx.fillStyle = '#dcdcdc';
    hctx.fillRect(bx, 0, 16, h);

    ectx.fillStyle = '#2494cf';
    ectx.fillRect(bx, 0, 16, h);
  }

  ctx.fillStyle = 'rgba(180, 228, 255, 0.48)';
  ctx.fillRect(42, 0, 3, h);
  ctx.fillRect(w - 45, 0, 3, h);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const normalMap = heightCanvasToNormalTexture(heightCanvas, 1.5, 1, 1);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, normalMap, roughnessMap, emissiveMap };
}

function createStainedGlassTexture() {
  const w = 256;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(31415);

  // Warm sunlit golden-amber stained glass palette matching the cathedral right wall
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#fff2c2');
  bg.addColorStop(0.28, '#ffcf70');
  bg.addColorStop(0.62, '#e39a42');
  bg.addColorStop(1.0, '#b56e2c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const panes = [
    '#ffe79c',
    '#ffcb63',
    '#f2a649',
    '#d97b34',
    '#b8402e',
    '#3c72b8',
    '#669cd6',
    '#fff6d6',
    '#c7923a'
  ];

  // Stained glass mosaic grid
  const cellW = 32;
  const cellH = 32;
  for (let y = 0; y < h; y += cellH) {
    for (let x = 0; x < w; x += cellW) {
      const distCenter = Math.abs(x + cellW * 0.5 - w * 0.5) / (w * 0.5);
      // Warm amber/gold center medallions with subtle ruby & azure accents
      let color = panes[Math.floor(rand() * panes.length)];
      if (distCenter < 0.35 && rand() > 0.35) {
        color = rand() > 0.4 ? '#ffe9a8' : '#ffc95e';
      }
      ctx.fillStyle = color;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

      // Glass glow shimmer
      const sg = ctx.createRadialGradient(
        x + cellW * 0.5,
        y + cellH * 0.5,
        2,
        x + cellW * 0.5,
        y + cellH * 0.5,
        cellW * 0.7
      );
      sg.addColorStop(0, 'rgba(255, 252, 232, 0.55)');
      sg.addColorStop(1, 'rgba(255, 220, 140, 0.0)');
      ctx.fillStyle = sg;
      ctx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
    }
  }

  // Ornate leaded gothic medallions & tracery bars
  ctx.strokeStyle = '#2b2016';
  ctx.lineWidth = 4;
  for (let y = 0; y <= h; y += cellH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let x = 0; x <= w; x += cellW) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Central gothic lancet circles
  ctx.lineWidth = 6;
  for (const cy of [120, 270, 420, 550]) {
    ctx.fillStyle = 'rgba(255, 240, 185, 0.55)';
    ctx.beginPath();
    ctx.arc(w * 0.5, cy, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(w * 0.5, cy, 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Heavy outer stone-lead frame & vertical mullion
  ctx.lineWidth = 10;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createBannerTexture() {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Royal cobalt hanging tapestry matching left cathedral wall banners
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#184273');
  grad.addColorStop(0.4, '#2462a6');
  grad.addColorStop(0.85, '#1b4a80');
  grad.addColorStop(1.0, '#123259');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle fabric weave
  for (let x = 0; x < w; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, 0, 3, h);
  }

  // Cyan & antique gold outer heraldic border
  ctx.strokeStyle = '#52c8ff';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.strokeStyle = '#d4af63';
  ctx.lineWidth = 3;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  // Stylized heraldic cross / lion-crest diamond
  ctx.save();
  ctx.translate(w * 0.5, h * 0.44);
  ctx.fillStyle = 'rgba(222, 188, 112, 0.88)';
  ctx.beginPath();
  ctx.moveTo(0, -82);
  ctx.lineTo(54, 0);
  ctx.lineTo(0, 82);
  ctx.lineTo(-54, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1d4d85';
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(35, 0);
  ctx.lineTo(0, 56);
  ctx.lineTo(-35, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#8ee4ff';
  ctx.fillRect(-6, -38, 12, 76);
  ctx.fillRect(-26, -6, 52, 12);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Custom volumetric window-prism sunbeam shader (smooth ray attenuation, mullion dust streaks, zero hard edges)
function createGodRayMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uColor: { value: new THREE.Color(0xffdba0) }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        // vUv.y: 0.0 at stained-glass window aperture -> 1.0 at floor/wall impact
        float startFade = smoothstep(0.0, 0.05, vUv.y);
        float endFade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 0.72);
        // vUv.x: 0.0..1.0 across window slice width/height -> soft feathered boundary
        float edgeFade = pow(max(sin(vUv.x * 3.14159265), 0.0), 1.35);

        // Subtle gothic mullion shadow streaks & drifting golden dust shimmer inside the shaft
        float mullionStreak = 0.78 + 0.22 * smoothstep(0.02, 0.09, abs(vUv.x - 0.5));
        float dustWave = 0.80 + 0.20 * sin(vUv.x * 16.0 + uTime * 0.22) * cos(vUv.y * 8.0 - uTime * 0.16);
        // Soften grazing plane edges so crossing volumetric cards blend smoothly
        float viewSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.75);

        float alpha = startFade * endFade * edgeFade * mullionStreak * dustWave * (0.28 + 0.72 * viewSoft) * 0.068 * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

// Shared world-height black ceiling fog shader injection:
// Smoothly dissolves upper cathedral stone, arches, banners & climbing ivy into pitch-black darkness toward the apex!
export function applyCeilingBlackFogShader(
  material,
  { startY = 7.4, endY = 15.6, maxOpacity = 1.0, timeUniform = { value: 0 } } = {}
) {
  const prevCompile = material.onBeforeCompile;
  material.customProgramCacheKey = () =>
    `ceiling-black-fog-${startY.toFixed(1)}-${endY.toFixed(1)}-${maxOpacity.toFixed(2)}`;
  material.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uCeilingFogStartY = { value: startY };
    shader.uniforms.uCeilingFogEndY = { value: endY };
    shader.uniforms.uCeilingFogStrength = { value: maxOpacity };
    shader.uniforms.uCeilingFogTime = timeUniform;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCeilingFogWorldPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 _cfWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          _cfWorld = instanceMatrix * _cfWorld;
        #endif
        vCeilingFogWorldPos = (modelMatrix * _cfWorld).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uCeilingFogStartY;
        uniform float uCeilingFogEndY;
        uniform float uCeilingFogStrength;
        uniform float uCeilingFogTime;
        varying vec3 vCeilingFogWorldPos;`
      )
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        {
          float _cfWave =
            sin(vCeilingFogWorldPos.x * 0.29 + uCeilingFogTime * 0.14) *
            cos(vCeilingFogWorldPos.z * 0.25 - uCeilingFogTime * 0.11) * 0.58;
          float _cfH = smoothstep(uCeilingFogStartY, uCeilingFogEndY, vCeilingFogWorldPos.y + _cfWave);
          float _cfDensity = pow(clamp(_cfH, 0.0, 1.0), 1.15) * uCeilingFogStrength;
          vec3 _cfBlack = vec3(0.0022, 0.0025, 0.0038);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, _cfBlack, _cfDensity);
        }`
      );
  };
}

export class CathedralArenaSystem {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'GothicCathedralArena';
    this.scene.add(this.group);

    this.radius = ARENA_RADIUS;
    this.halfW = CATHEDRAL_HALF_W;
    this.halfL = CATHEDRAL_HALF_L;

    // Collidable pillars: { x, z, radius, height }
    this.pillars = [];
    this.banners = [];
    this.godRayMaterials = [];
    this.godRayGroups = [];
    this.floorPoolMaterials = [];
    this.floorPoolMeshes = [];
    this.wetUniforms = {
      uWetness: { value: 0.72 },
      uSunColor: { value: new THREE.Color(0xffb554) }
    };
    this.ceilingFogTime = { value: 0 };
    this.ceilingMistMaterials = [];
    this.mistWindowMat = null;
    this.mistWindowLights = [];
    this.sconceFlames = [];
    this.sconceLights = [];
    this.sconceIntensityMult = 1.35;
    this.wetness = 0.72;
    this.windowZList = [-9.9, -3.3, 3.3, 9.9];
    this.shrinePosition = new THREE.Vector3(0, ALTAR_PODIUM_Y, -15.4);
    this.shrineGlowLight = null;
    this.shrineRingMesh = null;

    this._initMaterials();
    this._buildFloorAndCarpet();
    this._buildColonnadeAndVaults();
    this._buildWallsAndStainedGlass();
    this._buildBannersAndSconces();
    this._buildSanctuaryAltar();
    this._buildContactShadows();
    this._buildGodRays();
    this._buildCeilingBlackMist();
    this.foliage = new CathedralFoliage(this.group, {
      pillars: this.pillars,
      halfW: this.halfW,
      halfL: this.halfL,
      windowZList: this.windowZList,
      getHeightAt: (x, z) => this.getHeightAt(x, z),
      applyCeilingFog: (mat) =>
        applyCeilingBlackFogShader(mat, {
          startY: 7.4,
          endY: 15.6,
          maxOpacity: 1.0,
          timeUniform: this.ceilingFogTime
        })
    });
  }

  // Inject continuous non-repeating world-space FBM puddle & damp-stone shader into floor/flagstone/carpet PBR!
  // Supports THREE.InstancedMesh (USE_INSTANCING) so every 3D stone slab samples unique world-space wetness,
  // and pools slightly more water in sunken flagstones & mortar crevices than on raised worn crowns.
  _injectWorldSpaceWetnessShader(material, { isCarpet = false, isFlagstone = false } = {}) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWetness = this.wetUniforms.uWetness;
      shader.uniforms.uSunColor = this.wetUniforms.uSunColor;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vCathedralWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 _cwWorld = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            _cwWorld = instanceMatrix * _cwWorld;
          #endif
          vCathedralWorldPos = (modelMatrix * _cwWorld).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWetness;
          uniform vec3 uSunColor;
          varying vec3 vCathedralWorldPos;

          float cwHash(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
          }

          float cwNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(cwHash(i + vec2(0.0, 0.0)), cwHash(i + vec2(1.0, 0.0)), u.x),
              mix(cwHash(i + vec2(0.0, 1.0)), cwHash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }

          float cwFbm(vec2 p) {
            float v = 0.0;
            float a = 0.5;
            mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
            for (int i = 0; i < 4; i++) {
              v += a * cwNoise(p);
              p = rot * p * 2.03 + vec2(17.1, 31.7);
              a *= 0.5;
            }
            return v;
          }

          // Returns vec2(dampMask, standingPuddleMask) strictly in unique world-space coordinates
          vec2 sampleCathedralWetness(vec3 worldPos, float tileRough) {
            vec2 xz = worldPos.xz;
            // Domain-warped organic multi-scale noise (never repeats across the cathedral!)
            vec2 warp = vec2(
              cwFbm(xz * 0.14 + vec2(3.7, 9.2)),
              cwFbm(xz * 0.14 + vec2(-11.4, 5.1))
            );
            float nLarge = cwFbm(xz * 0.19 + warp * 1.45);
            float nDetail = cwFbm(xz * 0.62 - warp * 0.85);
            float combined = nLarge * 0.72 + nDetail * 0.28;

            // Slightly higher chance of rain dampness in mortar grooves, sunken 3D stones & near outer walls
            float wallBias = smoothstep(5.5, 11.2, abs(xz.x)) * 0.09;
            float creviceBias = smoothstep(0.74, 0.86, tileRough) * 0.07;
            ${
              isFlagstone
                ? `float _baseFloorY = xz.y < -7.4 ? 1.92 : 0.0;
                   float _stoneRelY = worldPos.y - _baseFloorY;
                   // Sunken stones & mortar crevices collect water; raised stone crowns dry slightly faster
                   float heightBias = clamp(-_stoneRelY * 5.2, -0.09, 0.14);`
                : `float heightBias = 0.0;`
            }
            float wetField = combined + wallBias + creviceBias + heightBias;

            float damp = smoothstep(0.46, 0.66, wetField) * uWetness;
            float puddle = smoothstep(0.61, 0.72, wetField) * uWetness;
            return vec2(clamp(damp, 0.0, 1.0), clamp(puddle, 0.0, 1.0));
          }`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 _cwWetColor = sampleCathedralWetness(vCathedralWorldPos, 0.65);
          ${
            isCarpet
              ? `float _edgeWeight = smoothstep(1.05, 1.85, abs(vCathedralWorldPos.x));
                 diffuseColor.rgb *= mix(1.0, 0.66, _cwWetColor.x * _edgeWeight);`
              : `diffuseColor.rgb *= mix(1.0, 0.56, _cwWetColor.x * 0.85 + _cwWetColor.y * 0.15);`
          }`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          vec2 _cwWetRough = sampleCathedralWetness(vCathedralWorldPos, roughnessFactor);
          ${
            isCarpet
              ? `float _cEdge = smoothstep(1.05, 1.85, abs(vCathedralWorldPos.x));
                 float _cDamp = _cwWetRough.x * _cEdge;
                 roughnessFactor = mix(roughnessFactor, 0.34, _cDamp * 0.75);`
              : `roughnessFactor = mix(roughnessFactor, 0.36, _cwWetRough.x * 0.85);
                 roughnessFactor = mix(roughnessFactor, 0.21, _cwWetRough.y);`
          }`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          ${
            isCarpet
              ? ''
              : `vec2 _cwWetNorm = sampleCathedralWetness(vCathedralWorldPos, 0.7);
                 // Standing puddle surface levels out smoothly into calm water
                 normal = normalize(mix(normal, normalize(vNormal), _cwWetNorm.y * 0.82));`
          }`
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          ${
            isCarpet
              ? ''
              : `vec2 _cwWetSpec = sampleCathedralWetness(vCathedralWorldPos, 0.7);
                 float _puddleTint = clamp(_cwWetSpec.x * 0.5 + _cwWetSpec.y * 0.5, 0.0, 1.0);
                 // Soft-compress GGX specular peak before ACES Filmic so wet reflections stay rich sunlight gold instead of bleaching to white!
                 vec3 _ds = reflectedLight.directSpecular;
                 vec3 _dsCompressed = _ds / (vec3(1.0) + _ds * 0.55);
                 vec3 _sunTint = normalize(max(uSunColor, vec3(0.05))) * 1.48;
                 reflectedLight.directSpecular = mix(_ds, _dsCompressed * _sunTint, _puddleTint * 0.92);
                 reflectedLight.indirectSpecular *= mix(vec3(1.0), _sunTint * 0.85, _puddleTint * 0.75);`
          }`
        );
    };
  }

  _initMaterials() {
    const floorMaps = createSandstoneTileMaps();
    const flagstoneMaps = createFlagstoneSlabMaps();
    const wallMaps = createSandstoneMasonryMaps();
    const carpetMaps = createBlueCarpetTextures();
    const stainedGlassTex = createStainedGlassTexture();
    const mistyWindowTex = createMistyWindowTexture();
    const bannerTex = createBannerTexture();

    // Dark damp continuous mortar bed beneath tight 3D flagstone joints (no repeating tile grid underneath!)
    this.matFloor = new THREE.MeshStandardMaterial({
      color: 0x3b2f25,
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.18
    });
    this._injectWorldSpaceWetnessShader(this.matFloor, { isCarpet: false, isFlagstone: false });

    // Physically grounded 3D weathered cathedral flagstone material (uses per-instance color + world-space wetness!)
    this.matFlagstone = new THREE.MeshStandardMaterial({
      map: flagstoneMaps.map,
      normalMap: flagstoneMaps.normalMap,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: flagstoneMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      envMapIntensity: 0.28
    });
    this._injectWorldSpaceWetnessShader(this.matFlagstone, { isCarpet: false, isFlagstone: true });

    this.matStone = new THREE.MeshStandardMaterial({
      map: wallMaps.map,
      bumpMap: wallMaps.bumpMap,
      bumpScale: 0.055,
      roughness: 0.88,
      metalness: 0.03,
      envMapIntensity: 0.35
    });
    applyCeilingBlackFogShader(this.matStone, {
      startY: 7.4,
      endY: 15.6,
      maxOpacity: 1.0,
      timeUniform: this.ceilingFogTime
    });

    this.matStoneTrim = new THREE.MeshStandardMaterial({
      color: 0x9b8368,
      bumpMap: wallMaps.bumpMap,
      bumpScale: 0.038,
      roughness: 0.80,
      metalness: 0.05,
      envMapIntensity: 0.38
    });
    applyCeilingBlackFogShader(this.matStoneTrim, {
      startY: 7.4,
      endY: 15.6,
      maxOpacity: 1.0,
      timeUniform: this.ceilingFogTime
    });

    this.matDarkStone = new THREE.MeshStandardMaterial({
      color: 0x5c4c3d,
      roughness: 0.90,
      metalness: 0.04,
      envMapIntensity: 0.30
    });
    applyCeilingBlackFogShader(this.matDarkStone, {
      startY: 7.0,
      endY: 14.8,
      maxOpacity: 1.0,
      timeUniform: this.ceilingFogTime
    });

    this.matCarpet = new THREE.MeshStandardMaterial({
      map: carpetMaps.map,
      normalMap: carpetMaps.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: carpetMaps.roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.16,
      emissiveMap: carpetMaps.emissiveMap,
      emissive: new THREE.Color(0x45b0de),
      emissiveIntensity: 0.14
    });
    this._injectWorldSpaceWetnessShader(this.matCarpet, { isCarpet: true });

    this.matStainedGlass = new THREE.MeshStandardMaterial({
      map: stainedGlassTex,
      emissiveMap: stainedGlassTex,
      emissive: new THREE.Color(0xffc970),
      emissiveIntensity: 2.2,
      roughness: 0.18,
      metalness: 0.05
    });
    // Let stained-glass lancets & North Rose Window softly pierce through the upper black fog
    applyCeilingBlackFogShader(this.matStainedGlass, {
      startY: 9.2,
      endY: 16.2,
      maxOpacity: 0.38,
      timeUniform: this.ceilingFogTime
    });

    this.mistWindowMat = new THREE.MeshStandardMaterial({
      map: mistyWindowTex,
      emissiveMap: mistyWindowTex,
      emissive: new THREE.Color(0xd0e4f0),
      emissiveIntensity: 1.45,
      roughness: 0.22,
      metalness: 0.04
    });
    applyCeilingBlackFogShader(this.mistWindowMat, {
      startY: 8.8,
      endY: 16.0,
      maxOpacity: 0.44,
      timeUniform: this.ceilingFogTime
    });

    this.matBanner = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide
    });
    applyCeilingBlackFogShader(this.matBanner, {
      startY: 7.8,
      endY: 15.6,
      maxOpacity: 0.94,
      timeUniform: this.ceilingFogTime
    });

    this.matIron = new THREE.MeshStandardMaterial({
      color: 0x2a2d34,
      roughness: 0.45,
      metalness: 0.84
    });

    this.matGold = new THREE.MeshStandardMaterial({
      color: 0xd8b162,
      roughness: 0.32,
      metalness: 0.86
    });

    this.matFlame = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.92
    });
  }

  _mesh(geo, mat, castShadow = true, receiveShadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    return m;
  }

  _sampleCarpetUnderBump(x, z) {
    // Smooth low-frequency floor undulation mirroring the aged 3D cathedral flagstones beneath the runner
    return (
      Math.sin(x * 1.9 + z * 1.35) * 0.0045 +
      Math.cos(x * 3.1 - z * 2.15) * 0.0028 +
      Math.sin(z * 0.65) * 0.003
    );
  }

  _buildWeatheredFlagstones() {
    // 4 sculpted 3D weathered flagstone variants -> entire nave + upper chancel rendered in just 4 draw calls!
    const variantGeos = [
      createWeatheredFlagstoneGeometry(1101),
      createWeatheredFlagstoneGeometry(2203),
      createWeatheredFlagstoneGeometry(3307),
      createWeatheredFlagstoneGeometry(4409)
    ];

    const buckets = [[], [], [], []];
    const rand = mulberry32(9027);
    const palette = [
      new THREE.Color(0xcfa884),
      new THREE.Color(0xc09874),
      new THREE.Color(0xd9b38e),
      new THREE.Color(0xb08a68),
      new THREE.Color(0xc6a17e),
      new THREE.Color(0xa68567)
    ];

    const populateZone = (zMin, zMax, baseY, skipAltarFootprint = false) => {
      const rowDepth = 0.96;
      const colWidth = 1.20;
      const xHalf = this.halfW + 0.85;
      const numRows = Math.ceil((zMax - zMin) / rowDepth);

      for (let r = 0; r < numRows; r++) {
        const zCenter = zMin + (r + 0.5) * rowDepth;
        if (zCenter > zMax + 0.35) continue;

        // Authentic gothic staggered ashlar / running-bond stone offset
        const stagger = (r % 2) * (colWidth * 0.5);
        const startX = -xHalf - colWidth * 0.5 + stagger;

        for (let xCenter = startX; xCenter <= xHalf + colWidth * 0.5; xCenter += colWidth) {
          // Skip solid masonry inside the raised upper altar podium so zero geometry is wasted
          if (skipAltarFootprint && zCenter < -14.15 && Math.abs(xCenter) < 4.7) continue;

          // Flush tightly fitted ashlar slabs (~1.0-1.5cm recessed bevel V-grout, zero wide open gaps!)
          // Slightly overlap lower skirts (1.008) so even tilted/sunken blocks stay tightly joined!
          const sx = colWidth * 1.008;
          const sz = rowDepth * 1.008;
          const sy = 1.0;

          // Macro settling wave + per-stone independent height variation (~1.5-2.6 cm natural historic unevenness!)
          const macroWave =
            Math.sin(xCenter * 0.38 + zCenter * 0.27) * 0.005 +
            Math.cos(xCenter * 0.22 - zCenter * 0.44) * 0.004;
          let heightOffset = macroWave + (rand() - 0.5) * 0.020;

          // Independent subtle settling tilts (0.9° - 1.8°) catching raking sunlight differently on every slab!
          let tiltX = (rand() - 0.5) * 0.032;
          let tiltZ = (rand() - 0.5) * 0.032;
          // CRITICAL: Only flip rectangular (1.20m x 0.96m) slabs by 0° or 180° (NEVER 90°/270°, which leaves 24cm gaps!)
          const rotY = (rand() < 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 0.012;

          // Underneath the royal blue carpet, keep stones slightly lower so the runner drapes over them cleanly without poking
          const underCarpet = Math.abs(xCenter) < 2.02;
          if (underCarpet) {
            heightOffset = Math.min(heightOffset, 0.004) - 0.005;
            tiltX *= 0.45;
            tiltZ *= 0.45;
          }

          // Top surface sits right around baseY (-0.016m .. +0.011m) so character IK feet stay grounded
          const yTop = baseY - 0.003 + heightOffset;

          const baseCol = palette[Math.floor(rand() * palette.length)].clone();
          const lumJitter = 0.90 + rand() * 0.18;
          baseCol.multiplyScalar(lumJitter);

          const variantIdx = Math.floor(rand() * variantGeos.length);
          buckets[variantIdx].push({
            x: xCenter + (rand() - 0.5) * 0.005,
            y: yTop,
            z: zCenter + (rand() - 0.5) * 0.005,
            sx,
            sy,
            sz,
            tiltX,
            rotY,
            tiltZ,
            color: baseCol
          });
        }
      }
    };

    // 1) Lower Nave weathered flagstones (entrance door -> foot of grand staircase)
    populateZone(STAIR_START_Z + 0.02, this.halfL + 0.95, 0.0, false);

    // 2) Elevated Upper Sanctuary Chancel weathered flagstones (top of staircase -> north wall)
    populateZone(-this.halfL - 0.95, STAIR_END_Z - 0.02, CHANCEL_Y, true);

    const dummy = new THREE.Object3D();
    for (let v = 0; v < variantGeos.length; v++) {
      const list = buckets[v];
      if (list.length === 0) continue;

      const inst = new THREE.InstancedMesh(variantGeos[v], this.matFlagstone, list.length);
      inst.castShadow = true;
      inst.receiveShadow = true;

      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        dummy.position.set(it.x, it.y, it.z);
        dummy.rotation.set(it.tiltX, it.rotY, it.tiltZ);
        dummy.scale.set(it.sx, it.sy, it.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, it.color);
      }

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.group.add(inst);
    }
  }

  _buildFloorAndCarpet() {
    const fullW = this.halfW * 2 + 2.4;

    // 1. Dark Damp Mortar Bed beneath Lower Nave 3D Flagstones (sits recessed cleanly at y = -0.048m so sunken slabs never clip)
    const lowerLen = (this.halfL + 1.2) - STAIR_START_Z;
    const lowerFloor = this._mesh(
      new THREE.PlaneGeometry(fullW, lowerLen),
      this.matFloor,
      false,
      true
    );
    lowerFloor.rotation.x = -Math.PI / 2;
    lowerFloor.position.set(0, -0.048, STAIR_START_Z + lowerLen * 0.5);
    this.group.add(lowerFloor);

    // 2. Grand 8-Step Monumental Cathedral Staircase (z = -5.0 -> -9.8, rising cleanly from y = 0.0 to y = 1.92m!)
    for (let i = 0; i < STAIR_STEPS; i++) {
      const stepTopY = (i + 1) * STAIR_STEP_RISE;
      const frontZ = STAIR_START_Z - i * STAIR_STEP_DEPTH;
      const treadCenterZ = frontZ - STAIR_STEP_DEPTH * 0.5;

      // Solid sandstone step block resting firmly down to y=0 (zero under-step light bleed!)
      const stepBlock = this._mesh(
        new THREE.BoxGeometry(fullW, stepTopY, STAIR_STEP_DEPTH + 0.02),
        this.matStone,
        true,
        true
      );
      stepBlock.position.set(0, stepTopY * 0.5, treadCenterZ);
      this.group.add(stepBlock);

      // Subtle carved sandstone stair-nosing lip catching crisp golden sunlight along each tread edge
      const nosing = this._mesh(
        new THREE.BoxGeometry(fullW, 0.055, 0.09),
        this.matStoneTrim,
        true,
        true
      );
      nosing.position.set(0, stepTopY - 0.022, frontZ + 0.015);
      this.group.add(nosing);
    }

    // 3. Elevated Upper Sanctuary Chancel Base & Recessed Mortar Bed (z = -9.8 -> -19.4)
    const upperLen = STAIR_END_Z - (-this.halfL - 1.2);
    const upperBase = this._mesh(
      new THREE.BoxGeometry(fullW, CHANCEL_Y - 0.048, upperLen),
      this.matStone,
      true,
      true
    );
    upperBase.position.set(0, (CHANCEL_Y - 0.048) * 0.5, STAIR_END_Z - upperLen * 0.5);
    this.group.add(upperBase);

    const upperFloorGeo = new THREE.PlaneGeometry(fullW, upperLen);
    const upperFloor = this._mesh(upperFloorGeo, this.matFloor, false, true);
    upperFloor.rotation.x = -Math.PI / 2;
    upperFloor.position.set(0, CHANCEL_Y - 0.044, STAIR_END_Z - upperLen * 0.5);
    this.group.add(upperFloor);

    // 3b. Real 3D Weathered Instanced Flagstones across Lower Nave & Upper Sanctuary Chancel!
    this._buildWeatheredFlagstones();

    // 4. Continuous Seamless Beveled Royal Blue Carpet Runner draping gently over the uneven flagstones & all 8 cathedral steps!
    const carpetW = 3.75;
    const hw = carpetW * 0.5;
    const bevel = 0.055;
    const thick = 0.032;

    // Dense Z stations on lower nave & upper chancel so the carpet softly echoes the uneven stones beneath it
    const zStations = [];
    for (let z = 16.8; z > STAIR_START_Z + 0.15; z -= 0.72) {
      zStations.push(z);
    }
    zStations.push(STAIR_START_Z);
    for (let i = 1; i <= STAIR_STEPS * 2; i++) {
      zStations.push(STAIR_START_Z - (i / (STAIR_STEPS * 2)) * (STAIR_START_Z - STAIR_END_Z));
    }
    for (let z = STAIR_END_Z - 0.65; z > -14.05; z -= 0.72) {
      zStations.push(z);
    }
    zStations.push(-14.15, -14.25, -14.95, -15.05, -16.15);

    // Subdivided cross-section across width so carpet drapes softly across uneven flagstones underneath
    const crossX = [
      -hw,
      -hw + bevel,
      -hw * 0.68,
      -hw * 0.34,
      0.0,
      hw * 0.34,
      hw * 0.68,
      hw - bevel,
      hw
    ];
    const crossCount = crossX.length;
    const crossY = [0.002, thick, thick, thick, thick, thick, thick, thick, 0.002];
    const crossU = crossX.map((cx) => (cx + hw) / carpetW);

    const positions = [];
    const uvs = [];
    const indices = [];
    let arcDist = 0;

    for (let s = 0; s < zStations.length; s++) {
      const z = zStations[s];
      const baseH = this.getHeightAt(0, z);
      const onStairs = z < STAIR_START_Z + 0.05 && z > STAIR_END_Z - 0.05;
      const onPodium = z <= -14.10;
      const clearance = onStairs ? 0.075 : onPodium ? 0.010 : 0.012;
      const yBase = baseH + clearance;

      if (s > 0) {
        const pz = zStations[s - 1];
        const pOnStairs = pz < STAIR_START_Z + 0.05 && pz > STAIR_END_Z - 0.05;
        const pOnPodium = pz <= -14.10;
        const py = this.getHeightAt(0, pz) + (pOnStairs ? 0.075 : pOnPodium ? 0.010 : 0.012);
        arcDist += Math.hypot(z - pz, yBase - py);
      }

      const vCoord = arcDist / 3.85;
      for (let c = 0; c < crossCount; c++) {
        const cx = crossX[c];
        // Subtle organic stone-bump undulation transmitted through heavy woven wool carpet on flagstone zones
        const isEdge = c === 0 || c === crossCount - 1;
        const bump = !onStairs && !onPodium && !isEdge ? this._sampleCarpetUnderBump(cx, z) : 0;
        positions.push(cx, yBase + crossY[c] + bump, z);
        uvs.push(crossU[c], vCoord);
      }

      if (s > 0) {
        const prev = (s - 1) * crossCount;
        const curr = s * crossCount;
        for (let c = 0; c < crossCount - 1; c++) {
          indices.push(prev + c, prev + c + 1, curr + c);
          indices.push(prev + c + 1, curr + c + 1, curr + c);
        }
      }
    }

    const carpetGeo = new THREE.BufferGeometry();
    carpetGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    carpetGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    carpetGeo.setIndex(indices);
    carpetGeo.computeVertexNormals();

    const carpet = this._mesh(carpetGeo, this.matCarpet, false, true);
    this.group.add(carpet);
  }

  _buildColonnadeAndVaults() {
    const pillarH = 12.6;

    for (const side of [-1, 1]) {
      const px = side * NAVE_PILLAR_X;
      for (const pz of PILLAR_Z_POSITIONS) {
        this._buildGothicCompoundPillar(px, pz, pillarH);
        this.pillars.push({ x: px, z: pz, radius: 1.02, height: pillarH });
      }

      // Upper nave clerestory spandrel beam & pointed arches connecting columns along Z
      const upperBeam = this._mesh(
        new THREE.BoxGeometry(1.15, 2.6, this.halfL * 2 + 0.8),
        this.matStone,
        true,
        true
      );
      upperBeam.position.set(px, pillarH + 0.9, 0);
      this.group.add(upperBeam);

      // Decorative stone arch ribs between consecutive pillars
      for (let i = 0; i < PILLAR_Z_POSITIONS.length - 1; i++) {
        const midZ = (PILLAR_Z_POSITIONS[i] + PILLAR_Z_POSITIONS[i + 1]) * 0.5;
        const arch = this._mesh(
          new THREE.TorusGeometry(2.65, 0.34, 8, 20, Math.PI),
          this.matStoneTrim,
          true,
          true
        );
        arch.rotation.y = Math.PI / 2;
        arch.position.set(px, pillarH - 2.35, midZ);
        this.group.add(arch);
      }
    }

    // Soaring transverse ceiling ribs spanning across the nave
    for (const pz of PILLAR_Z_POSITIONS) {
      const naveArch = this._mesh(
        new THREE.TorusGeometry(NAVE_PILLAR_X, 0.42, 8, 26, Math.PI),
        this.matStoneTrim,
        false,
        true
      );
      naveArch.scale.set(1.0, 0.72, 1.0);
      naveArch.position.set(0, pillarH - 0.1, pz);
      this.group.add(naveArch);
    }

    // Vaulted sandstone cathedral roof canopy + opaque upper shadow cap so sunlight enters ONLY via windows!
    const ceiling = this._mesh(
      new THREE.CylinderGeometry(
        this.halfW + 1.4,
        this.halfW + 1.4,
        this.halfL * 2 + 3.0,
        16,
        1,
        true,
        0,
        Math.PI
      ),
      this.matDarkStone,
      true,
      false
    );
    ceiling.rotation.z = Math.PI / 2;
    ceiling.rotation.y = Math.PI / 2;
    ceiling.scale.set(1.0, 0.52, 1.0);
    ceiling.position.set(0, 12.6, 0);
    this.group.add(ceiling);

    // Solid shadow-casting roof deck sealing the top of the cathedral against stray directional light
    const roofDeck = this._mesh(
      new THREE.BoxGeometry(this.halfW * 2 + 4.4, 1.0, this.halfL * 2 + 4.4),
      this.matDarkStone,
      true,
      false
    );
    roofDeck.position.set(0, 16.8, 0);
    this.group.add(roofDeck);
  }

  _buildGothicCompoundPillar(x, z, height) {
    const g = new THREE.Group();
    const baseY = this.getHeightAt(x, z);
    const localH = Math.max(4.0, height - baseY);
    g.position.set(x, baseY, z);

    // Deep foundation skirt when standing on the staircase so the plinth never floats above a lower step!
    if (baseY > 0.05) {
      const foundation = this._mesh(
        new THREE.CylinderGeometry(1.18, 1.24, baseY + 0.2, 8),
        this.matStoneTrim
      );
      foundation.position.y = -(baseY + 0.2) * 0.5;
      g.add(foundation);
    }

    // Molded octagonal gothic plinth base
    const plinth = this._mesh(new THREE.CylinderGeometry(1.06, 1.18, 0.72, 8), this.matStoneTrim);
    plinth.position.y = 0.36;
    g.add(plinth);

    const baseRing = this._mesh(new THREE.TorusGeometry(0.92, 0.13, 8, 16), this.matStoneTrim);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.78;
    g.add(baseRing);

    // Central fluted gothic core shaft
    const shaft = this._mesh(new THREE.CylinderGeometry(0.68, 0.74, localH - 1.5, 12), this.matStone);
    shaft.position.y = 0.75 + (localH - 1.5) * 0.5;
    g.add(shaft);

    // 4 attached gothic colonnette ribs around the shaft
    const ribGeo = new THREE.CylinderGeometry(0.22, 0.24, localH - 1.7, 8);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const rib = this._mesh(ribGeo, this.matStoneTrim);
      rib.position.set(Math.cos(a) * 0.64, 0.8 + (localH - 1.7) * 0.5, Math.sin(a) * 0.64);
      g.add(rib);
    }

    // Carved capital & upper abacus meeting ceiling vaults cleanly at y = height
    const cap = this._mesh(new THREE.CylinderGeometry(1.08, 0.74, 0.82, 8), this.matStoneTrim);
    cap.position.y = localH - 0.55;
    g.add(cap);

    const abacus = this._mesh(new THREE.BoxGeometry(2.15, 0.30, 2.15), this.matStoneTrim);
    abacus.position.y = localH - 0.08;
    g.add(abacus);

    this.group.add(g);
  }

  _buildWallsAndStainedGlass() {
    const wallH = 16.5;
    const wallX = this.halfW + 0.9;
    const wallZ = this.halfL + 0.9;

    // Left Wall (-X): Solid shadow-casting gothic stone wall fitted with recessed cool misty overcast windows (as in reference!)
    const leftWall = this._mesh(
      new THREE.BoxGeometry(1.4, wallH, this.halfL * 2 + 3.0),
      this.matStone,
      true,
      true
    );
    leftWall.position.set(-wallX, wallH * 0.5, 0);
    this.group.add(leftWall);

    // Recessed cool misty arched windows along the left wall (-X), framed by stone sills & ivy curtains!
    for (const wz of this.windowZList) {
      const mWin = new THREE.Group();
      mWin.position.set(-wallX + 0.74, 7.35, wz);

      const pane = this._mesh(new THREE.PlaneGeometry(2.35, 6.2), this.mistWindowMat, false, false);
      pane.rotation.y = Math.PI / 2;
      mWin.add(pane);

      const sill = this._mesh(new THREE.BoxGeometry(0.68, 0.34, 2.8), this.matStoneTrim, true, true);
      sill.position.set(0.16, -3.15, 0);
      const jambL = this._mesh(new THREE.BoxGeometry(0.45, 6.5, 0.28), this.matStoneTrim, true, true);
      jambL.position.set(0.10, 0, -1.28);
      const jambR = this._mesh(new THREE.BoxGeometry(0.45, 6.5, 0.28), this.matStoneTrim, true, true);
      jambR.position.set(0.10, 0, 1.28);
      const archTop = this._mesh(new THREE.TorusGeometry(1.22, 0.22, 8, 16, Math.PI), this.matStoneTrim, false, true);
      archTop.rotation.y = Math.PI / 2;
      archTop.position.set(0.10, 3.05, 0);
      mWin.add(sill, jambL, jambR, archTop);

      // Gentle warm-neutral window bounce inside left window bay (keeps puddle sheen from turning harsh cold white)
      const mistGlow = new THREE.PointLight(0xd9ccb8, 0.55, 7.8, 2.0);
      mistGlow.position.set(1.25, -0.6, 0);
      mWin.add(mistGlow);
      this.mistWindowLights.push(mistGlow);

      this.group.add(mWin);
    }

    // Right Wall (+X): Segmented shadow-casting masonry with REAL physical stained-glass window apertures!
    // Sunlight is blocked by stone piers/spandrels and pours strictly through the 4 tall lancet openings,
    // creating high-contrast bright sunlit patches vs. deep cathedral shadows across the stone floor & blue carpet!
    const winBottomY = 2.4;
    const winTopY = 11.2;
    const winHalfW = 1.32;
    const totalLen = this.halfL * 2 + 3.0;

    // Lower solid dado wall below windows (casts crisp shadow along east side aisle edge)
    const rightDado = this._mesh(
      new THREE.BoxGeometry(1.4, winBottomY, totalLen),
      this.matStone,
      true,
      true
    );
    rightDado.position.set(wallX, winBottomY * 0.5, 0);
    this.group.add(rightDado);

    // Upper solid clerestory header above windows (seals roof shadow!)
    const upperH = wallH - winTopY + 1.0;
    const rightHeader = this._mesh(
      new THREE.BoxGeometry(1.4, upperH, totalLen),
      this.matStone,
      true,
      true
    );
    rightHeader.position.set(wallX, winTopY + upperH * 0.5, 0);
    this.group.add(rightHeader);

    // Solid shadow-casting wall piers between & outside the 4 stained-glass apertures
    const zMin = -this.halfL - 1.5;
    const zMax = this.halfL + 1.5;
    const pierSpans = [
      [zMin, this.windowZList[0] - winHalfW],
      [this.windowZList[0] + winHalfW, this.windowZList[1] - winHalfW],
      [this.windowZList[1] + winHalfW, this.windowZList[2] - winHalfW],
      [this.windowZList[2] + winHalfW, this.windowZList[3] - winHalfW],
      [this.windowZList[3] + winHalfW, zMax]
    ];
    const midWallH = winTopY - winBottomY;
    for (const [z0, z1] of pierSpans) {
      const len = Math.max(0.2, z1 - z0);
      const pier = this._mesh(
        new THREE.BoxGeometry(1.4, midWallH, len),
        this.matStone,
        true,
        true
      );
      pier.position.set(wallX, winBottomY + midWallH * 0.5, (z0 + z1) * 0.5);
      this.group.add(pier);
    }

    // Tall ornate stained-glass lancets fitted inside the 4 open apertures (+ shadow-casting stone mullions!)
    for (const wz of this.windowZList) {
      const winGroup = new THREE.Group();
      winGroup.position.set(wallX - 0.15, (winBottomY + winTopY) * 0.5, wz);

      // Luminous stained glass pane (castShadow=false so sunlight beams straight through!)
      const glass = this._mesh(new THREE.PlaneGeometry(winHalfW * 2, midWallH), this.matStainedGlass, false, false);
      glass.rotation.y = -Math.PI / 2;
      winGroup.add(glass);

      // Recessed stone jambs, sill, Gothic arch lintel & shadow-casting tracery mullions
      const frameL = this._mesh(new THREE.BoxGeometry(1.55, midWallH + 0.3, 0.32), this.matStoneTrim, true, true);
      frameL.position.set(0.05, 0, -winHalfW - 0.12);
      const frameR = this._mesh(new THREE.BoxGeometry(1.55, midWallH + 0.3, 0.32), this.matStoneTrim, true, true);
      frameR.position.set(0.05, 0, winHalfW + 0.12);
      const sill = this._mesh(new THREE.BoxGeometry(1.75, 0.38, winHalfW * 2 + 0.6), this.matStoneTrim, true, true);
      sill.position.set(-0.08, -midWallH * 0.5, 0);
      const lintel = this._mesh(new THREE.TorusGeometry(winHalfW, 0.24, 8, 16, Math.PI), this.matStoneTrim, true, true);
      lintel.rotation.y = Math.PI / 2;
      lintel.position.set(-0.2, midWallH * 0.5 - 0.25, 0);

      // Gothic center mullion & 2 horizontal transoms casting authentic lattice shadows inside the floor light pools!
      const mullion = this._mesh(new THREE.BoxGeometry(0.32, midWallH, 0.15), this.matDarkStone, true, false);
      mullion.position.set(-0.18, 0, 0);
      const transomA = this._mesh(new THREE.BoxGeometry(0.30, 0.14, winHalfW * 2), this.matDarkStone, true, false);
      transomA.position.set(-0.18, -1.35, 0);
      const transomB = this._mesh(new THREE.BoxGeometry(0.30, 0.14, winHalfW * 2), this.matDarkStone, true, false);
      transomB.position.set(-0.18, 1.55, 0);

      winGroup.add(frameL, frameR, sill, lintel, mullion, transomA, transomB);
      this.group.add(winGroup);
    }

    // Wall pilasters along both side walls
    for (const side of [-1, 1]) {
      for (const pz of PILLAR_Z_POSITIONS) {
        const pilaster = this._mesh(
          new THREE.BoxGeometry(1.05, wallH - 1.0, 1.1),
          this.matStoneTrim,
          false,
          true
        );
        pilaster.position.set(side * (wallX - 0.8), (wallH - 1.0) * 0.5, pz);
        this.group.add(pilaster);
      }
    }

    // North Chancel End Wall (-Z) with Grand Gothic Rose Window (castShadow=true seals north shadow)
    const northWall = this._mesh(
      new THREE.BoxGeometry(this.halfW * 2 + 3.0, wallH + 2.0, 1.6),
      this.matStone,
      true,
      true
    );
    northWall.position.set(0, (wallH + 2.0) * 0.5, -wallZ);
    this.group.add(northWall);

    const roseGlass = this._mesh(new THREE.CircleGeometry(3.3, 24), this.matStainedGlass, false, false);
    roseGlass.position.set(0, 9.6, -wallZ + 0.86);
    this.group.add(roseGlass);

    const roseFrame = this._mesh(new THREE.TorusGeometry(3.35, 0.32, 10, 28), this.matStoneTrim, false, true);
    roseFrame.position.set(0, 9.6, -wallZ + 0.92);
    this.group.add(roseFrame);

    // Rose window gothic spoke tracery
    for (let i = 0; i < 6; i++) {
      const spoke = this._mesh(new THREE.BoxGeometry(0.14, 6.5, 0.16), this.matDarkStone, false, false);
      spoke.rotation.z = (i / 6) * Math.PI;
      spoke.position.set(0, 9.6, -wallZ + 0.94);
      this.group.add(spoke);
    }

    // South Entrance Wall (+Z) with Great Oak & Iron Cathedral Doors (castShadow=true seals south shadow)
    const southWall = this._mesh(
      new THREE.BoxGeometry(this.halfW * 2 + 3.0, wallH + 2.0, 1.6),
      this.matStone,
      true,
      true
    );
    southWall.position.set(0, (wallH + 2.0) * 0.5, wallZ);
    this.group.add(southWall);

    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x3b2618,
      roughness: 0.86,
      metalness: 0.08
    });
    const door = this._mesh(new THREE.BoxGeometry(4.4, 6.6, 0.35), doorMat, false, true);
    door.position.set(0, 3.3, wallZ - 0.82);
    this.group.add(door);

    const doorArch = this._mesh(new THREE.TorusGeometry(2.35, 0.36, 8, 20, Math.PI), this.matStoneTrim, false, true);
    doorArch.position.set(0, 6.4, wallZ - 0.85);
    this.group.add(doorArch);
  }

  _buildBannersAndSconces() {
    // Tall royal cobalt hanging banners mounted strictly outside pillar & pilaster radii (zero geometry clipping!)
    const bannerGeo = new THREE.PlaneGeometry(1.38, 4.7, 4, 12);
    bannerGeo.translate(0, -2.35, 0);

    const bannerPlacements = [
      // Mounted high on upper left pillars (below capital, clear of climbing ivy & left misty windows, matching reference!)
      { x: -NAVE_PILLAR_X + 1.22, y: 10.75, z: -6.6, rotY: Math.PI / 2, armLen: 0.42 },
      { x: -NAVE_PILLAR_X + 1.22, y: 10.75, z: 0.0, rotY: Math.PI / 2, armLen: 0.42 },
      { x: -NAVE_PILLAR_X + 1.22, y: 10.75, z: 6.6, rotY: Math.PI / 2, armLen: 0.42 },
      // Flanking the north sanctuary chancel cleanly forward of the north stone wall
      { x: -4.4, y: 9.1, z: -this.halfL + 0.68, rotY: 0, armLen: 0.46 },
      { x: 4.4, y: 9.1, z: -this.halfL + 0.68, rotY: 0, armLen: 0.46 }
    ];

    bannerPlacements.forEach((p, idx) => {
      const holder = new THREE.Group();
      holder.position.set(p.x, p.y, p.z);
      holder.rotation.y = p.rotY;

      // Horizontal gilded crossbar + rear forged iron mounting bracket anchoring cleanly into stone
      const bar = this._mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.62, 8), this.matGold, false, false);
      bar.rotation.z = Math.PI / 2;
      holder.add(bar);

      const bracket = this._mesh(
        new THREE.BoxGeometry(0.08, 0.08, p.armLen),
        this.matIron,
        false,
        false
      );
      bracket.position.set(0, 0, -p.armLen * 0.5);
      holder.add(bracket);

      const cloth = this._mesh(bannerGeo, this.matBanner, true, true);
      holder.add(cloth);
      this.banners.push({ mesh: cloth, phase: idx * 1.17 });
      this.group.add(holder);
    });

    // Iron wall brazier sconces mounted cleanly outside column colonnette radius with forged iron arms
    const sconceZ = [-6.6, 6.6];
    for (const side of [-1, 1]) {
      for (const sz of sconceZ) {
        const sx = side * (NAVE_PILLAR_X - 1.12);
        const arm = this._mesh(new THREE.BoxGeometry(0.46, 0.06, 0.06), this.matIron, false, false);
        arm.position.set(sx + side * 0.22, 2.98, sz);
        this.group.add(arm);

        const bowl = this._mesh(new THREE.CylinderGeometry(0.24, 0.12, 0.24, 8), this.matIron, false, false);
        bowl.position.set(sx, 3.08, sz);
        this.group.add(bowl);

        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 7), this.matFlame);
        flame.position.set(sx, 3.36, sz);
        this.group.add(flame);
        this.sconceFlames.push({ mesh: flame, phase: sx + sz });

        const light = new THREE.PointLight(0xff9c45, 1.8, 10.5, 1.7);
        light.position.set(sx - side * 0.22, 3.48, sz);
        this.group.add(light);
        this.sconceLights.push({ light, baseIntensity: 1.8, phase: sx * 0.7 + sz });
      }
    }
  }

  _buildContactShadows() {
    // Grounded Contact-Shadow / Ambient Occlusion decals anchoring pillars, walls & stairs to exact floor elevations
    const radialTex = createContactShadowTexture();
    const radialMat = new THREE.MeshBasicMaterial({
      map: radialTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });

    const pillarAoGeo = new THREE.PlaneGeometry(5.1, 5.1);
    for (const p of this.pillars) {
      if (p.z < STAIR_START_Z && p.z > STAIR_END_Z) continue;
      const decal = new THREE.Mesh(pillarAoGeo, radialMat);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(p.x, this.getHeightAt(p.x, p.z) + 0.020, p.z);
      this.group.add(decal);
    }

    // Soft ambient occlusion strips along lower nave & upper chancel wall-floor baseboards
    const linearTex = createLinearAoTexture();
    const linearMat = new THREE.MeshBasicMaterial({
      map: linearTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });

    const lowerLen = (this.halfL + 0.5) - STAIR_START_Z;
    const lowerSideAoGeo = new THREE.PlaneGeometry(lowerLen, 2.2);
    for (const side of [-1, 1]) {
      const ao = new THREE.Mesh(lowerSideAoGeo, linearMat);
      ao.rotation.x = -Math.PI / 2;
      ao.rotation.z = side * -Math.PI / 2;
      ao.position.set(side * (this.halfW - 0.9), 0.018, STAIR_START_Z + lowerLen * 0.5);
      this.group.add(ao);
    }

    // Soft contact AO along the foot of the grand staircase (z = -5.0)
    const stairFootAo = new THREE.Mesh(new THREE.PlaneGeometry(this.halfW * 2, 1.8), linearMat);
    stairFootAo.rotation.x = -Math.PI / 2;
    stairFootAo.position.set(0, 0.019, STAIR_START_Z + 0.85);
    this.group.add(stairFootAo);

    const endAoGeo = new THREE.PlaneGeometry(this.halfW * 2 + 1.0, 2.0);
    const southAo = new THREE.Mesh(endAoGeo, linearMat);
    southAo.rotation.x = -Math.PI / 2;
    southAo.rotation.z = Math.PI;
    southAo.position.set(0, 0.018, this.halfL - 0.85);
    this.group.add(southAo);

    // Contact AO around the elevated Altar podium base on the upper chancel
    const daisAo = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 2.0), linearMat);
    daisAo.rotation.x = -Math.PI / 2;
    daisAo.position.set(0, CHANCEL_Y + 0.020, -13.3);
    this.group.add(daisAo);
  }

  setWetness(amount = 0.72) {
    this.wetness = THREE.MathUtils.clamp(amount, 0, 1);
    this.wetUniforms.uWetness.value = this.wetness;
  }

  setMistWindowIntensity(intensity = 1.0) {
    const val = THREE.MathUtils.clamp(intensity, 0, 2.5);
    if (this.mistWindowMat) {
      this.mistWindowMat.emissiveIntensity = 1.45 * val;
    }
    for (const l of this.mistWindowLights) {
      l.intensity = 0.55 * val;
    }
  }

  _buildSanctuaryAltar() {
    // Ceremonial 2-step Altar Podium rising ABOVE the 1.92m elevated Chancel up to y = 2.36m!
    const step1 = this._mesh(new THREE.BoxGeometry(10.0, 0.22, 4.2), this.matStoneTrim, true, true);
    step1.position.set(0, CHANCEL_Y + 0.11, -16.25);
    this.group.add(step1);

    const step2 = this._mesh(new THREE.BoxGeometry(8.2, 0.22, 3.3), this.matStoneTrim, true, true);
    step2.position.set(0, ALTAR_STEP1_Y + 0.11, -16.65);
    this.group.add(step2);

    const baseY = ALTAR_PODIUM_Y;

    // Ornate Knight Sanctuary Altar Shrine sitting majestically high above the cathedral nave!
    const altarBase = this._mesh(new THREE.BoxGeometry(3.0, 1.15, 1.25), this.matStoneTrim, true, true);
    altarBase.position.set(0, baseY + 0.575, -16.65);
    this.group.add(altarBase);

    const altarCloth = this._mesh(new THREE.BoxGeometry(1.55, 1.18, 1.30), this.matCarpet, false, true);
    altarCloth.position.set(0, baseY + 0.575, -16.65);
    this.group.add(altarCloth);

    // Coiled Sanctuary Greatsword plunged into the golden chalice brazier
    const chalice = this._mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.46, 10), this.matGold);
    chalice.position.set(0, baseY + 1.38, -16.65);
    this.group.add(chalice);

    const swordBlade = this._mesh(new THREE.BoxGeometry(0.07, 1.42, 0.16), this.matIron);
    swordBlade.position.set(0, baseY + 2.08, -16.65);
    swordBlade.rotation.z = 0.08;
    this.group.add(swordBlade);

    const swordGuard = this._mesh(new THREE.BoxGeometry(0.08, 0.08, 0.54), this.matGold);
    swordGuard.position.set(0.04, baseY + 2.42, -16.65);
    swordGuard.rotation.z = 0.08;
    this.group.add(swordGuard);

    // Twin flanking gilded sanctuary braziers framing the elevated altar
    for (const side of [-1, 1]) {
      const ped = this._mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.05, 8), this.matStoneTrim, true, true);
      ped.position.set(side * 3.1, baseY + 0.525, -15.85);
      this.group.add(ped);

      const bowl = this._mesh(new THREE.CylinderGeometry(0.36, 0.20, 0.26, 8), this.matIron);
      bowl.position.set(side * 3.1, baseY + 1.15, -15.85);
      this.group.add(bowl);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 7), this.matFlame);
      flame.position.set(side * 3.1, baseY + 1.48, -15.85);
      this.group.add(flame);
      this.sconceFlames.push({ mesh: flame, phase: side * 2.1 });
    }

    // Glowing sanctuary grace ring on the high altar podium in front of the altar
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe090,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.shrineRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.18, 32), ringMat);
    this.shrineRingMesh.rotation.x = -Math.PI / 2;
    this.shrineRingMesh.position.set(0, baseY + 0.03, -15.4);
    this.group.add(this.shrineRingMesh);

    this.shrineGlowLight = new THREE.PointLight(0xffcf70, 3.2, 14.0, 1.5);
    this.shrineGlowLight.position.set(0, baseY + 2.0, -16.0);
    this.group.add(this.shrineGlowLight);
  }

  // Trace ray from window aperture point P0 along unit direction D, stopping strictly at the floor/elevated chancel OR inside walls!
  _clipSunRayToCathedral(p0, dir, outEnd) {
    const minX = -this.halfW + 0.08;
    const minZ = -this.halfL + 0.08;
    const maxZ = this.halfL - 0.08;

    let tMax = 60.0;
    if (dir.x < -1e-4) tMax = Math.min(tMax, (minX - p0.x) / dir.x);
    if (dir.z < -1e-4) tMax = Math.min(tMax, (minZ - p0.z) / dir.z);
    if (dir.z > 1e-4) tMax = Math.min(tMax, (maxZ - p0.z) / dir.z);
    if (dir.y < -1e-4) tMax = Math.min(tMax, (0.025 - p0.y) / dir.y);
    tMax = Math.max(0.1, tMax);

    // Refine floor/staircase intersection via binary search against getHeightAt(x, z) so beams stop flush on the elevated chancel & stairs!
    let tHit = tMax;
    const endX = p0.x + dir.x * tMax;
    const endY = p0.y + dir.y * tMax;
    const endZ = p0.z + dir.z * tMax;
    if (endY < this.getHeightAt(endX, endZ) + 0.03) {
      let lo = 0.05;
      let hi = tMax;
      for (let k = 0; k < 8; k++) {
        const mid = (lo + hi) * 0.5;
        const mx = p0.x + dir.x * mid;
        const my = p0.y + dir.y * mid;
        const mz = p0.z + dir.z * mid;
        if (my <= this.getHeightAt(mx, mz) + 0.025) hi = mid;
        else lo = mid;
      }
      tHit = hi;
    }

    outEnd.set(
      p0.x + dir.x * tHit,
      p0.y + dir.y * tHit,
      p0.z + dir.z * tHit
    );
    return tHit;
  }

  // Build exact full-height (8.8m) wall-clipped volumetric sunbeam prism for one stained-glass window!
  // Every ribbon starts flush on the inner window pane (x = +halfW) and travels strictly along sun ray D until hitting floor/wall.
  _buildWindowBeamGeometry(wz, dir) {
    const x0 = this.halfW + 0.02;
    const winBottomY = 2.4;
    const winTopY = 11.2;
    const winHalfW = 1.28;

    const positions = [];
    const uvs = [];
    const indices = [];
    let vCount = 0;

    const pA0 = new THREE.Vector3();
    const pB0 = new THREE.Vector3();
    const pA1 = new THREE.Vector3();
    const pB1 = new THREE.Vector3();

    const addRibbon = (a0, b0) => {
      // Subdivide ribbon into 6 segments across the span so rays that hit the opposite wall vs. floor clip smoothly!
      const steps = 6;
      const baseIdx = vCount;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        pA0.lerpVectors(a0, b0, u);
        this._clipSunRayToCathedral(pA0, dir, pA1);
        positions.push(pA0.x, pA0.y, pA0.z);
        uvs.push(u, 0.0);
        positions.push(pA1.x, pA1.y, pA1.z);
        uvs.push(u, 1.0);
        vCount += 2;
      }
      for (let i = 0; i < steps; i++) {
        const i0 = baseIdx + i * 2;
        const i1 = i0 + 1;
        const i2 = i0 + 2;
        const i3 = i0 + 3;
        indices.push(i0, i1, i2);
        indices.push(i2, i1, i3);
      }
    };

    // 1) 4 Vertical full-height sheets (spanning y = 2.4m -> 11.2m across the window width!)
    //    Gives full 8.8m vertical height matching the stained-glass window when viewed down the nave!
    for (const zFrac of [-0.88, -0.30, 0.30, 0.88]) {
      const z = wz + zFrac * winHalfW;
      addRibbon(
        new THREE.Vector3(x0, winBottomY, z),
        new THREE.Vector3(x0, winTopY, z)
      );
    }

    // 2) 4 Horizontal sheets across window width (z = wz ± 1.28m) distributed from bottom to top of window
    //    Gives full volumetric body when viewed from above or side angles!
    for (const yFrac of [0.06, 0.35, 0.66, 0.94]) {
      const y = THREE.MathUtils.lerp(winBottomY, winTopY, yFrac);
      addRibbon(
        new THREE.Vector3(x0, y, wz - winHalfW),
        new THREE.Vector3(x0, y, wz + winHalfW)
      );
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Build exact projected floor quadrilateral matching the 4 corners of the stained-glass window along ray D!
  _buildFloorPoolGeometry(wz, dir) {
    const x0 = this.halfW + 0.02;
    const winBottomY = 2.4;
    const winTopY = 11.2;
    const winHalfW = 1.28;

    const projectToFloor = (y0, z0) => {
      const p0 = new THREE.Vector3(x0, y0, z0);
      const out = new THREE.Vector3();
      this._clipSunRayToCathedral(p0, dir, out);
      out.y = this.getHeightAt(out.x, out.z) + 0.045;
      return out;
    };

    const cBL = projectToFloor(winBottomY, wz - winHalfW);
    const cBR = projectToFloor(winBottomY, wz + winHalfW);
    const cTL = projectToFloor(winTopY, wz - winHalfW);
    const cTR = projectToFloor(winTopY, wz + winHalfW);

    const positions = new Float32Array([
      cBL.x, cBL.y, cBL.z,
      cTL.x, cTL.y, cTL.z,
      cTR.x, cTR.y, cTR.z,
      cBR.x, cBR.y, cBR.z
    ]);
    const uvs = new Float32Array([
      0, 0,
      1, 0,
      1, 1,
      0, 1
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.computeVertexNormals();
    return geo;
  }

  _buildGodRays() {
    const poolFrag = /* glsl */ `
      uniform float uIntensity;
      uniform vec3 uColorWarm;
      uniform vec3 uColorCore;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float edgeX = 1.0 - smoothstep(0.65, 1.0, abs(p.x));
        float edgeY = 1.0 - smoothstep(0.65, 1.0, abs(p.y));
        float mask = edgeX * edgeY;
        float mullion = smoothstep(0.02, 0.07, abs(p.y));
        float transom = smoothstep(0.02, 0.06, abs(p.x - 0.18)) * smoothstep(0.02, 0.06, abs(p.x + 0.34));
        float tracery = 0.74 + 0.26 * mullion * transom;
        vec3 col = mix(uColorWarm, uColorCore, smoothstep(0.85, 0.0, length(p * vec2(0.8, 1.1))));
        float alpha = mask * tracery * 0.24 * uIntensity;
        gl_FragColor = vec4(col, alpha);
      }
    `;

    for (const wz of this.windowZList) {
      const mat = createGodRayMaterial();
      this.godRayMaterials.push(mat);

      const beamMesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      beamMesh.userData.windowZ = wz;
      beamMesh.frustumCulled = false;
      this.group.add(beamMesh);
      this.godRayGroups.push(beamMesh);

      const poolMat = new THREE.ShaderMaterial({
        uniforms: {
          uIntensity: { value: 0.34 },
          uColorWarm: { value: new THREE.Color(0xffbd57) },
          uColorCore: { value: new THREE.Color(0xffe69e) }
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: poolFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
      const poolMesh = new THREE.Mesh(new THREE.BufferGeometry(), poolMat);
      poolMesh.userData.windowZ = wz;
      poolMesh.frustumCulled = false;
      this.group.add(poolMesh);
      this.floorPoolMaterials.push(poolMat);
      this.floorPoolMeshes.push(poolMesh);
    }

    this.syncSunProjection(31, 18);
  }

  // Layered drifting black mist veils hanging beneath the cathedral vault so the apex sits in deep obsidian darkness
  // while the North Rose Window and stained-glass sunbeams softly pierce through the lower tendrils!
  _buildCeilingBlackMist() {
    const mistVert = /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `;

    const mistFrag = /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uSeed;
      uniform float uWindowCutout;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float cmHash(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float cmNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(cmHash(i + vec2(0.0, 0.0)), cmHash(i + vec2(1.0, 0.0)), u.x),
          mix(cmHash(i + vec2(0.0, 1.0)), cmHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float cmFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * cmNoise(p);
          p = rot * p * 2.02 + vec2(13.7, 29.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = vWorldPos.xz * 0.11 + vec2(uSeed * 3.1, uSeed * 5.7);
        vec2 drift1 = vec2(uTime * 0.024, -uTime * 0.032);
        vec2 drift2 = vec2(-uTime * 0.018, uTime * 0.022);
        float w = cmFbm(p + drift1);
        float smoke = cmFbm(p * 1.45 + vec2(w * 1.2, -w * 0.9) + drift2);

        // Wispy cloud density on lower layers, thickening into near-solid obsidian veil toward the ceiling apex
        float cloud = mix(smoothstep(0.24, 0.78, smoke), 0.72 + 0.28 * smoke, smoothstep(0.32, 0.82, uOpacity));

        // Soft edge feather near walls
        float edgeX = smoothstep(0.0, 0.07, vUv.x) * smoothstep(1.0, 0.93, vUv.x);
        float edgeY = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y);

        // Gently part lower mist tendrils directly in front of the North Rose Window & right-wall stained glass
        float roseClear = smoothstep(-14.6, -18.2, vWorldPos.z) * (1.0 - smoothstep(1.8, 4.4, abs(vWorldPos.x)));
        float sideClear = smoothstep(8.6, 11.4, vWorldPos.x);
        float windowFade = 1.0 - clamp(roseClear * 0.62 + sideClear * 0.40, 0.0, 0.72) * uWindowCutout;

        float alpha = clamp(cloud * edgeX * edgeY * uOpacity * windowFade, 0.0, 0.94);
        // Pitch-black / deep charcoal-obsidian upper cathedral mist
        vec3 col = vec3(0.008, 0.009, 0.014);
        gl_FragColor = vec4(col, alpha);
      }
    `;

    const layers = [
      { y: 9.2, opacity: 0.16, seed: 1.3, cutout: 1.0 },
      { y: 10.6, opacity: 0.28, seed: 4.7, cutout: 0.85 },
      { y: 12.0, opacity: 0.44, seed: 8.2, cutout: 0.55 },
      { y: 13.4, opacity: 0.64, seed: 12.6, cutout: 0.25 },
      { y: 14.8, opacity: 0.86, seed: 17.9, cutout: 0.0 }
    ];

    const spanW = this.halfW * 2 + 1.6;
    const spanL = this.halfL * 2 + 1.6;
    const planeGeo = new THREE.PlaneGeometry(spanW, spanL, 1, 1);

    for (const layer of layers) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: this.ceilingFogTime,
          uOpacity: { value: layer.opacity },
          uSeed: { value: layer.seed },
          uWindowCutout: { value: layer.cutout }
        },
        vertexShader: mistVert,
        fragmentShader: mistFrag,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(0, layer.y, 0);
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.ceilingMistMaterials.push(mat);
    }
  }

  syncSunProjection(elevationDeg = 31, azimuthDeg = 18) {
    const elev = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(elevationDeg, 16, 72));
    const azim = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(azimuthDeg, -45, 45));

    // EXACT unit ray direction D = -normalize(sunLight.position) matching CathedralAtmosphere.setSunAngle()!
    const dir = new THREE.Vector3(
      -Math.cos(azim) * Math.cos(elev),
      -Math.sin(elev),
      -Math.sin(azim) * Math.cos(elev)
    ).normalize();

    for (const beamMesh of this.godRayGroups) {
      const wz = beamMesh.userData.windowZ;
      const nextGeo = this._buildWindowBeamGeometry(wz, dir);
      beamMesh.geometry?.dispose?.();
      beamMesh.geometry = nextGeo;
    }

    for (const poolMesh of this.floorPoolMeshes) {
      const wz = poolMesh.userData.windowZ;
      const nextGeo = this._buildFloorPoolGeometry(wz, dir);
      poolMesh.geometry?.dispose?.();
      poolMesh.geometry = nextGeo;
    }
  }

  setGodRayIntensity(intensity) {
    const val = THREE.MathUtils.clamp(intensity, 0, 2.5);
    for (const mat of this.godRayMaterials) {
      mat.uniforms.uIntensity.value = val;
    }
  }

  setWindowPoolIntensity(intensity) {
    const val = THREE.MathUtils.clamp(intensity, 0, 2.5);
    for (const mat of this.floorPoolMaterials) {
      mat.uniforms.uIntensity.value = val;
    }
  }

  setSconceIntensity(intensity) {
    this.sconceIntensityMult = THREE.MathUtils.clamp(intensity, 0, 3.0);
  }

  // Shifts cathedral stone walls, pillars, trims & ceiling from warm sandstone (0.0)
  // toward cool gothic slate-blue / limestone gray-blue (1.0)
  setWallCoolness(amount = 0.22) {
    const t = THREE.MathUtils.clamp(amount, 0, 1);
    const warmStone = new THREE.Color(0xffffff);
    const coolStone = new THREE.Color(0x6c88ad);
    this.matStone.color.copy(warmStone).lerp(coolStone, t);

    const warmTrim = new THREE.Color(0xb29472);
    const coolTrim = new THREE.Color(0x5d7698);
    this.matStoneTrim.color.copy(warmTrim).lerp(coolTrim, t);

    const warmDark = new THREE.Color(0x745f4a);
    const coolDark = new THREE.Color(0x36475e);
    this.matDarkStone.color.copy(warmDark).lerp(coolDark, t);
  }

  // Synchronizes volumetric god-rays, floor pools & wet puddle specular tint with directional sunlight warmth (0..1)
  setSunWarmth(amount = 0.58) {
    const t = THREE.MathUtils.clamp(amount, 0, 1);
    const rayCool = new THREE.Color(0xeef4ff);
    const rayGold = new THREE.Color(0xffdba0);
    const rayAmber = new THREE.Color(0xff963b);
    const rayCol = t < 0.5
      ? rayCool.clone().lerp(rayGold, t * 2)
      : rayGold.clone().lerp(rayAmber, (t - 0.5) * 2);

    this.wetUniforms.uSunColor.value.copy(rayCol);

    for (const mat of this.godRayMaterials) {
      mat.uniforms.uColor.value.copy(rayCol);
    }

    const poolWarm = t < 0.5
      ? new THREE.Color(0xdbe9ff).lerp(new THREE.Color(0xffbd57), t * 2)
      : new THREE.Color(0xffbd57).lerp(new THREE.Color(0xff741c), (t - 0.5) * 2);
    const poolCore = t < 0.5
      ? new THREE.Color(0xf6f9ff).lerp(new THREE.Color(0xffe69e), t * 2)
      : new THREE.Color(0xffe69e).lerp(new THREE.Color(0xffb452), (t - 0.5) * 2);

    for (const mat of this.floorPoolMaterials) {
      mat.uniforms.uColorWarm.value.copy(poolWarm);
      mat.uniforms.uColorCore.value.copy(poolCore);
    }
  }

  update(dt, elapsedTime) {
    this.ceilingFogTime.value = elapsedTime;
    for (const b of this.banners) {
      b.mesh.rotation.x = Math.sin(elapsedTime * 1.15 + b.phase) * 0.038 + 0.02;
    }
    for (const f of this.sconceFlames) {
      const pulse = 0.88 + Math.sin(elapsedTime * 9.5 + f.phase) * 0.14;
      f.mesh.scale.set(1.0, pulse, 1.0);
    }
    for (const l of this.sconceLights) {
      l.light.intensity =
        l.baseIntensity * this.sconceIntensityMult * (0.88 + Math.sin(elapsedTime * 8.2 + l.phase) * 0.12);
    }
    for (const mat of this.godRayMaterials) {
      mat.uniforms.uTime.value = elapsedTime;
    }
    if (this.shrineRingMesh) {
      const s = 1.0 + Math.sin(elapsedTime * 2.4) * 0.04;
      this.shrineRingMesh.scale.set(s, s, 1);
      this.shrineRingMesh.material.opacity = 0.34 + Math.sin(elapsedTime * 2.4) * 0.12;
    }
  }

  getHeightAt(x, z) {
    // 1. Lower Nave (Entrance door +18.2m -> 2/3 mark at z = -5.0m)
    if (z >= STAIR_START_Z) return 0.0;

    // 2. Grand 8-Step Staircase (smooth continuous climb ramp from y = 0.0 to y = 1.92m for buttery IK footwork!)
    if (z > STAIR_END_Z) {
      const t = (STAIR_START_Z - z) / (STAIR_START_Z - STAIR_END_Z);
      return t * CHANCEL_Y;
    }

    // 3. High Altar Podium steps atop the elevated Chancel
    if (z <= -15.0 && Math.abs(x) <= 4.1) return ALTAR_PODIUM_Y;
    if (z <= -14.15 && Math.abs(x) <= 5.0) return ALTAR_STEP1_Y;

    // 4. Elevated Upper Sanctuary Chancel (y = 1.92m)
    return CHANCEL_Y;
  }

  getNormalAt(_x, z, target = new THREE.Vector3()) {
    // Return exact inclined staircase normal so PlayerController & IK lean naturally while ascending/descending!
    if (z < STAIR_START_Z && z > STAIR_END_Z) {
      const rise = CHANCEL_Y;
      const run = STAIR_START_Z - STAIR_END_Z; // 4.8m
      const invLen = 1.0 / Math.hypot(rise, run);
      return target.set(0, run * invLen, rise * invLen);
    }
    return target.set(0, 1, 0);
  }

  isNearSanctuary(pos) {
    const dx = pos.x - this.shrinePosition.x;
    const dz = pos.z - this.shrinePosition.z;
    return dx * dx + dz * dz <= 3.1 * 3.1;
  }

  getBonfireRespawnSpot() {
    return {
      position: new THREE.Vector3(0, 0, 11.2),
      yaw: Math.PI
    };
  }

  resolveEntityCollision(pos, entityRadius = 0.5, velocity = null) {
    const result = { hitWall: false, hitPillar: false, normalX: 0, normalZ: 0 };

    const maxX = this.halfW - entityRadius;
    const maxZ = this.halfL - entityRadius;
    const minZ = -this.halfL + entityRadius + 1.9; // Leave room for altar table

    if (pos.x > maxX) {
      pos.x = maxX;
      result.hitWall = true;
      result.normalX = -1;
      if (velocity && velocity.x > 0) velocity.x = 0;
    } else if (pos.x < -maxX) {
      pos.x = -maxX;
      result.hitWall = true;
      result.normalX = 1;
      if (velocity && velocity.x < 0) velocity.x = 0;
    }

    if (pos.z > maxZ) {
      pos.z = maxZ;
      result.hitWall = true;
      result.normalZ = -1;
      if (velocity && velocity.z > 0) velocity.z = 0;
    } else if (pos.z < minZ) {
      pos.z = minZ;
      result.hitWall = true;
      result.normalZ = 1;
      if (velocity && velocity.z < 0) velocity.z = 0;
    }

    // Compound gothic column collisions
    for (const p of this.pillars) {
      const dx = pos.x - p.x;
      const dz = pos.z - p.z;
      const minDist = p.radius + entityRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const nz = dz / dist;
        pos.x = p.x + nx * minDist;
        pos.z = p.z + nz * minDist;
        result.hitPillar = true;
        result.normalX = nx;
        result.normalZ = nz;
        if (velocity) {
          const vn = velocity.x * nx + velocity.z * nz;
          if (vn < 0) {
            velocity.x -= nx * vn;
            velocity.z -= nz * vn;
          }
        }
      }
    }

    return result;
  }

  resolveCameraPosition(origin, desiredPos, outPos) {
    outPos.copy(desiredPos);

    const pad = 0.45;
    outPos.x = THREE.MathUtils.clamp(outPos.x, -this.halfW + pad, this.halfW - pad);
    outPos.z = THREE.MathUtils.clamp(outPos.z, -this.halfL + pad, this.halfL - pad);
    outPos.y = Math.max(this.getHeightAt(outPos.x, outPos.z) + 0.45, Math.min(13.8, outPos.y));

    // Prevent camera from hiding inside a gothic pillar along the segment from origin -> outPos
    const segX = outPos.x - origin.x;
    const segZ = outPos.z - origin.z;
    const segLenSq = segX * segX + segZ * segZ;
    if (segLenSq > 0.01) {
      let bestT = 1.0;
      for (const p of this.pillars) {
        const r = p.radius + 0.32;
        const fx = origin.x - p.x;
        const fz = origin.z - p.z;
        const b = 2 * (fx * segX + fz * segZ);
        const c = fx * fx + fz * fz - r * r;
        const disc = b * b - 4 * segLenSq * c;
        if (disc >= 0) {
          const t = (-b - Math.sqrt(disc)) / (2 * segLenSq);
          if (t > 0.05 && t < bestT) {
            bestT = Math.max(0.22, t - 0.04);
          }
        }
      }
      if (bestT < 1.0) {
        outPos.x = origin.x + segX * bestT;
        outPos.z = origin.z + segZ * bestT;
        outPos.y = THREE.MathUtils.lerp(origin.y, outPos.y, bestT);
      }
    }

    return outPos;
  }
}
