import * as THREE from 'three';

function createCandyCaneTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Seamless helical candy-cane stripe field along tube length (u) and circumference (v)
  const turns = 12.0;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const phase = ((u * turns + v) % 1 + 1) % 1;

      const bandDist = (center, halfWidth) => {
        let d = Math.abs(phase - center);
        if (d > 0.5) d = 1.0 - d;
        return d - halfWidth;
      };

      const mainRed = bandDist(0.24, 0.178);
      const pinRed = bandDist(0.74, 0.036);
      const edge = 0.012;

      const tMain = 1.0 - THREE.MathUtils.smoothstep(mainRed, -edge, edge);
      const tPin = 1.0 - THREE.MathUtils.smoothstep(pinRed, -edge, edge);
      const redMix = Math.max(tMain, tPin);

      const r = Math.round(THREE.MathUtils.lerp(250, 214, redMix));
      const g = Math.round(THREE.MathUtils.lerp(251, 20, redMix));
      const b = Math.round(THREE.MathUtils.lerp(253, 36, redMix));

      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export class CandyCaneSword {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'NoelSwordCane';

    this.candyTexture = createCandyCaneTexture();

    // Glossy hard-candy finish (clearcoated crimson & white pops sharply in matte white fog)
    this.matCandy = new THREE.MeshPhysicalMaterial({
      map: this.candyTexture,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 0.92
    });

    this.matGrip = new THREE.MeshStandardMaterial({
      color: 0x171b22,
      roughness: 0.88,
      metalness: 0.12
    });

    this.matCollar = new THREE.MeshStandardMaterial({
      color: 0x455060,
      roughness: 0.38,
      metalness: 0.62
    });

    this._buildUHandguardCane();
    this._buildGripWrap();
    this._buildParryGlint();

    // Blade anchors along the straight candy-cane shaft extending out from the U-handguard
    this.trailBaseAnchor = new THREE.Object3D();
    this.trailBaseAnchor.position.set(0, 0.42, 0);
    this.group.add(this.trailBaseAnchor);

    this.trailTipAnchor = new THREE.Object3D();
    this.trailTipAnchor.position.set(0, 1.22, 0);
    this.group.add(this.trailTipAnchor);

    // Curved 'U' crook tip anchor (front end in Mode 2 Hook & top crown in Mode 4 Staff!)
    this.uCrookAnchor = new THREE.Object3D();
    this.uCrookAnchor.position.set(0, -0.145, 0.072);
    this.group.add(this.uCrookAnchor);

    this._initSlashTrail();
  }

  _buildUHandguardCane() {
    // Mode 1 Noel Sword Cane: held from its curved 'U' hook like a saber handguard!
    // One continuous tube: outer knucklebow tip -> bottom U-curve -> inner grip shaft -> long straight blade up to y = +1.22m.
    const caneRadius = 0.0245;
    const uRadius = 0.072; // Wide enough to frame Santa's gloved fingers cleanly as a knuckle-guard
    const uCenterY = -0.075;

    const points = [];

    // Outer guard vertical bar protecting knuckles (+Z side of fist)
    points.push(new THREE.Vector3(0, 0.095, uRadius * 2));
    points.push(new THREE.Vector3(0, 0.01, uRadius * 2));
    points.push(new THREE.Vector3(0, uCenterY, uRadius * 2));

    // Smooth semicircular bottom 'U' arch curving under the hand from z = 2*uRadius back to z = 0
    const arcSteps = 12;
    for (let i = 1; i <= arcSteps; i++) {
      const t = i / arcSteps;
      const angle = -t * Math.PI; // 0 -> -PI
      const z = uRadius + Math.cos(angle) * uRadius;
      const y = uCenterY + Math.sin(angle) * uRadius;
      points.push(new THREE.Vector3(0, y, z));
    }

    // Inner grip leg running straight through hand origin (0, 0, 0) and continuing up into the long straight blade
    points.push(new THREE.Vector3(0, 0.0, 0));
    points.push(new THREE.Vector3(0, 0.14, 0));
    points.push(new THREE.Vector3(0, 0.48, 0));
    points.push(new THREE.Vector3(0, 0.86, 0));
    points.push(new THREE.Vector3(0, 1.22, 0));

    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.25);
    const tubeGeo = new THREE.TubeGeometry(curve, 84, caneRadius, 20, false);

    const caneMesh = new THREE.Mesh(tubeGeo, this.matCandy);
    caneMesh.castShadow = true;
    caneMesh.receiveShadow = true;
    this.group.add(caneMesh);

    // Rounded candy end-cap on the outer U-guard tip
    const guardCap = new THREE.Mesh(new THREE.SphereGeometry(caneRadius, 14, 10), this.matCandy);
    guardCap.position.copy(points[0]);
    guardCap.castShadow = true;
    this.group.add(guardCap);

    // Slightly honed conical-rounded candy sword tip at top of blade (y = +1.22m)
    const tipCap = new THREE.Mesh(new THREE.ConeGeometry(caneRadius, 0.065, 16), this.matCandy);
    tipCap.position.set(0, 1.252, 0);
    tipCap.castShadow = true;
    this.group.add(tipCap);
  }

  _buildGripWrap() {
    // Slim dark tactical grip sleeve wrapping ONLY the straight inner leg of the U-crook
    const gripGeo = new THREE.CylinderGeometry(0.0285, 0.0292, 0.16, 14);
    const gripMesh = new THREE.Mesh(gripGeo, this.matGrip);
    gripMesh.position.set(0, 0.01, 0);
    gripMesh.castShadow = true;
    this.group.add(gripMesh);

    const ribGeo = new THREE.TorusGeometry(0.029, 0.0028, 6, 16);
    for (let i = -2; i <= 2; i++) {
      const rib = new THREE.Mesh(ribGeo, this.matGrip);
      rib.rotation.x = Math.PI / 2 + 0.14;
      rib.position.y = 0.01 + i * 0.026;
      this.group.add(rib);
    }

    // Sleek dark metallic collar ring framing the transition into the candy blade
    const upperCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.031, 0.022, 14),
      this.matCollar
    );
    upperCollar.position.set(0, 0.098, 0);
    upperCollar.castShadow = true;
    this.group.add(upperCollar);
  }

  _buildParryGlint() {
    // Crisp white-silver readiness ring + blazing Sekiro golden-orange deflect shockwave rings
    const ringGeo = new THREE.RingGeometry(0.06, 0.18, 24);
    this.parryMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.parryMesh = new THREE.Mesh(ringGeo, this.parryMat);
    this.parryMesh.position.set(0, 0.14, 0.06);
    this.parryMesh.visible = false;
    this.group.add(this.parryMesh);
    this.parryFlash = 0;
    this.parryFlashFadeRate = 5.2;

    // Sekiro deflect golden-orange burst rings & core flash
    const sekiroOuterGeo = new THREE.RingGeometry(0.14, 0.28, 32);
    this.sekiroOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff9b1a,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.sekiroOuterMesh = new THREE.Mesh(sekiroOuterGeo, this.sekiroOuterMat);
    this.sekiroOuterMesh.position.set(0, 0.24, 0.08);
    this.sekiroOuterMesh.visible = false;
    this.group.add(this.sekiroOuterMesh);

    const sekiroCoreGeo = new THREE.CircleGeometry(0.22, 24);
    this.sekiroCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.sekiroCoreMesh = new THREE.Mesh(sekiroCoreGeo, this.sekiroCoreMat);
    this.sekiroCoreMesh.position.set(0, 0.24, 0.08);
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
    this.maxRawSamples = 14;
    this.trailSegments = 28;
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
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false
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
    // Update parry readiness flash glint on rawDt so instant clicks flash crisply even during hit-stop
    if (this.parryFlash > 0.01) {
      this.parryFlash = Math.max(0, this.parryFlash - rawDt * this.parryFlashFadeRate);
      this.parryMesh.visible = true;
      const scale = 0.7 + (1.0 - this.parryFlash) * 1.9;
      this.parryMesh.scale.setScalar(scale);
      this.parryMat.opacity = this.parryFlash * 0.85;
      if (camera) {
        this.parryMesh.lookAt(camera.position);
      }
    } else {
      this.parryMesh.visible = false;
    }

    // Update blazing Sekiro golden-orange deflect shockwave burst
    if (this.sekiroFlash > 0.01) {
      this.sekiroFlash = Math.max(0, this.sekiroFlash - dt * 3.2);
      const t = 1.0 - this.sekiroFlash;
      this.sekiroOuterMesh.visible = true;
      this.sekiroCoreMesh.visible = true;
      this.sekiroOuterMesh.scale.setScalar(0.8 + t * 4.4);
      this.sekiroOuterMat.opacity = this.sekiroFlash * 0.95;
      this.sekiroCoreMesh.scale.setScalar(1.35 * this.sekiroFlash + 0.15);
      this.sekiroCoreMat.opacity = Math.pow(this.sekiroFlash, 1.5) * 0.95;
      if (camera) {
        this.sekiroOuterMesh.lookAt(camera.position);
        this.sekiroCoreMesh.lookAt(camera.position);
      }
    } else {
      this.sekiroOuterMesh.visible = false;
      this.sekiroCoreMesh.visible = false;
    }

    // Update smooth curved red-and-white slash trail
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
      this.trailFade = Math.max(0, this.trailFade - dt * 6.0);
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

    const intensityBoost = this.isHeavyTrail ? 1.18 : 1.0;

    for (let i = 0; i < this.trailSegments; i++) {
      const t = i / (this.trailSegments - 1);
      baseCurve.getPoint(t, this._sampleBase);
      tipCurve.getPoint(t, this._sampleTip);

      const alpha = Math.pow(1.0 - t, 1.75) * this.trailFade;
      const headEase = THREE.MathUtils.smoothstep(t, 0.0, 0.08);
      const finalAlpha = Math.min(1.0, alpha * (0.55 + 0.45 * headEase) * intensityBoost);

      const vi = i * 2;
      this.trailPositions[vi * 3] = this._sampleBase.x;
      this.trailPositions[vi * 3 + 1] = this._sampleBase.y;
      this.trailPositions[vi * 3 + 2] = this._sampleBase.z;

      this.trailColors[vi * 4] = 1.0;
      this.trailColors[vi * 4 + 1] = 0.98;
      this.trailColors[vi * 4 + 2] = 0.99;
      this.trailColors[vi * 4 + 3] = finalAlpha * (this.isHeavyTrail ? 0.42 : 0.25);

      const vo = vi + 1;
      this.trailPositions[vo * 3] = this._sampleTip.x;
      this.trailPositions[vo * 3 + 1] = this._sampleTip.y;
      this.trailPositions[vo * 3 + 2] = this._sampleTip.z;

      this.trailColors[vo * 4] = this.isHeavyTrail ? 0.94 : 0.86;
      this.trailColors[vo * 4 + 1] = this.isHeavyTrail ? 0.08 : 0.11;
      this.trailColors[vo * 4 + 2] = this.isHeavyTrail ? 0.14 : 0.17;
      this.trailColors[vo * 4 + 3] = finalAlpha * 0.88;
    }

    this.trailMesh.geometry.attributes.position.needsUpdate = true;
    this.trailMesh.geometry.attributes.color.needsUpdate = true;
  }
}
