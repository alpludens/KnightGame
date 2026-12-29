import * as THREE from 'three';

function createForgedSteelTexture() {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Weathered Dark Souls forged carbon-steel base gradient (darker along fuller & ricasso, brighter honed bevels)
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, '#c8cfd8');
  grad.addColorStop(0.16, '#87909c');
  grad.addColorStop(0.38, '#545b64');
  grad.addColorStop(0.50, '#363b42');
  grad.addColorStop(0.62, '#545b64');
  grad.addColorStop(0.84, '#87909c');
  grad.addColorStop(1.0, '#c8cfd8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical hammer-forging grain & soot mottling
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const len = 6 + Math.random() * 28;
    const alpha = 0.025 + Math.random() * 0.055;
    ctx.fillStyle = i % 3 === 0 ? `rgba(230,238,248,${alpha})` : `rgba(18,20,24,${alpha * 1.4})`;
    ctx.fillRect(x, y, 1.5, len);
  }

  // Battle scratches & cross-scuffs along the blade edges
  ctx.strokeStyle = 'rgba(225, 232, 240, 0.24)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 42; i++) {
    const y = 30 + Math.random() * (h - 60);
    const fromLeft = i % 2 === 0;
    const x0 = fromLeft ? 0 : w;
    const x1 = fromLeft ? 18 + Math.random() * 58 : w - (18 + Math.random() * 58);
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y + (Math.random() - 0.5) * 14);
    ctx.stroke();
  }

  // Subtle dark battle nicks right along the cutting edges
  ctx.fillStyle = 'rgba(14, 15, 18, 0.72)';
  for (let i = 0; i < 16; i++) {
    const y = 55 + Math.random() * (h - 110);
    const fromLeft = i % 2 === 0;
    ctx.beginPath();
    if (fromLeft) {
      ctx.moveTo(0, y - 3);
      ctx.lineTo(9 + Math.random() * 6, y);
      ctx.lineTo(0, y + 3);
    } else {
      ctx.moveTo(w, y - 3);
      ctx.lineTo(w - (9 + Math.random() * 6), y);
      ctx.lineTo(w, y + 3);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Heat-darkened ash tarnish near the base (ricasso)
  const ricassoGrad = ctx.createLinearGradient(0, h, 0, h * 0.72);
  ricassoGrad.addColorStop(0.0, 'rgba(22, 16, 14, 0.62)');
  ricassoGrad.addColorStop(0.6, 'rgba(32, 22, 18, 0.22)');
  ricassoGrad.addColorStop(1.0, 'rgba(22, 16, 14, 0.0)');
  ctx.fillStyle = ricassoGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// Build a sharp diamond-section tapering Dark Souls Claymore blade geometry along +Y
function createClaymoreBladeGeometry() {
  // Cross-section stations from crossguard (y=0.145) to razor tip (y=1.52)
  // Each ring has 6 vertices around the blade perimeter:
  //   0: front edge (+Z), 1: right-front bevel, 2: right-back bevel,
  //   3: back edge (-Z),  4: left-back bevel,   5: left-front bevel
  // NOTE: In sword-local space, guard spans along Z (or X? Let's check!)
  // Wait: in CandyCaneSword, the U-guard extends in +Z and slash edge sweeps along +Z (gx,gy,gz = guard direction)!
  // So the Claymore's flat faces are ±X, and its cutting edges + crossguard arms lie along ±Z!
  const stations = [
    { y: 0.145, halfZ: 0.056, ridgeX: 0.0185, fullerX: 0.0120 },
    { y: 0.28, halfZ: 0.054, ridgeX: 0.0175, fullerX: 0.0110 },
    { y: 0.60, halfZ: 0.050, ridgeX: 0.0160, fullerX: 0.0102 },
    { y: 0.96, halfZ: 0.044, ridgeX: 0.0142, fullerX: 0.0105 },
    { y: 1.26, halfZ: 0.034, ridgeX: 0.0120, fullerX: 0.0120 },
    { y: 1.44, halfZ: 0.019, ridgeX: 0.0076, fullerX: 0.0076 }
  ];

  const positions = [];
  const uvs = [];
  const indices = [];

  const ringCols = 8; // 8-point sculpted hollow-fuller diamond section
  for (let s = 0; s < stations.length; s++) {
    const st = stations[s];
    const v = s / stations.length;
    const zEdge = st.halfZ;
    const zMid = st.halfZ * 0.42;
    const xRidge = st.ridgeX;
    const xFuller = st.fullerX;

    // 8 points clockwise around Y axis:
    // +Z edge -> +X/+Z bevel -> +X center fuller -> +X/-Z bevel -> -Z edge -> -X/-Z bevel -> -X center fuller -> -X/+Z bevel
    const ring = [
      [0, st.y, zEdge, 0.0],
      [xRidge, st.y, zMid, 0.22],
      [xFuller, st.y, 0, 0.5],
      [xRidge, st.y, -zMid, 0.78],
      [0, st.y, -zEdge, 1.0],
      [-xRidge, st.y, -zMid, 0.78],
      [-xFuller, st.y, 0, 0.5],
      [-xRidge, st.y, zMid, 0.22]
    ];
    for (const [px, py, pz, u] of ring) {
      positions.push(px, py, pz);
      uvs.push(u, v);
    }
  }

  // Sharp blade tip vertex
  const tipIdx = stations.length * ringCols;
  positions.push(0, 1.54, 0);
  uvs.push(0.5, 1.0);

  for (let s = 0; s < stations.length - 1; s++) {
    const base = s * ringCols;
    const next = (s + 1) * ringCols;
    for (let c = 0; c < ringCols; c++) {
      const cNext = (c + 1) % ringCols;
      const a = base + c;
      const b = base + cNext;
      const d = next + c;
      const e = next + cNext;
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  // Tip fan
  const topBase = (stations.length - 1) * ringCols;
  for (let c = 0; c < ringCols; c++) {
    const cNext = (c + 1) % ringCols;
    indices.push(topBase + c, tipIdx, topBase + cNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createEstusFlaskMesh() {
  const group = new THREE.Group();
  group.name = 'EstusFlask';

  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0xffb336,
    emissive: 0xff7b00,
    emissiveIntensity: 1.45,
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08
  });

  const matRim = new THREE.MeshStandardMaterial({
    color: 0x2c2a2e,
    roughness: 0.44,
    metalness: 0.78
  });

  // Faceted emerald-amber crystal Estus belly
  const belly = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 1), matGlass);
  belly.scale.set(0.95, 1.16, 0.95);
  group.add(belly);

  // Dark wrought-iron flask collar & neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.052, 8), matRim);
  neck.position.y = 0.072;
  group.add(neck);

  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 12), matRim);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.098;
  group.add(lip);

  // Iron harness bands around flask belly
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.053, 0.005, 6, 12), matRim);
  band.rotation.x = Math.PI / 2;
  band.position.y = -0.005;
  group.add(band);

  // Warm local point light when flask is visible & raised
  const glowLight = new THREE.PointLight(0xff9c24, 1.8, 2.6, 1.8);
  glowLight.position.set(0, 0.02, 0);
  group.add(glowLight);

  group.visible = false;
  return group;
}

