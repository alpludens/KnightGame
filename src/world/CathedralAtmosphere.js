import * as THREE from 'three';

const SHADOW_MAP_SIZES = {
  low: 1024,
  medium: 2048,
  high: 4096
};

// Soft Interior Cathedral PMREM Environment Map:
// Uses smooth interior vault/bounce gradients WITHOUT harsh unoccluded external bright boxes,
// so steel knight armor reflects rich warm-gold/cool-slate metallic gradients while wet floor puddles
// NEVER show fake external window reflections bleeding through solid stone walls!
function createCathedralEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x201b17);

  // Soft cathedral vault interior dome
  const ceiling = new THREE.Mesh(
    new THREE.SphereGeometry(28, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x382f28, side: THREE.BackSide })
  );
  envScene.add(ceiling);

  // Gentle warm-amber cathedral bounce on +X & soft muted taupe-slate bounce on -X (zero cold-white puddle hotspots!)
  const warmSide = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.55, 0.92, 0.42) })
  );
  warmSide.position.set(16, 6.0, 0);
  warmSide.rotation.y = -Math.PI / 2;
  envScene.add(warmSide);

  const coolSide = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.52, 0.48, 0.46) })
  );
  coolSide.position.set(-16, 6.0, 0);
  coolSide.rotation.y = Math.PI / 2;
  envScene.add(coolSide);

  // Warm sandstone bounce floor
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.31, 0.22) })
  );
  floorBounce.rotation.x = -Math.PI / 2;
  floorBounce.position.y = -6;
  envScene.add(floorBounce);

  const rt = pmrem.fromScene(envScene, 0.08);
  pmrem.dispose();
  return rt.texture;
}

export class CathedralAtmosphere {
  constructor(scene, renderer, options = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.arena = options.arena ?? null;

    // Moody damp-stone & misty cathedral haze matching overgrown reference
    this.fogColor = new THREE.Color(options.fogColor ?? 0x4d4640);
    this.fogDensity = options.fogDensity ?? 0.0088;
    this.sunIntensity = options.sunIntensity ?? 4.6;
    this.sunWarmth = options.sunWarmth ?? 0.76;
    this.sunElevation = options.sunElevation ?? 31;
    this.sunAzimuth = options.sunAzimuth ?? 18;
    this.ambientFill = options.ambientFill ?? 0.28;
    this.azureFillIntensity = options.azureFill ?? 0.26;
    this.envIntensity = options.envIntensity ?? 1.15;
    this.dustIntensity = options.dustIntensity ?? 1.0;
    this.shadowQuality = options.shadowQuality ?? 'high';

    this.scene.background = this.fogColor.clone();
    this.scene.fog = new THREE.FogExp2(this.fogColor, this.fogDensity);
    this.scene.environment = createCathedralEnvMap(renderer);
    this.scene.environmentIntensity = this.envIntensity;

    this._initLights();
    this._initSunDustMotes();
    this.setSunAngle(this.sunElevation, this.sunAzimuth);
    this.setSunWarmth(this.sunWarmth);
  }

  _initLights() {
    // Purely diffuse HemisphereLight (NEVER creates unoccluded through-wall specular blobs on wet floors!)
    this.hemiLight = new THREE.HemisphereLight(0xc8d4e0, 0x5c4430, this.ambientFill);
    this.scene.add(this.hemiLight);

    // Primary high-contrast golden sunlight pouring EXCLUSIVELY through the 4 +X stained-glass apertures (4096x4096 shadow map!)
    // Because this is the ONLY directional light, wet floor reflections occur ONLY where real sunlight reaches the floor — zero wall bleed!
    this.sunLight = new THREE.DirectionalLight(0xffd38c, this.sunIntensity);
    this.sunLight.castShadow = true;

    const mapSize = SHADOW_MAP_SIZES[this.shadowQuality] ?? 4096;
    this.sunLight.shadow.mapSize.set(mapSize, mapSize);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 72;
    this.sunLight.shadow.camera.left = -21;
    this.sunLight.shadow.camera.right = 21;
    this.sunLight.shadow.camera.top = 22;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.028;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Secondary purely diffuse cool-tint HemisphereLight (replaces shadowless DirectionalLights so ZERO external specular reflections leak through walls!)
    this.azureFill = new THREE.HemisphereLight(0x88b8e6, 0x241c18, this.azureFillIntensity);
    this.scene.add(this.azureFill);
  }

