import * as THREE from 'three';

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

// High-detail alpha-cutout ivy leaf cluster texture (natural varied woodland greens)
function createIvyLeafTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const drawLeaf = (cx, cy, r, angle, colA, colB) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, colA);
    g.addColorStop(1, colB);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 0.85, -r * 0.55, r * 0.95, r * 0.2, 0, r * 0.95);
    ctx.bezierCurveTo(-r * 0.95, r * 0.2, -r * 0.85, -r * 0.55, 0, -r);
    ctx.closePath();
    ctx.fill();

    // Central pale leaf vein
    ctx.strokeStyle = 'rgba(178, 214, 118, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.75);
    ctx.lineTo(0, r * 0.72);
    ctx.stroke();
    ctx.restore();
  };

  drawLeaf(44, 48, 26, -0.55, '#5b8234', '#2e4a1b');
  drawLeaf(84, 52, 24, 0.62, '#69943b', '#33521e');
  drawLeaf(64, 78, 28, 0.08, '#4e732c', '#253d16');
  drawLeaf(62, 34, 22, -0.1, '#78a446', '#3d5e22');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Tapered woodland fern frond texture (alpha cutout)
function createFernFrondTexture() {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Central stem
  ctx.strokeStyle = '#385422';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h);
  ctx.lineTo(w * 0.5, 16);
  ctx.stroke();

  // Alternating fern leaflets tapering toward tip
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const y = h - 24 - t * (h - 48);
    const len = (1 - t * 0.78) * 50;
    const thick = (1 - t * 0.55) * 9;
    const green = i % 2 === 0 ? '#4d732b' : '#5e8834';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(w * 0.5, y);
      ctx.rotate(side * -0.35);
      ctx.fillStyle = green;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * len * 0.55, -thick, side * len, -thick * 0.25);
      ctx.quadraticCurveTo(side * len * 0.5, thick * 0.7, 0, thick * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Organic mottled damp moss patch decal texture for stone bases & wall crevices
function createMossPatchTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(8421);

  for (let i = 0; i < 180; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.75) * size * 0.42;
    const x = size * 0.5 + Math.cos(ang) * dist;
    const y = size * 0.5 + Math.sin(ang) * dist;
    const r = 8 + rand() * 26;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const bright = rand() > 0.45;
    g.addColorStop(0, bright ? 'rgba(72, 102, 42, 0.42)' : 'rgba(42, 66, 26, 0.48)');
    g.addColorStop(1, 'rgba(42, 66, 26, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Builds GPU-instanced overgrown cathedral ivy vines spiraling up pillars,
// hanging from window sills, lush base ferns, and damp stone moss patches!
export class CathedralFoliage {
  constructor(parentGroup, { pillars, halfW, halfL, windowZList, getHeightAt = () => 0, applyCeilingFog = null }) {
    this.group = new THREE.Group();
    this.group.name = 'OvergrownCathedralFoliage';
    parentGroup.add(this.group);

    this.rand = mulberry32(20261229);
    this.pillars = pillars;
    this.halfW = halfW;
    this.halfL = halfL;
    this.windowZList = windowZList;
    this.getHeightAt = getHeightAt;
    this.applyCeilingFog = applyCeilingFog;

    this.ivyMatrices = [];
    this.ivyColors = [];
    this.fernMatrices = [];
    this.fernColors = [];
    this.stemGeometries = [];

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    this._initMaterials();
    this._populatePillarVinesAndFerns();
    this._populateWindowDrapingVines();
    this._populateWallBaseFernsAndMoss();
    this._commitInstances();
  }

  _initMaterials() {
    const ivyTex = createIvyLeafTexture();
    const fernTex = createFernFrondTexture();
    const mossTex = createMossPatchTexture();

    this.matIvy = new THREE.MeshStandardMaterial({
      map: ivyTex,
      alphaTest: 0.32,
      roughness: 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide
    });
    this.applyCeilingFog?.(this.matIvy);

    this.matFern = new THREE.MeshStandardMaterial({
      map: fernTex,
      alphaTest: 0.32,
      roughness: 0.68,
      metalness: 0.02,
      side: THREE.DoubleSide
    });

    this.matStem = new THREE.MeshStandardMaterial({
      color: 0x354724,
      roughness: 0.88,
      metalness: 0.02
    });
    this.applyCeilingFog?.(this.matStem);

    this.matMossDecal = new THREE.MeshStandardMaterial({
      map: mossTex,
      transparent: true,
      roughness: 0.92,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
  }

  _pushIvyCluster(x, y, z, normalX, normalZ, scale = 0.52) {
    const d = this._dummy;
    d.position.set(x, y, z);
    const yaw = Math.atan2(normalX, normalZ) + (this.rand() - 0.5) * 0.9;
    d.rotation.set(
      (this.rand() - 0.5) * 0.65,
      yaw,
      (this.rand() - 0.5) * 0.75
    );
    const s = scale * (0.72 + this.rand() * 0.62);
    d.scale.set(s, s, s);
    d.updateMatrix();
    this.ivyMatrices.push(d.matrix.clone());

    // Organic woodland green variation (deep shade green to sunlit olive)
    const shade = 0.72 + this.rand() * 0.56;
    this._color.setRGB(0.84 * shade, 0.96 * shade, 0.72 * shade);
    this.ivyColors.push(this._color.clone());
  }

  _pushFernTuft(x, y, z, count = 6, baseScale = 0.85) {
    const d = this._dummy;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (this.rand() - 0.5) * 0.45;
      d.position.set(
        x + Math.cos(ang) * 0.08,
        y + 0.02,
        z + Math.sin(ang) * 0.08
      );
      d.rotation.order = 'YXZ';
      d.rotation.set(
        0.52 + this.rand() * 0.48, // Fanning outward gracefully
        ang,
        (this.rand() - 0.5) * 0.25
      );
      const s = baseScale * (0.68 + this.rand() * 0.62);
      d.scale.set(s * 0.75, s, s);
      d.updateMatrix();
      this.fernMatrices.push(d.matrix.clone());

      const shade = 0.68 + this.rand() * 0.55;
      this._color.setRGB(0.82 * shade, 0.96 * shade, 0.74 * shade);
      this.fernColors.push(this._color.clone());
    }
  }

  _populatePillarVinesAndFerns() {
    const mossGeo = new THREE.PlaneGeometry(3.2, 3.2);

    for (const p of this.pillars) {
      const pBaseY = this.getHeightAt(p.x, p.z);

      // Damp moss patch hugging the sandstone floor around flat-grounded pillar plinths
      if (p.z >= -5.0 || p.z <= -9.8) {
        const moss = new THREE.Mesh(mossGeo, this.matMossDecal);
        moss.rotation.x = -Math.PI / 2;
        moss.rotation.z = this.rand() * Math.PI * 2;
        moss.position.set(p.x, pBaseY + 0.022, p.z);
        moss.receiveShadow = true;
        this.group.add(moss);
      }

      // 2-3 lush fern clusters nestled around each pillar base at exact floor height
      const fernSpots = 3;
      for (let f = 0; f < fernSpots; f++) {
        const a = (f / fernSpots) * Math.PI * 2 + this.rand() * 0.9;
        const dist = 1.18 + this.rand() * 0.28;
        const fx = p.x + Math.cos(a) * dist;
        const fz = p.z + Math.sin(a) * dist;
        this._pushFernTuft(
          fx,
          this.getHeightAt(fx, fz),
          fz,
          5,
          0.78 + this.rand() * 0.35
        );
      }

      // 2 climbing spiral ivy vines wrapping around each gothic column starting at its exact floor elevation!
      const vineCount = 2;
      for (let v = 0; v < vineCount; v++) {
        const startAng = v * Math.PI + this.rand() * 1.4;
        const dir = v % 2 === 0 ? 1 : -1;
        const maxH = Math.min(11.4 - pBaseY, 7.2 + this.rand() * 3.8);
        const pts = [];
        const segs = 22;

        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const y = pBaseY + 0.25 + t * maxH;
          const ang = startAng + dir * t * (Math.PI * 1.85);
          // Slightly wider radius over the lower plinth
          const rad = y - pBaseY < 0.95 ? 1.12 : 0.88 + Math.sin(ang * 4) * 0.05;
          const vx = p.x + Math.cos(ang) * rad;
          const vz = p.z + Math.sin(ang) * rad;
          pts.push(new THREE.Vector3(vx, y, vz));

          const nx = Math.cos(ang);
          const nz = Math.sin(ang);
          const clusterCount = y - pBaseY < 3.5 ? 3 : 2;
          for (let c = 0; c < clusterCount; c++) {
            const jitterA = ang + (this.rand() - 0.5) * 0.35;
            const jy = y + (this.rand() - 0.5) * 0.38;
            const jr = rad + 0.05 + this.rand() * 0.09;
            this._pushIvyCluster(
              p.x + Math.cos(jitterA) * jr,
              jy,
              p.z + Math.sin(jitterA) * jr,
              nx,
              nz,
              0.52 + (1 - t) * 0.16
            );
          }
        }

        const curve = new THREE.CatmullRomCurve3(pts);
        const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.032, 5, false);
        const stem = new THREE.Mesh(tubeGeo, this.matStem);
        stem.castShadow = true;
        stem.receiveShadow = true;
        this.group.add(stem);
      }
    }
  }

  _populateWindowDrapingVines() {
    // Hanging ivy curtains cascading down from the cool misty left-wall windows & upper stone ledges!
    const leftWallInnerX = -this.halfW + 0.25;
    for (const wz of this.windowZList) {
      // Ivy spilling over the lower window sill (y ~ 4.2m -> 2.1m)
      for (let i = 0; i < 6; i++) {
        const z = wz - 1.25 + (i / 5) * 2.5 + (this.rand() - 0.5) * 0.25;
        const dropLen = 1.1 + this.rand() * 1.9;
        const steps = 6;
        for (let s = 0; s < steps; s++) {
          const y = 4.35 - (s / steps) * dropLen;
          this._pushIvyCluster(
            leftWallInnerX + 0.08 + this.rand() * 0.14,
            y,
            z + Math.sin(s * 0.9) * 0.12,
            1,
            0,
            0.46
          );
        }
      }

      // Ivy hanging down from the top window arch (y ~ 10.6m -> 8.2m)
      for (let i = 0; i < 4; i++) {
        const z = wz - 0.95 + (i / 3) * 1.9;
        const dropLen = 1.2 + this.rand() * 2.0;
        for (let s = 0; s < 5; s++) {
          const y = 10.5 - (s / 5) * dropLen;
          this._pushIvyCluster(
            leftWallInnerX + 0.12 + this.rand() * 0.12,
            y,
            z,
            1,
            0,
            0.48
          );
        }
      }
    }

    // Organic trailing vines draping irregularly below right-wall stained-glass window sills
    const rightWallInnerX = this.halfW - 0.22;
    for (const wz of this.windowZList) {
      for (let i = 0; i < 5; i++) {
        const z = wz - 1.1 + (i / 4) * 2.2 + (this.rand() - 0.5) * 0.42;
        const dropSteps = 2 + Math.floor(this.rand() * 4);
        for (let s = 0; s < dropSteps; s++) {
          this._pushIvyCluster(
            rightWallInnerX - 0.08 - this.rand() * 0.14,
            2.45 - s * (0.28 + this.rand() * 0.18),
            z + Math.sin(s * 1.4 + i) * 0.16,
            -1,
            0,
            0.38 + this.rand() * 0.22
          );
        }
      }
    }
  }

  _populateWallBaseFernsAndMoss() {
    const mossGeo = new THREE.PlaneGeometry(2.6, 2.6);

    // Ferns & moss tucked along both outer cathedral walls & foreground corners at exact floor/chancel elevation
    for (const side of [-1, 1]) {
      const wx = side * (this.halfW - 0.55);
      for (let z = -15.0; z <= 15.0; z += 3.6) {
        const fx = wx - side * (0.2 + this.rand() * 0.45);
        const fz = z + (this.rand() - 0.5) * 1.4;
        const fy = this.getHeightAt(fx, fz);
        if (this.rand() > 0.25) {
          this._pushFernTuft(fx, fy, fz, 5, 0.85 + this.rand() * 0.45);
        }
        if (this.rand() > 0.45 && (z >= -4.2 || z <= -10.5)) {
          const moss = new THREE.Mesh(mossGeo, this.matMossDecal);
          moss.rotation.x = -Math.PI / 2;
          moss.rotation.z = this.rand() * Math.PI * 2;
          moss.position.set(wx - side * 0.35, this.getHeightAt(wx - side * 0.35, z) + 0.022, z);
          moss.receiveShadow = true;
          this.group.add(moss);
        }
      }
    }
  }

  _commitInstances() {
    if (this.ivyMatrices.length > 0) {
      // Crossed double-card geometry per ivy cluster so foliage looks lush & 3D from every camera angle
      const cardA = new THREE.PlaneGeometry(1.0, 1.0);
      const cardB = new THREE.PlaneGeometry(1.0, 1.0);
      cardB.rotateY(Math.PI * 0.5);

      const ivyInstA = new THREE.InstancedMesh(cardA, this.matIvy, this.ivyMatrices.length);
      const ivyInstB = new THREE.InstancedMesh(cardB, this.matIvy, this.ivyMatrices.length);
      ivyInstA.castShadow = true;
      ivyInstA.receiveShadow = true;
      ivyInstB.castShadow = false;
      ivyInstB.receiveShadow = true;

      for (let i = 0; i < this.ivyMatrices.length; i++) {
        ivyInstA.setMatrixAt(i, this.ivyMatrices[i]);
        ivyInstB.setMatrixAt(i, this.ivyMatrices[i]);
        ivyInstA.setColorAt(i, this.ivyColors[i]);
        ivyInstB.setColorAt(i, this.ivyColors[i]);
      }
      ivyInstA.instanceMatrix.needsUpdate = true;
      ivyInstB.instanceMatrix.needsUpdate = true;
      if (ivyInstA.instanceColor) ivyInstA.instanceColor.needsUpdate = true;
      if (ivyInstB.instanceColor) ivyInstB.instanceColor.needsUpdate = true;
      this.group.add(ivyInstA, ivyInstB);
    }

    if (this.fernMatrices.length > 0) {
      const frondGeo = new THREE.PlaneGeometry(0.65, 1.18);
      frondGeo.translate(0, 0.56, 0); // Pivot at root base
      const fernInst = new THREE.InstancedMesh(frondGeo, this.matFern, this.fernMatrices.length);
      fernInst.castShadow = true;
      fernInst.receiveShadow = true;

      for (let i = 0; i < this.fernMatrices.length; i++) {
        fernInst.setMatrixAt(i, this.fernMatrices[i]);
        fernInst.setColorAt(i, this.fernColors[i]);
      }
      fernInst.instanceMatrix.needsUpdate = true;
      if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
      this.group.add(fernInst);
    }
  }
}