export class AshenClaymoreSword {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'AshenClaymore';

    this.steelTexture = createForgedSteelTexture();

    this.matBlade = new THREE.MeshStandardMaterial({
      map: this.steelTexture,
      color: 0xd0d6de,
      roughness: 0.30,
      metalness: 0.88
    });

    this.matDarkIron = new THREE.MeshStandardMaterial({
      color: 0x2b2d33,
      roughness: 0.44,
      metalness: 0.82
    });

    this.matAgedBronze = new THREE.MeshStandardMaterial({
      color: 0x7b6344,
      roughness: 0.42,
      metalness: 0.74
    });

    this.matGripLeather = new THREE.MeshStandardMaterial({
      color: 0x221916,
      roughness: 0.90,
      metalness: 0.08
    });

    this.matEmberVein = new THREE.MeshStandardMaterial({
      color: 0xff9838,
      emissive: 0xff5a12,
      emissiveIntensity: 0.9,
      roughness: 0.35,
      metalness: 0.2
    });

    this._buildClaymore();
    this._buildParryGlint();

    // Blade slash trail anchors along the broad forged Claymore blade
    this.trailBaseAnchor = new THREE.Object3D();
    this.trailBaseAnchor.position.set(0, 0.24, 0);
    this.group.add(this.trailBaseAnchor);