  _initSunDustMotes() {
    const count = 360;
    this.dustCount = count;
    const positions = new Float32Array(count * 3);
    this.dustPhases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.35) * 20;
      positions[i * 3 + 1] = 0.6 + Math.random() * 11.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 32;
      this.dustPhases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255, 236, 188, 1.0)');
    g.addColorStop(0.5, 'rgba(255, 210, 130, 0.48)');
    g.addColorStop(1, 'rgba(255, 210, 130, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    const sprite = new THREE.CanvasTexture(c);

    this.dustMat = new THREE.PointsMaterial({
      map: sprite,
      size: 0.145,
      transparent: true,
      opacity: 0.56 * this.dustIntensity,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.dustPoints = new THREE.Points(geo, this.dustMat);
    this.scene.add(this.dustPoints);
  }

  setSunAngle(elevationDeg = this.sunElevation, azimuthDeg = this.sunAzimuth) {
    this.sunElevation = THREE.MathUtils.clamp(elevationDeg, 16, 72);
    this.sunAzimuth = THREE.MathUtils.clamp(azimuthDeg, -45, 45);
    const elev = THREE.MathUtils.degToRad(this.sunElevation);
    const azim = THREE.MathUtils.degToRad(this.sunAzimuth);
    const dist = 34;

    const horiz = Math.cos(elev) * dist;
    const sx = Math.cos(azim) * horiz;
    const sy = Math.sin(elev) * dist;
    const sz = Math.sin(azim) * horiz;

    if (this.sunLight) {
      this.sunLight.position.set(sx, sy, sz);
      this.sunLight.target.position.set(0, 0, 0);
      this.sunLight.target.updateMatrixWorld();
    }
    this.arena?.syncSunProjection?.(this.sunElevation, this.sunAzimuth);
  }

  setFogDensity(density) {
    this.fogDensity = THREE.MathUtils.clamp(density, 0, 0.035);
    if (this.scene.fog) {
      this.scene.fog.density = this.fogDensity;
    }
  }

  setSunIntensity(intensity) {
    this.sunIntensity = THREE.MathUtils.clamp(intensity, 0.2, 10.0);
    if (this.sunLight) {
      this.sunLight.intensity = this.sunIntensity;
    }
  }

  // Smoothly shifts sunlight color temperature from crisp neutral daylight (0.0)
  // through warm golden afternoon (0.5) to rich cathedral amber-gold (1.0)
  setSunWarmth(amount = 0.58) {
    this.sunWarmth = THREE.MathUtils.clamp(amount, 0, 1);
    const coolDay = new THREE.Color(0xf2f6ff);
    const warmGold = new THREE.Color(0xffd38c);
    const deepAmber = new THREE.Color(0xff8424);
    const col = this.sunWarmth < 0.5
      ? coolDay.clone().lerp(warmGold, this.sunWarmth * 2)
      : warmGold.clone().lerp(deepAmber, (this.sunWarmth - 0.5) * 2);

    if (this.sunLight) {
      this.sunLight.color.copy(col);
    }
    this.arena?.setSunWarmth?.(this.sunWarmth);
  }

  setAmbientFill(intensity) {
    this.ambientFill = THREE.MathUtils.clamp(intensity, 0.0, 1.5);
    if (this.hemiLight) {
      this.hemiLight.intensity = this.ambientFill;
    }
  }

  setAzureFill(intensity) {
    this.azureFillIntensity = THREE.MathUtils.clamp(intensity, 0.0, 1.5);
    if (this.azureFill) {
      this.azureFill.intensity = this.azureFillIntensity;
    }
  }

  setEnvIntensity(intensity) {
    this.envIntensity = THREE.MathUtils.clamp(intensity, 0.0, 2.5);
    this.scene.environmentIntensity = this.envIntensity;
  }

  setDustIntensity(intensity) {
    this.dustIntensity = THREE.MathUtils.clamp(intensity, 0, 2.0);
    if (this.dustMat) {
      this.dustMat.opacity = 0.56 * this.dustIntensity;
      this.dustPoints.visible = this.dustIntensity > 0.02;
    }
  }

  setShadowQuality(quality) {
    const normalized = quality === 'low' || quality === 'high' ? quality : 'medium';
    this.shadowQuality = normalized;
    const size = SHADOW_MAP_SIZES[normalized] ?? 1536;
    if (this.sunLight && this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  update(dt, elapsedTime) {
    if (!this.dustPoints || !this.dustPoints.visible) return;
    const pos = this.dustPoints.geometry.attributes.position;
    for (let i = 0; i < this.dustCount; i++) {
      const ph = this.dustPhases[i];
      let x = pos.getX(i) - Math.sin(elapsedTime * 0.35 + ph) * 0.09 * dt;
      let y = pos.getY(i) + Math.cos(elapsedTime * 0.42 + ph) * 0.08 * dt;
      let z = pos.getZ(i) + Math.sin(elapsedTime * 0.28 + ph * 1.3) * 0.06 * dt;
      if (y > 12.2) y = 0.6;
      if (y < 0.5) y = 11.8;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }
}