    this.trailTipAnchor = new THREE.Object3D();
    this.trailTipAnchor.position.set(0, 1.54, 0);
    this.group.add(this.trailTipAnchor);

    // Fallback compatibility anchor
    this.uCrookAnchor = new THREE.Object3D();
    this.uCrookAnchor.position.set(0, 0.14, 0.15);
    this.group.add(this.uCrookAnchor);

    this._initSlashTrail();
  }

  _mesh(geo, mat, castShadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    return m;
  }

  _buildClaymore() {
    // 1. Long two-handed ribbed dark leather grip (spans y = -0.19 to y = +0.115 so right palm @ +0.045 and left palm @ -0.045 fit cleanly!)
    const grip = this._mesh(
      new THREE.CylinderGeometry(0.0175, 0.0195, 0.31, 10),
      this.matGripLeather
    );
    grip.scale.set(0.84, 1.0, 1.18);
    grip.position.set(0, -0.035, 0);
    this.group.add(grip);

    // Leather cord risers & central iron waist ring on the two-handed grip
    const ribGeo = new THREE.TorusGeometry(0.0195, 0.0028, 6, 14);
    for (let i = -4; i <= 4; i++) {
      const rib = this._mesh(ribGeo, i === 0 ? this.matDarkIron : this.matGripLeather, false);
      rib.rotation.x = Math.PI / 2 + 0.08;
      rib.scale.set(0.86, 1.18, 1.0);
      rib.position.y = -0.035 + i * 0.031;
      this.group.add(rib);
    }

    // 2. Faceted gothic steel counterweight pommel at base of grip (y = -0.215)
    const pommelNeck = this._mesh(
      new THREE.CylinderGeometry(0.018, 0.014, 0.032, 8),
      this.matDarkIron
    );
    pommelNeck.position.set(0, -0.198, 0);
    this.group.add(pommelNeck);

    const pommel = this._mesh(new THREE.OctahedronGeometry(0.034, 0), this.matDarkIron);
    pommel.scale.set(0.76, 1.12, 1.08);
    pommel.position.set(0, -0.228, 0);
    this.group.add(pommel);

    const pommelTip = this._mesh(new THREE.ConeGeometry(0.014, 0.026, 6), this.matAgedBronze);
    pommelTip.rotation.x = Math.PI;
    pommelTip.position.set(0, -0.268, 0);
    this.group.add(pommelTip);

    // 3. Iconic Angled Gothic Claymore Crossguard (angled upward slightly toward blade along ±Z!)
    const guardHub = this._mesh(new THREE.BoxGeometry(0.038, 0.044, 0.115), this.matDarkIron);
    guardHub.position.set(0, 0.132, 0);
    this.group.add(guardHub);

    // Central raised gothic diamond & subtle ember-gold inlay on both sides of the hub
    const hubEmblem = this._mesh(new THREE.OctahedronGeometry(0.019, 0), this.matAgedBronze);
    hubEmblem.scale.set(1.25, 1.1, 0.72);
    hubEmblem.position.set(0, 0.132, 0);
    this.group.add(hubEmblem);

    for (const side of [1, -1]) {
      // Swept forward-angled Claymore quillon arm
      const arm = this._mesh(new THREE.BoxGeometry(0.024, 0.028, 0.195), this.matDarkIron);
      arm.position.set(0, 0.164, side * 0.142);
      arm.rotation.x = side * -0.34;
      this.group.add(arm);

      // Tapered gothic bevel ridge along arm
      const armRidge = this._mesh(new THREE.BoxGeometry(0.030, 0.014, 0.13), this.matAgedBronze);
      armRidge.position.set(0, 0.156, side * 0.122);
      armRidge.rotation.x = side * -0.34;
      this.group.add(armRidge);

      // Classic Claymore quatrefoil / pierced gothic finial at each quillon tip
      const finialRing = this._mesh(
        new THREE.TorusGeometry(0.020, 0.0065, 6, 12),
        this.matDarkIron
      );
      finialRing.rotation.y = Math.PI / 2;
      finialRing.position.set(0, 0.205, side * 0.238);
      this.group.add(finialRing);

      const finialSpike = this._mesh(new THREE.ConeGeometry(0.011, 0.038, 6), this.matDarkIron);
      finialSpike.position.set(0, 0.218, side * 0.264);
      finialSpike.rotation.x = side * 1.18;
      this.group.add(finialSpike);
    }

    // Dual gothic langets hugging the base of the blade (ricasso rain-guard)
    for (const xSide of [1, -1]) {
      const langet = this._mesh(new THREE.ConeGeometry(0.018, 0.095, 4), this.matDarkIron);
      langet.scale.set(0.35, 1.0, 1.15);
      langet.position.set(xSide * 0.016, 0.190, 0);
      this.group.add(langet);
    }

    // 4. Broad Tapering Double-Edged Forged Steel Claymore Blade
    const bladeGeo = createClaymoreBladeGeometry();
    this.bladeMesh = this._mesh(bladeGeo, this.matBlade);
    this.group.add(this.bladeMesh);

    // Subtle dark fuller shadow strips + faint glowing Ashen ember runes etched near the ricasso
    for (const xSide of [1, -1]) {
      const emberEtch = this._mesh(
        new THREE.BoxGeometry(0.003, 0.26, 0.009),
        this.matEmberVein,
        false
      );
      emberEtch.position.set(xSide * 0.0098, 0.39, 0);
      this.group.add(emberEtch);
    }
    this.emberGlowBoost = 0;
  }

  _buildParryGlint() {
    const ringGeo = new THREE.RingGeometry(0.07, 0.20, 24);
    this.parryMat = new THREE.MeshBasicMaterial({
      color: 0xffecd2,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.parryMesh = new THREE.Mesh(ringGeo, this.parryMat);
    this.parryMesh.position.set(0, 0.24, 0.06);
    this.parryMesh.visible = false;
    this.group.add(this.parryMesh);
    this.parryFlash = 0;
    this.parryFlashFadeRate = 5.2;

    const sekiroOuterGeo = new THREE.RingGeometry(0.16, 0.32, 32);
    this.sekiroOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff8c1a,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.sekiroOuterMesh = new THREE.Mesh(sekiroOuterGeo, this.sekiroOuterMat);
    this.sekiroOuterMesh.position.set(0, 0.32, 0.08);
    this.sekiroOuterMesh.visible = false;
    this.group.add(this.sekiroOuterMesh);

    const sekiroCoreGeo = new THREE.CircleGeometry(0.25, 24);
    this.sekiroCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff0c2,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.sekiroCoreMesh = new THREE.Mesh(sekiroCoreGeo, this.sekiroCoreMat);
    this.sekiroCoreMesh.position.set(0, 0.32, 0.08);
    this.sekiroCoreMesh.visible = false;
    this.group.add(this.sekiroCoreMesh);

    this.sekiroFlash = 0;
  }

  triggerParryFlash() {
    this.parryFlash = 1.0;
    this.parryFlashFadeRate = 6.2;
  }

  fadeParryFlash() {
    if (this.sekiroFlash > 0.05) return;
    this.parryFlash = Math.min(this.parryFlash, 0.35);
    this.parryFlashFadeRate = 14.0;
  }

  triggerSekiroDeflect() {
    this.sekiroFlash = 1.0;
    this.parryFlash = 1.0;
    this.parryFlashFadeRate = 3.8;
    this.emberGlowBoost = 1.0;
  }

  getMuzzleWorldPos(target = new THREE.Vector3()) {
    this.group.updateWorldMatrix(true, false);
    return this.trailTipAnchor.getWorldPosition(target);
  }

  getUCrookWorldPos(target = new THREE.Vector3()) {
    this.group.updateWorldMatrix(true, false);
    return this.uCrookAnchor.getWorldPosition(target);
  }

  _initSlashTrail() {
    this.maxRawSamples = 16;
    this.trailSegments = 30;
    this.trailHistory = [];
    this.trailFade = 0;
    this.isHeavyTrail = false;

    const vertCount = this.trailSegments * 2;
    this.trailPositions = new Float32Array(vertCount * 3);
    this.trailColors = new Float32Array(vertCount * 4);

    const indices = [];
    for (let i = 0; i < this.trailSegments - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 4));
    geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.trailMesh = new THREE.Mesh(geo, mat);
    this.trailMesh.frustumCulled = false;
    this.trailMesh.visible = false;
    this.trailMesh.renderOrder = 3;
    this.scene.add(this.trailMesh);

    this._tmpBase = new THREE.Vector3();
    this._tmpTip = new THREE.Vector3();
    this._sampleBase = new THREE.Vector3();
    this._sampleTip = new THREE.Vector3();
  }

  resetTrail() {
    this.trailHistory.length = 0;
    this.trailFade = 0;
    this.trailMesh.visible = false;
  }

  setVisible(visible) {
    this.group.visible = Boolean(visible);
    if (!visible) {
      this.resetTrail();
    }
  }

  updateEffects(isEmitting, isFinisher, dt, camera, rawDt = dt) {
    // Ember vein flares warmly during heavy swings & deflects
    const targetEmber = isEmitting ? (isFinisher ? 2.6 : 1.55) : 0.75;
    this.emberGlowBoost = Math.max(0, this.emberGlowBoost - dt * 2.5);
    this.matEmberVein.emissiveIntensity = THREE.MathUtils.lerp(
      this.matEmberVein.emissiveIntensity,
      targetEmber + this.emberGlowBoost * 2.2,
      1 - Math.exp(-10 * rawDt)
    );

    if (this.parryFlash > 0.01) {
      this.parryFlash = Math.max(0, this.parryFlash - rawDt * this.parryFlashFadeRate);
      this.parryMesh.visible = true;
      const scale = 0.75 + (1.0 - this.parryFlash) * 2.0;
      this.parryMesh.scale.setScalar(scale);
      this.parryMat.opacity = this.parryFlash * 0.88;
      if (camera) {
        this.parryMesh.lookAt(camera.position);
      }
    } else {
      this.parryMesh.visible = false;
    }

    if (this.sekiroFlash > 0.01) {
      this.sekiroFlash = Math.max(0, this.sekiroFlash - dt * 3.2);
      const t = 1.0 - this.sekiroFlash;
      this.sekiroOuterMesh.visible = true;
      this.sekiroCoreMesh.visible = true;
      this.sekiroOuterMesh.scale.setScalar(0.85 + t * 4.6);
      this.sekiroOuterMat.opacity = this.sekiroFlash * 0.95;
      this.sekiroCoreMesh.scale.setScalar(1.4 * this.sekiroFlash + 0.16);
      this.sekiroCoreMat.opacity = Math.pow(this.sekiroFlash, 1.5) * 0.95;
      if (camera) {
        this.sekiroOuterMesh.lookAt(camera.position);
        this.sekiroCoreMesh.lookAt(camera.position);
      }
    } else {
      this.sekiroOuterMesh.visible = false;
      this.sekiroCoreMesh.visible = false;
    }

    if (isEmitting) {
      this.isHeavyTrail = Boolean(isFinisher);
      this.group.updateWorldMatrix(true, false);
      this.trailBaseAnchor.getWorldPosition(this._tmpBase);
      this.trailTipAnchor.getWorldPosition(this._tmpTip);

      const prev = this.trailHistory[0];
      if (!prev || prev.tip.distanceToSquared(this._tmpTip) > 0.0004) {
        this.trailHistory.unshift({
          base: this._tmpBase.clone(),
          tip: this._tmpTip.clone()
        });
        if (this.trailHistory.length > this.maxRawSamples) {
          this.trailHistory.pop();
        }
      }
      this.trailFade = 1.0;
    } else if (this.trailHistory.length > 0) {
      this.trailFade = Math.max(0, this.trailFade - dt * 5.2);
      if (this.trailFade <= 0.01) {
        this.trailHistory.length = 0;
      }
    }

    if (this.trailHistory.length < 3 || this.trailFade <= 0.01) {
      this.trailMesh.visible = false;
      return;
    }

    this.trailMesh.visible = true;

    const basePts = this.trailHistory.map((s) => s.base);
    const tipPts = this.trailHistory.map((s) => s.tip);
    const baseCurve = new THREE.CatmullRomCurve3(basePts, false, 'centripetal', 0.5);
    const tipCurve = new THREE.CatmullRomCurve3(tipPts, false, 'centripetal', 0.5);

    const intensityBoost = this.isHeavyTrail ? 1.25 : 0.96;

    // Dark Souls Forged Steel + Cinder Ember Slash Ribbon
    for (let i = 0; i < this.trailSegments; i++) {
      const t = i / (this.trailSegments - 1);
      baseCurve.getPoint(t, this._sampleBase);
      tipCurve.getPoint(t, this._sampleTip);

      const alpha = Math.pow(1.0 - t, 1.65) * this.trailFade;
      const headEase = THREE.MathUtils.smoothstep(t, 0.0, 0.08);
      const finalAlpha = Math.min(1.0, alpha * (0.55 + 0.45 * headEase) * intensityBoost);

      const vi = i * 2;
      // Inner blade edge: forged steel-ash silver / warm charcoal
      this.trailPositions[vi * 3] = this._sampleBase.x;
      this.trailPositions[vi * 3 + 1] = this._sampleBase.y;
      this.trailPositions[vi * 3 + 2] = this._sampleBase.z;

      if (this.isHeavyTrail) {
        this.trailColors[vi * 4] = 0.85;
        this.trailColors[vi * 4 + 1] = 0.36;
        this.trailColors[vi * 4 + 2] = 0.12;
      } else {
        this.trailColors[vi * 4] = 0.58;
        this.trailColors[vi * 4 + 1] = 0.56;
        this.trailColors[vi * 4 + 2] = 0.54;
      }
      this.trailColors[vi * 4 + 3] = finalAlpha * 0.28;

      // Outer cutting edge: blazing Soul of Cinder ember-gold on finisher, steel-ember spark on light slashes
      const vt = vi + 1;
      this.trailPositions[vt * 3] = this._sampleTip.x;
      this.trailPositions[vt * 3 + 1] = this._sampleTip.y;
      this.trailPositions[vt * 3 + 2] = this._sampleTip.z;

      if (this.isHeavyTrail) {
        this.trailColors[vt * 4] = 1.0;
        this.trailColors[vt * 4 + 1] = THREE.MathUtils.lerp(0.72, 0.24, t);
        this.trailColors[vt * 4 + 2] = THREE.MathUtils.lerp(0.26, 0.04, t);
      } else {
        this.trailColors[vt * 4] = THREE.MathUtils.lerp(0.96, 0.88, t);
        this.trailColors[vt * 4 + 1] = THREE.MathUtils.lerp(0.84, 0.44, t);
        this.trailColors[vt * 4 + 2] = THREE.MathUtils.lerp(0.66, 0.16, t);
      }
      this.trailColors[vt * 4 + 3] = finalAlpha * 0.92;
    }

    this.trailMesh.geometry.attributes.position.needsUpdate = true;
    this.trailMesh.geometry.attributes.color.needsUpdate = true;
  }
}
