import * as THREE from 'three';

// Lightweight pooled 3D bursts: sword sparks, bite crumbs, Sekiro golden sparks,
// fluttering festive confetti cones, and rocket-blast shockwaves

const CONFETTI_COLORS = [0xe61e32, 0x16a34a, 0xf5be19, 0x1d95e8, 0xe84bb4, 0xfafcff];
const MAX_ACTIVE_PARTICLES = 440;

function createImpactStarburstTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size * 0.5;

  ctx.clearRect(0, 0, size, size);

  // Hot luminous radial core
  const core = ctx.createRadialGradient(c, c, 1, c, c, c * 0.92);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.18, 'rgba(255, 248, 224, 0.95)');
  core.addColorStop(0.45, 'rgba(255, 210, 130, 0.32)');
  core.addColorStop(1.0, 'rgba(255, 160, 60, 0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Crisp 4 major + 4 minor tapered starburst rays
  ctx.save();
  ctx.translate(c, c);
  for (let i = 0; i < 8; i++) {
    const isMajor = i % 2 === 0;
    const len = isMajor ? c * 0.96 : c * 0.58;
    const halfW = isMajor ? 5.2 : 3.2;
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    const grad = ctx.createLinearGradient(0, 0, 0, -len);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(0.45, 'rgba(255, 240, 200, 0.55)');
    grad.addColorStop(1.0, 'rgba(255, 200, 120, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(halfW, -6);
    ctx.lineTo(0, 0);
    ctx.lineTo(-halfW, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSlashFlashTexture() {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Soft outer crimson-gold glow band
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  const outer = ctx.createRadialGradient(0, 0, 2, 0, 0, cx);
  outer.addColorStop(0.0, 'rgba(255, 255, 255, 0.98)');
  outer.addColorStop(0.35, 'rgba(255, 232, 180, 0.72)');
  outer.addColorStop(0.75, 'rgba(255, 130, 80, 0.22)');
  outer.addColorStop(1.0, 'rgba(255, 80, 40, 0.0)');
  ctx.scale(1.0, 0.22);
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(0, 0, cx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Razor-sharp diamond cleave core
  const coreGrad = ctx.createLinearGradient(0, cy, w, cy);
  coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  coreGrad.addColorStop(0.2, 'rgba(255, 245, 215, 0.85)');
  coreGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
  coreGrad.addColorStop(0.8, 'rgba(255, 245, 215, 0.85)');
  coreGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.moveTo(4, cy);
  ctx.quadraticCurveTo(cx, cy - 11, w - 4, cy);
  ctx.quadraticCurveTo(cx, cy + 11, 4, cy);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGlassShardGeometry(points2D, thickness = 0.008) {
  const shape = new THREE.Shape();
  shape.moveTo(points2D[0][0], points2D[0][1]);
  for (let i = 1; i < points2D.length; i++) {
    shape.lineTo(points2D[i][0], points2D[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function createSnowflakeBurstTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size * 0.5;

  ctx.clearRect(0, 0, size, size);
  const glow = ctx.createRadialGradient(c, c, 1, c, c, 26);
  glow.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  glow.addColorStop(0.45, 'rgba(220, 244, 255, 0.35)');
  glow.addColorStop(1.0, 'rgba(180, 230, 255, 0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(c, c);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -23);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(-5.5, -16.5);
    ctx.moveTo(0, -11);
    ctx.lineTo(5.5, -16.5);
    ctx.moveTo(0, -17);
    ctx.lineTo(-3.8, -21);
    ctx.moveTo(0, -17);
    ctx.lineTo(3.8, -21);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class ParticleBursts {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.shockwaves = [];
    this.impactFlashes = [];
    this.impactRings = [];

    this.boxGeo = new THREE.BoxGeometry(0.065, 0.065, 0.065);
    this.dropletGeo = new THREE.SphereGeometry(0.062, 7, 6);
    this.confettiGeo = new THREE.PlaneGeometry(0.095, 0.052);
    this.sparkGeo = new THREE.BoxGeometry(0.028, 0.028, 0.28);
    this.longSparkGeo = new THREE.BoxGeometry(0.026, 0.026, 0.48);
    this.shardGeo = new THREE.OctahedronGeometry(0.062, 0);
    this.shardGeo.scale(0.65, 1.45, 0.55);
    this.blastGeo = new THREE.SphereGeometry(1.0, 20, 14);
    this.impactRingGeo = new THREE.RingGeometry(0.74, 1.0, 28);
    this.snowBurstGeo = new THREE.PlaneGeometry(0.14, 0.14);

    this.starburstTex = createImpactStarburstTexture();
    this.slashFlashTex = createSlashFlashTexture();

    // Organic thin faceted crystal glass shards for Snow Orb shatter & deflect glints
    this.glassShardGeos = [
      createGlassShardGeometry([
        [0.0, 0.11],
        [0.075, -0.02],
        [0.015, -0.10],
        [-0.065, -0.04]
      ]),
      createGlassShardGeometry([
        [-0.01, 0.13],
        [0.065, -0.05],
        [-0.055, -0.08]
      ]),
      createGlassShardGeometry([
        [0.02, 0.095],
        [0.085, 0.01],
        [0.03, -0.09],
        [-0.07, -0.03],
        [-0.045, 0.06]
      ])
    ];

    this.glassShardMats = [
      new THREE.MeshStandardMaterial({
        color: 0xdff6ff,
        emissive: 0x5cc4f5,
        emissiveIntensity: 0.34,
        roughness: 0.04,
        metalness: 0.38,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        flatShading: true,
        depthWrite: false
      }),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xa6ecff,
        emissiveIntensity: 0.52,
        roughness: 0.03,
        metalness: 0.44,
        transparent: true,
        opacity: 0.74,
        side: THREE.DoubleSide,
        flatShading: true,
        depthWrite: false
      })
    ];

    this.snowBurstTex = createSnowflakeBurstTexture();
    this.snowBurstMat = new THREE.MeshBasicMaterial({
      map: this.snowBurstTex,
      color: 0xf4fbff,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    this.materials = {
      red: new THREE.MeshBasicMaterial({ color: 0xd41c2c }),
      darkRed: new THREE.MeshBasicMaterial({ color: 0x7a1a22 }),
      white: new THREE.MeshBasicMaterial({ color: 0xf7f9fc }),
      milk: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      milkCream: new THREE.MeshBasicMaterial({ color: 0xfff6e5 }),
      milkGold: new THREE.MeshBasicMaterial({ color: 0xffe8b5 }),
      brown: new THREE.MeshBasicMaterial({ color: 0x453126 }),
      cyan: new THREE.MeshBasicMaterial({ color: 0x6cd8ff }),
      ice: new THREE.MeshBasicMaterial({ color: 0xb7ecff }),
      green: new THREE.MeshBasicMaterial({ color: 0x246b32 }),
      lime: new THREE.MeshBasicMaterial({ color: 0x66c449 }),
      purple: new THREE.MeshBasicMaterial({ color: 0x7d36b0 }),
      violet: new THREE.MeshBasicMaterial({ color: 0xb05ce6 }),
      gold: new THREE.MeshBasicMaterial({ color: 0xffb31a }),
      amber: new THREE.MeshBasicMaterial({ color: 0xff6210 }),
      dashOrange: new THREE.MeshBasicMaterial({ color: 0xeb8900 }),
      neonYellow: new THREE.MeshBasicMaterial({ color: 0xe3eb00 }),
      flashWhite: new THREE.MeshBasicMaterial({ color: 0xfff7d6 }),
      blood: new THREE.MeshBasicMaterial({ color: 0xb80d1e }),
      bloodDark: new THREE.MeshBasicMaterial({ color: 0x5e060f }),
      bloodBright: new THREE.MeshBasicMaterial({ color: 0xe61428 }),
      sparkWhite: new THREE.MeshBasicMaterial({
        color: 0xfffdf2,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.96,
        depthWrite: false
      }),
      sparkGold: new THREE.MeshBasicMaterial({
        color: 0xffcc42,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.95,
        depthWrite: false
      }),
      sparkAmber: new THREE.MeshBasicMaterial({
        color: 0xff6e1a,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      }),
      sparkCrimson: new THREE.MeshBasicMaterial({
        color: 0xff2942,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      }),
      sparkCyan: new THREE.MeshBasicMaterial({
        color: 0x7ef0ff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.94,
        depthWrite: false
      }),
      sparkEmerald: new THREE.MeshBasicMaterial({
        color: 0x5eff9a,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.94,
        depthWrite: false
      }),
      candyRed: new THREE.MeshStandardMaterial({
        color: 0xe61e32,
        emissive: 0x6e0a14,
        emissiveIntensity: 0.55,
        roughness: 0.14,
        metalness: 0.12
      }),
      candyWhite: new THREE.MeshStandardMaterial({
        color: 0xfdfeff,
        emissive: 0x6c7c8e,
        emissiveIntensity: 0.35,
        roughness: 0.14,
        metalness: 0.08
      }),
      candyGreen: new THREE.MeshStandardMaterial({
        color: 0x18b352,
        emissive: 0x0a5426,
        emissiveIntensity: 0.45,
        roughness: 0.16,
        metalness: 0.12
      }),
      candyGold: new THREE.MeshStandardMaterial({
        color: 0xf5be19,
        emissive: 0x7d5706,
        emissiveIntensity: 0.52,
        roughness: 0.18,
        metalness: 0.22
      }),
      candyBlue: new THREE.MeshStandardMaterial({
        color: 0x1e95ec,
        emissive: 0x0b4372,
        emissiveIntensity: 0.45,
        roughness: 0.16,
        metalness: 0.12
      })
    };

    this.confettiMaterials = CONFETTI_COLORS.map(
      (hex) =>
        new THREE.MeshBasicMaterial({
          color: hex,
          side: THREE.DoubleSide
        })
    );

    this._tmpRight = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._tmpHitDir = new THREE.Vector3();
  }

  _pushParticle(entry) {
    if (this.particles.length >= MAX_ACTIVE_PARTICLES) {
      const oldest = this.particles.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }
    this.particles.push(entry);
  }

  // Instant additive starburst core flash right at contact point
  spawnImpactFlash(origin, { colorHex = 0xfff1c4, startScale = 0.55, endScale = 1.65, life = 0.12, rotation = null } = {}) {
    const mat = new THREE.SpriteMaterial({
      map: this.starburstTex,
      color: colorHex,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(origin);
    sprite.scale.setScalar(startScale);
    sprite.material.rotation = rotation ?? Math.random() * Math.PI * 2;
    sprite.renderOrder = 9;
    this.scene.add(sprite);

    this.impactFlashes.push({
      sprite,
      mat,
      startScaleX: startScale,
      endScaleX: endScale,
      startScaleY: startScale,
      endScaleY: endScale,
      age: 0,
      maxLife: life
    });
  }

  // Angled razor-sharp glowing cleave flash aligned to combo swing arc
  spawnSlashFlash(origin, { colorHex = 0xffe4b8, length = 2.1, thickness = 0.44, angle = -0.5, life = 0.15 } = {}) {
    const mat = new THREE.SpriteMaterial({
      map: this.slashFlashTex,
      color: colorHex,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(origin);
    sprite.scale.set(length * 0.55, thickness, 1);
    sprite.material.rotation = angle;
    sprite.renderOrder = 9;
    this.scene.add(sprite);

    this.impactFlashes.push({
      sprite,
      mat,
      startScaleX: length * 0.55,
      endScaleX: length * 1.28,
      startScaleY: thickness * 1.15,
      endScaleY: thickness * 0.22,
      age: 0,
      maxLife: life
    });
  }

  // Crisp additive expanding shock ring perpendicular to impact direction
  spawnImpactRing(origin, normalDir = null, { colorHex = 0xffcf6b, startRadius = 0.28, endRadius = 1.65, life = 0.22, opacity = 0.78 } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(this.impactRingGeo, mat);
    mesh.position.copy(origin);
    if (normalDir && normalDir.lengthSq() > 0.001) {
      mesh.lookAt(origin.clone().add(normalDir));
    } else {
      mesh.rotation.x = -Math.PI * 0.35;
    }
    mesh.scale.setScalar(startRadius);
    mesh.renderOrder = 8;
    this.scene.add(mesh);

    this.impactRings.push({
      mesh,
      mat,
      startRadius,
      endRadius,
      baseOpacity: opacity,
      age: 0,
      maxLife: life
    });
  }

  // Unified high-impact directional combat VFX for Sword, Candy Rifle, Staff Elves, Sniper, Ice Spikes & Hook Slams!
  spawnHitImpact(
    origin,
    hitDir = null,
    {
      kind = 'sword',
      targetVariant = 'normal',
      comboStep = 1,
      isFinisher = false,
      isKill = false
    } = {}
  ) {
    const dir = this._tmpHitDir;
    if (hitDir && hitDir.lengthSq() > 0.0001) {
      dir.copy(hitDir).normalize();
    } else {
      dir.set(0, 0.25, 1).normalize();
    }

    const upRef = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    this._tmpRight.crossVectors(dir, upRef).normalize();
    this._tmpUp.crossVectors(this._tmpRight, dir).normalize();

    const isBoss = targetVariant === 'boss';
    const heavy = Boolean(isFinisher || isKill || kind === 'sniper' || kind === 'slam' || kind === 'grapple');

    // 1. Instant Starburst Core Flash + Cleave Slash Streak + Shock Ring
    if (kind === 'sword') {
      const flashColor = isFinisher ? 0xffd27a : targetVariant === 'snow' ? 0xd8f8ff : 0xfff0c8;
      this.spawnImpactFlash(origin, {
        colorHex: flashColor,
        startScale: isFinisher ? 0.95 : 0.56 + comboStep * 0.06,
        endScale: isFinisher ? 2.55 : 1.42 + comboStep * 0.14,
        life: isFinisher ? 0.18 : 0.12
      });

      const swingAngles = { 1: -0.48, 2: 0.48, 3: -0.62 };
      const slashColor = isFinisher ? 0xff9254 : isKill ? 0xffd680 : 0xffd9b0;
      this.spawnSlashFlash(origin, {
        colorHex: slashColor,
        length: isFinisher ? 3.2 : 1.85 + comboStep * 0.18,
        thickness: isFinisher ? 0.58 : 0.34,
        angle: (swingAngles[comboStep] ?? -0.48) + (Math.random() - 0.5) * 0.14,
        life: isFinisher ? 0.19 : 0.13
      });

      // Finisher step 3 adds a blazing cross X-cleave streak + wide shock ring!
      if (isFinisher) {
        this.spawnSlashFlash(origin, {
          colorHex: 0xfff4d4,
          length: 2.75,
          thickness: 0.44,
          angle: 0.66 + (Math.random() - 0.5) * 0.12,
          life: 0.17
        });
        this.spawnImpactRing(origin, dir, {
          colorHex: 0xffb84a,
          startRadius: 0.32,
          endRadius: 2.35,
          life: 0.25,
          opacity: 0.85
        });
      } else {
        this.spawnImpactRing(origin, dir, {
          colorHex: targetVariant === 'snow' ? 0x9ef0ff : 0xffd27a,
          startRadius: 0.2,
          endRadius: 1.05 + comboStep * 0.12,
          life: 0.16,
          opacity: 0.52
        });
      }
    } else if (kind === 'candy') {
      this.spawnImpactFlash(origin, {
        colorHex: 0xfff0c0,
        startScale: 0.42,
        endScale: isKill ? 1.85 : 1.15,
        life: 0.10
      });
      this.spawnImpactRing(origin, dir, {
        colorHex: 0xffd268,
        startRadius: 0.16,
        endRadius: isKill ? 1.55 : 0.88,
        life: 0.15,
        opacity: 0.58
      });
    } else if (kind === 'elf') {
      this.spawnImpactFlash(origin, {
        colorHex: 0xaaffc8,
        startScale: 0.48,
        endScale: isKill ? 1.95 : 1.32,
        life: 0.12
      });
      this.spawnImpactRing(origin, dir, {
        colorHex: 0x66ffaa,
        startRadius: 0.18,
        endRadius: isKill ? 1.75 : 1.02,
        life: 0.18,
        opacity: 0.64
      });
    } else if (kind === 'ice') {
      this.spawnImpactFlash(origin, {
        colorHex: 0xc2f6ff,
        startScale: 0.55,
        endScale: 1.72,
        life: 0.14
      });
      this.spawnImpactRing(origin, dir, {
        colorHex: 0x7ae8ff,
        startRadius: 0.22,
        endRadius: 1.45,
        life: 0.20,
        opacity: 0.72
      });
    } else if (kind === 'sniper') {
      this.spawnImpactFlash(origin, {
        colorHex: 0xffc88a,
        startScale: 0.85,
        endScale: 2.35,
        life: 0.15
      });
      this.spawnSlashFlash(origin, {
        colorHex: 0xff6242,
        length: 2.5,
        thickness: 0.42,
        angle: (Math.random() - 0.5) * 1.4,
        life: 0.14
      });
      this.spawnImpactRing(origin, dir, {
        colorHex: 0xff4638,
        startRadius: 0.28,
        endRadius: 2.05,
        life: 0.22,
        opacity: 0.82
      });
    } else {
      // slam / grapple / generic heavy impact
      this.spawnImpactFlash(origin, {
        colorHex: 0xffe6a6,
        startScale: 0.72,
        endScale: 2.15,
        life: 0.16
      });
      this.spawnImpactRing(origin, dir, {
        colorHex: 0xffb842,
        startRadius: 0.28,
        endRadius: 1.95,
        life: 0.24,
        opacity: 0.76
      });
    }

    // 2. Directional Velocity-Aligned Glowing Spark Streaks (spraying along hit momentum + glancing scatter)
    const sparkPalette =
      kind === 'elf'
        ? ['sparkEmerald', 'sparkGold', 'sparkWhite']
        : kind === 'ice' || targetVariant === 'snow'
          ? ['sparkCyan', 'sparkWhite', 'sparkGold']
          : kind === 'sniper'
            ? ['sparkCrimson', 'sparkAmber', 'sparkWhite']
            : isFinisher || isKill
              ? ['sparkWhite', 'sparkGold', 'sparkAmber', 'sparkCrimson']
              : ['sparkGold', 'sparkWhite', 'sparkAmber'];

    const sparkCount =
      kind === 'candy'
        ? isKill ? 14 : 8
        : kind === 'elf'
          ? isKill ? 16 : 9
          : kind === 'ice'
            ? 14
            : isFinisher
              ? 24
              : 11 + comboStep * 2;

    const sparkSpeed =
      kind === 'candy' || kind === 'elf'
        ? 8.5
        : isFinisher || kind === 'sniper'
          ? 14.5
          : 10.2 + comboStep * 0.8;

    const useLongGeo = isFinisher || kind === 'sniper' || isKill;
    for (let i = 0; i < sparkCount; i++) {
      const mat = this.materials[sparkPalette[i % sparkPalette.length]];
      const mesh = new THREE.Mesh(useLongGeo && i % 2 === 0 ? this.longSparkGeo : this.sparkGeo, mat);
      mesh.position.copy(origin);
      const s = (isFinisher ? 0.9 : 0.68) + Math.random() * 0.72;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      // 70% spray strongly along hit direction cone, 30% ricochet radially sideways off the blow
      const isForwardCone = i < sparkCount * 0.7;
      const a = Math.random() * Math.PI * 2;
      if (isForwardCone) {
        const coneR = Math.sqrt(Math.random()) * (isFinisher ? 0.82 : 0.65);
        this._tmpDir
          .copy(dir)
          .addScaledVector(this._tmpRight, Math.cos(a) * coneR)
          .addScaledVector(this._tmpUp, Math.sin(a) * coneR)
          .normalize();
      } else {
        this._tmpDir
          .copy(this._tmpRight)
          .multiplyScalar(Math.cos(a))
          .addScaledVector(this._tmpUp, Math.sin(a))
          .addScaledVector(dir, -0.25 + Math.random() * 0.5)
          .normalize();
      }

      const spd = sparkSpeed * (0.48 + Math.random() * 0.92);
      const vel = this._tmpDir.clone().multiplyScalar(spd);
      vel.y += 1.2 + Math.random() * 2.2;
      mesh.lookAt(origin.clone().add(vel));

      this._pushParticle({
        mesh,
        vel,
        rotVel: new THREE.Vector3(0, 0, 0),
        gravity: 13.5,
        drag: 2.9,
        age: 0,
        maxLife: (isFinisher ? 0.34 : 0.24) + Math.random() * 0.18,
        baseScale: s,
        isConfetti: false,
        alignVelocity: true
      });
    }

    // 3. Weapon-Specific Candy / Crystal Shards + Target Material Debris!
    let shardMats;
    if (kind === 'candy') {
      shardMats = ['candyRed', 'candyWhite', 'candyGreen', 'candyGold', 'candyBlue'];
    } else if (kind === 'elf') {
      shardMats = ['candyGreen', 'candyGold', 'candyWhite', 'candyRed'];
    } else if (kind === 'ice') {
      shardMats = ['ice', 'cyan', 'white'];
    } else if (targetVariant === 'boss') {
      shardMats = ['candyRed', 'candyWhite', 'purple', 'violet', 'candyGold'];
    } else if (targetVariant === 'snow') {
      shardMats = ['ice', 'cyan', 'candyWhite', 'candyRed'];
    } else if (targetVariant === 'attack') {
      shardMats = ['blood', 'bloodBright', 'candyRed', 'candyWhite'];
    } else if (targetVariant === 'bomber') {
      shardMats = ['candyRed', 'amber', 'candyGold', 'candyWhite'];
    } else {
      shardMats = ['candyRed', 'candyWhite', 'blood', 'candyGold'];
    }

    const shardCount =
      kind === 'candy'
        ? 7
        : kind === 'elf'
          ? 8
          : isFinisher
            ? 18
            : 8 + comboStep * 2;

    for (let i = 0; i < shardCount; i++) {
      const useGlass = (kind === 'ice' || targetVariant === 'snow') && i % 2 === 0;
      const geo = useGlass
        ? this.glassShardGeos[i % this.glassShardGeos.length]
        : this.shardGeo;
      const mat = useGlass
        ? this.glassShardMats[i % this.glassShardMats.length]
        : this.materials[shardMats[i % shardMats.length]];
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const s = (useGlass ? 0.38 : 0.72) * (isFinisher ? 1.25 : 0.92) * (0.65 + Math.random() * 0.75);
      mesh.scale.setScalar(s);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);

      const a = Math.random() * Math.PI * 2;
      const spread = 0.55 + Math.random() * 0.85;
      this._tmpDir
        .copy(dir)
        .multiplyScalar(0.65)
        .addScaledVector(this._tmpRight, Math.cos(a) * spread)
        .addScaledVector(this._tmpUp, Math.sin(a) * spread)
        .normalize();

      const spd = (heavy ? 7.8 : 5.4) * (0.45 + Math.random() * 0.85);
      const vel = this._tmpDir.clone().multiplyScalar(spd);
      vel.y += (heavy ? 3.2 : 2.1) * (0.5 + Math.random() * 0.8);

      this._pushParticle({
        mesh,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 20,
          (Math.random() - 0.5) * 20,
          (Math.random() - 0.5) * 20
        ),
        gravity: 17.5,
        drag: 0.75,
        age: 0,
        maxLife: (heavy ? 0.55 : 0.42) + Math.random() * 0.24,
        baseScale: s,
        isConfetti: false,
        isGlassShard: useGlass
      });
    }

    // Snowflakes puff off Snow Deer or Ice hits
    if (kind === 'ice' || targetVariant === 'snow') {
      const flakeCount = isKill ? 12 : 6;
      for (let i = 0; i < flakeCount; i++) {
        const mesh = new THREE.Mesh(this.snowBurstGeo, this.snowBurstMat);
        mesh.position.copy(origin);
        const s = 0.45 + Math.random() * 0.55;
        mesh.scale.setScalar(s);
        mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
        this.scene.add(mesh);

        const a = Math.random() * Math.PI * 2;
        const spd = 2.4 + Math.random() * 3.4;
        this._pushParticle({
          mesh,
          vel: new THREE.Vector3(
            Math.cos(a) * spd + dir.x * 2.2,
            1.6 + Math.random() * 2.4,
            Math.sin(a) * spd + dir.z * 2.2
          ),
          rotVel: new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
          gravity: 2.2,
          drag: 2.4,
          age: 0,
          maxLife: 0.55 + Math.random() * 0.32,
          baseScale: s,
          isConfetti: true,
          flutterPhase: Math.random() * Math.PI * 2
        });
      }
    }

    // 4. Kill Confirmation Burst: Radiant shock ring + dramatic upward execution shower!
    if (isKill) {
      const killRingColor =
        targetVariant === 'snow'
          ? 0x8ef2ff
          : kind === 'elf'
            ? 0x6bffa8
            : isBoss
              ? 0xffcf40
              : 0xff5a42;
      this.spawnImpactRing(origin, new THREE.Vector3(0, 1, 0), {
        colorHex: killRingColor,
        startRadius: 0.35,
        endRadius: isBoss ? 4.8 : 2.55,
        life: isBoss ? 0.42 : 0.30,
        opacity: 0.88
      });
      this.spawnImpactFlash(origin, {
        colorHex: isBoss ? 0xffe48a : 0xfff5d8,
        startScale: isBoss ? 1.6 : 0.95,
        endScale: isBoss ? 4.4 : 2.6,
        life: isBoss ? 0.28 : 0.19
      });
      if (targetVariant === 'attack') {
        this.spawnBloodBurst(origin, { count: 16, speed: 8.2, upward: 4.5, life: 0.62, scale: 1.05 });
      } else {
        this.spawnConfettiBurst(origin, {
          count: isBoss ? 36 : 14,
          speed: isBoss ? 11.0 : 6.8,
          upward: isBoss ? 7.2 : 4.2,
          life: isBoss ? 1.5 : 0.85,
          scale: isBoss ? 1.35 : 0.92
        });
      }
    }
  }

  spawnBurst(
    origin,
    {
      count = 12,
      palette = ['red', 'white'],
      speed = 5.5,
      upward = 2.6,
      life = 0.52,
      scale = 1.0
    } = {}
  ) {
    for (let i = 0; i < count; i++) {
      const matKey = palette[i % palette.length];
      const mesh = new THREE.Mesh(this.boxGeo, this.materials[matKey] ?? this.materials.white);
      mesh.position.copy(origin);
      mesh.scale.setScalar(scale * (0.65 + Math.random() * 0.75));
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this._pushParticle({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(theta) * spd,
          upward * (0.4 + Math.random() * 0.9),
          Math.sin(theta) * spd
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        gravity: 16.0,
        drag: 0.25,
        age: 0,
        maxLife: life * (0.7 + Math.random() * 0.55),
        baseScale: mesh.scale.x,
        isConfetti: false
      });
    }
  }

  // Visceral blood splatter burst (Attack Deer split & sniper impacts!)
  spawnBloodBurst(origin, { count = 24, speed = 7.2, upward = 3.4, life = 0.65, scale = 1.1 } = {}) {
    const keys = ['blood', 'bloodDark', 'bloodBright', 'blood'];
    for (let i = 0; i < count; i++) {
      const mat = this.materials[keys[i % keys.length]];
      const isDropletStreak = i % 3 === 0;
      const mesh = new THREE.Mesh(isDropletStreak ? this.sparkGeo : this.boxGeo, mat);
      mesh.position.copy(origin);
      const s = scale * (0.55 + Math.random() * 0.95);
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.25) * Math.PI * 0.7;
      const spd = speed * (0.35 + Math.random() * 0.95);
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + upward * (0.4 + Math.random() * 0.8),
        Math.sin(theta) * Math.cos(elev) * spd
      );
      if (isDropletStreak) mesh.lookAt(origin.clone().add(vel));

      this._pushParticle({
        mesh,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        gravity: 21.0,
        drag: 0.9,
        age: 0,
        maxLife: life * (0.65 + Math.random() * 0.55),
        baseScale: s,
        isConfetti: false,
        alignVelocity: isDropletStreak
      });
    }
  }

  // Explosive forward sniper blast cone (blood mist + fiery shock sparks)
  spawnBloodCone(origin, forwardDir, { count = 18, spread = 0.26, speed = 16.0 } = {}) {
    const upRef = Math.abs(forwardDir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    this._tmpRight.crossVectors(forwardDir, upRef).normalize();
    this._tmpUp.crossVectors(this._tmpRight, forwardDir).normalize();
    const keys = ['bloodBright', 'blood', 'bloodDark', 'flashWhite', 'amber'];

    for (let i = 0; i < count; i++) {
      const mat = this.materials[keys[i % keys.length]];
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(origin);
      const s = 0.7 + Math.random() * 1.05;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spread;
      this._tmpDir
        .copy(forwardDir)
        .addScaledVector(this._tmpRight, Math.cos(angle) * r)
        .addScaledVector(this._tmpUp, Math.sin(angle) * r)
        .normalize();

      const spd = speed * (0.45 + Math.random() * 0.95);
      const vel = this._tmpDir.clone().multiplyScalar(spd);
      mesh.lookAt(origin.clone().add(vel));

      this._pushParticle({
        mesh,
        vel,
        rotVel: new THREE.Vector3(0, 0, 0),
        gravity: 12.0,
        drag: 2.6,
        age: 0,
        maxLife: 0.34 + Math.random() * 0.24,
        baseScale: s,
        isConfetti: false,
        alignVelocity: true
      });
    }
  }

  // Sekiro-inspired blazing golden-orange metallic deflect spark shower!
  spawnSekiroSparks(origin) {
    const keys = ['gold', 'amber', 'flashWhite', 'gold'];
    for (let i = 0; i < 28; i++) {
      const mat = this.materials[keys[i % keys.length]];
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(origin);
      const scale = 0.7 + Math.random() * 1.1;
      mesh.scale.setScalar(scale);
      this.scene.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.15) * Math.PI * 0.75;
      const spd = 7.5 + Math.random() * 9.5;
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + 2.8,
        Math.sin(theta) * Math.cos(elev) * spd
      );
      mesh.lookAt(origin.clone().add(vel));

      this._pushParticle({
        mesh,
        vel,
        rotVel: new THREE.Vector3(0, 0, 0),
        gravity: 14.0,
        drag: 2.2,
        age: 0,
        maxLife: 0.34 + Math.random() * 0.26,
        baseScale: scale,
        isConfetti: false,
        alignVelocity: true
      });
    }
  }

  // Mode 3 LMB: Multicolored festive confetti burst spraying in a forward cone from the cane barrel!
  spawnConfettiCone(origin, forwardDir, { count = 20, spread = 0.34, speed = 11.5 } = {}) {
    const upRef = Math.abs(forwardDir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    this._tmpRight.crossVectors(forwardDir, upRef).normalize();
    this._tmpUp.crossVectors(this._tmpRight, forwardDir).normalize();

    for (let i = 0; i < count; i++) {
      const mat = this.confettiMaterials[Math.floor(Math.random() * this.confettiMaterials.length)];
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.copy(origin);
      const scale = 0.8 + Math.random() * 0.9;
      mesh.scale.setScalar(scale);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spread;
      this._tmpDir
        .copy(forwardDir)
        .addScaledVector(this._tmpRight, Math.cos(angle) * r)
        .addScaledVector(this._tmpUp, Math.sin(angle) * r)
        .normalize();

      const spd = speed * (0.45 + Math.random() * 0.9);
      this._pushParticle({
        mesh,
        vel: this._tmpDir.clone().multiplyScalar(spd),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18
        ),
        gravity: 3.4,
        drag: 3.6,
        age: 0,
        maxLife: 0.75 + Math.random() * 0.55,
        baseScale: scale,
        isConfetti: true,
        flutterPhase: Math.random() * Math.PI * 2
      });
    }
  }

  // Mode 3 RMB Rocket Trail & Rocket Explosion Confetti
  spawnConfettiBurst(origin, { count = 16, speed = 7.5, upward = 3.5, life = 1.0, scale = 1.0 } = {}) {
    for (let i = 0; i < count; i++) {
      const mat = this.confettiMaterials[Math.floor(Math.random() * this.confettiMaterials.length)];
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.copy(origin);
      const s = scale * (0.75 + Math.random() * 0.9);
      mesh.scale.setScalar(s);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);

      const theta = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.25) * Math.PI * 0.85;
      const spd = speed * (0.35 + Math.random() * 0.9);
      this._pushParticle({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(theta) * Math.cos(elev) * spd,
          Math.sin(elev) * spd + upward * Math.random(),
          Math.sin(theta) * Math.cos(elev) * spd
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16
        ),
        gravity: 3.6,
        drag: 2.8,
        age: 0,
        maxLife: life * (0.7 + Math.random() * 0.6),
        baseScale: s,
        isConfetti: true,
        flutterPhase: Math.random() * Math.PI * 2
      });
    }
  }

  // Creamy milky Site-of-Grace swirl & splash fountain (Gingerbread Man Bonfire rest & respawn!)
  spawnMilkGraceVortex(origin, { intensity = 1.0 } = {}) {
    const milkKeys = ['milk', 'milkCream', 'milk', 'milkGold'];
    const splashCount = Math.round(28 * intensity);
    const spiralCount = Math.round(22 * intensity);

    // 1. Creamy outward milk splash droplets arcing around Santa / Gingerbread Man
    for (let i = 0; i < splashCount; i++) {
      const mat = this.materials[milkKeys[i % milkKeys.length]];
      const mesh = new THREE.Mesh(this.dropletGeo, mat);
      const a = (i / splashCount) * Math.PI * 2 + Math.random() * 0.35;
      const rad = 0.25 + Math.random() * 0.65;
      mesh.position.set(
        origin.x + Math.cos(a) * rad,
        origin.y + 0.2 + Math.random() * 0.55,
        origin.z + Math.sin(a) * rad
      );
      const s = (0.75 + Math.random() * 1.15) * (0.85 + intensity * 0.22);
      mesh.scale.set(s, s * 1.25, s);
      this.scene.add(mesh);

      const outSpd = (2.2 + Math.random() * 3.8) * intensity;
      this._pushParticle({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(a) * outSpd,
          (4.2 + Math.random() * 4.5) * intensity,
          Math.sin(a) * outSpd
        ),
        rotVel: new THREE.Vector3(0, 0, 0),
        gravity: 11.5,
        drag: 0.65,
        age: 0,
        maxLife: 0.72 + Math.random() * 0.45,
        baseScale: s,
        isConfetti: false
      });
    }

    // 2. Ethereal upward swirling milk-grace droplets lifting toward the aurora sky!
    for (let i = 0; i < spiralCount; i++) {
      const mat = this.materials[milkKeys[(i + 1) % milkKeys.length]];
      const mesh = new THREE.Mesh(this.dropletGeo, mat);
      const a = (i / spiralCount) * Math.PI * 2;
      const rad = 0.55 + Math.random() * 0.85;
      mesh.position.set(
        origin.x + Math.cos(a) * rad,
        origin.y + 0.1 + Math.random() * 0.6,
        origin.z + Math.sin(a) * rad
      );
      const s = (0.65 + Math.random() * 0.85) * (0.9 + intensity * 0.2);
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      const tangX = -Math.sin(a) * 2.4;
      const tangZ = Math.cos(a) * 2.4;
      this._pushParticle({
        mesh,
        vel: new THREE.Vector3(tangX, 2.6 + Math.random() * 2.4, tangZ),
        rotVel: new THREE.Vector3(0, 0, 0),
        gravity: -1.4, // Gently accelerates upward like luminous Site of Grace mist!
        drag: 1.1,
        age: 0,
        maxLife: 1.05 + Math.random() * 0.55,
        baseScale: s,
        isConfetti: false,
        isMilkSpiral: true,
        spiralCenterX: origin.x,
        spiralCenterZ: origin.z
      });
    }

    // 3. Soft expanding pearlescent milky wave ring
    this.spawnBlastWave(
      new THREE.Vector3(origin.x, origin.y + 0.35, origin.z),
      3.4 * intensity,
      0xfff6e5
    );
  }

  // Crisp glancing frost crystals & swirling snow flecks when the Glass Snow Orb deflects a hit
  spawnFrostDeflect(origin, normalDir = null) {
    const outDir = normalDir ? normalDir.clone().normalize() : new THREE.Vector3(0, 0.35, 1).normalize();
    const upRef = Math.abs(outDir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    this._tmpRight.crossVectors(outDir, upRef).normalize();
    this._tmpUp.crossVectors(this._tmpRight, outDir).normalize();

    // Small glinting frost slivers skimming off the glass surface
    for (let i = 0; i < 8; i++) {
      const geo = this.glassShardGeos[i % this.glassShardGeos.length];
      const mat = this.glassShardMats[i % this.glassShardMats.length];
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const s = 0.28 + Math.random() * 0.28;
      mesh.scale.setScalar(s);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);

      const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.5;
      const tangential = 2.6 + Math.random() * 2.8;
      const outward = 1.4 + Math.random() * 2.4;
      const vel = new THREE.Vector3()
        .addScaledVector(outDir, outward)
        .addScaledVector(this._tmpRight, Math.cos(angle) * tangential)
        .addScaledVector(this._tmpUp, Math.sin(angle) * tangential + 1.2);

      this._pushParticle({
        mesh,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 18
        ),
        gravity: 13.5,
        drag: 1.2,
        age: 0,
        maxLife: 0.36 + Math.random() * 0.24,
        baseScale: s,
        isConfetti: false,
        isGlassShard: true
      });
    }

    // Soft floating snowflakes puffed off the curved glass rim
    for (let i = 0; i < 11; i++) {
      const mesh = new THREE.Mesh(this.snowBurstGeo, this.snowBurstMat);
      mesh.position.copy(origin);
      const s = 0.55 + Math.random() * 0.7;
      mesh.scale.setScalar(s);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const tangential = 1.4 + Math.random() * 2.4;
      const outward = 1.0 + Math.random() * 1.9;
      const vel = new THREE.Vector3()
        .addScaledVector(outDir, outward)
        .addScaledVector(this._tmpRight, Math.cos(angle) * tangential)
        .addScaledVector(this._tmpUp, Math.sin(angle) * tangential + 1.0);

      this._pushParticle({
        mesh,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          (Math.random() - 0.5) * 7,
          (Math.random() - 0.5) * 7
        ),
        gravity: 1.8,
        drag: 2.8,
        age: 0,
        maxLife: 0.62 + Math.random() * 0.42,
        baseScale: s,
        isConfetti: true,
        flutterPhase: Math.random() * Math.PI * 2
      });
    }
  }

  // Heavy attack breaks the Crystal Glass Snow Orb: glinting glass shards burst from the sphere shell
  // while the liberated interior snowflakes billow outward into the alpine wind!
  spawnGlassShatter(center, radius = 1.62, impactPos = null) {
    const impactPush = new THREE.Vector3(0, 0.25, 0);
    if (impactPos) {
      impactPush.subVectors(center, impactPos);
      if (impactPush.lengthSq() > 0.01) {
        impactPush.normalize().multiplyScalar(3.4);
      } else {
        impactPush.set(0, 0.6, 0);
      }
    }

    // 1. 34 Faceted translucent glass shards bursting directly from the spherical shell
    const shardCount = 34;
    for (let i = 0; i < shardCount; i++) {
      const geo = this.glassShardGeos[i % this.glassShardGeos.length];
      const mat = this.glassShardMats[i % this.glassShardMats.length];
      const mesh = new THREE.Mesh(geo, mat);

      // Distribute shards over the visible glass dome shell (above ground level)
      const theta = Math.random() * Math.PI * 2;
      const cosPhi = -0.58 + Math.random() * 1.56; // Covers upper & mid dome down to snow floor
      const clampedCos = THREE.MathUtils.clamp(cosPhi, -0.58, 0.98);
      const sinPhi = Math.sqrt(Math.max(0.01, 1 - clampedCos * clampedCos));
      const nx = sinPhi * Math.cos(theta);
      const ny = clampedCos;
      const nz = sinPhi * Math.sin(theta);

      const shellR = radius * (0.9 + Math.random() * 0.12);
      mesh.position.set(
        center.x + nx * shellR,
        center.y + ny * shellR,
        center.z + nz * shellR
      );

      const s = 0.72 + Math.random() * 1.05;
      mesh.scale.setScalar(s);
      mesh.lookAt(
        mesh.position.x + nx,
        mesh.position.y + ny,
        mesh.position.z + nz
      );
      mesh.rotateZ(Math.random() * Math.PI * 2);
      this.scene.add(mesh);

      const burstSpeed = 4.2 + Math.random() * 5.6;
      const vel = new THREE.Vector3(
        nx * burstSpeed + impactPush.x * (0.45 + Math.random() * 0.65),
        ny * burstSpeed + 2.4 + Math.random() * 2.6 + impactPush.y * 0.3,
        nz * burstSpeed + impactPush.z * (0.45 + Math.random() * 0.65)
      );

      this._pushParticle({
        mesh,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16
        ),
        gravity: 17.5,
        drag: 0.72,
        age: 0,
        maxLife: 0.68 + Math.random() * 0.45,
        baseScale: s,
        isConfetti: false,
        isGlassShard: true
      });
    }

    // 2. 40 Liberated snowflakes swirling out from the interior of the shattered snow globe
    const flakeCount = 40;
    for (let i = 0; i < flakeCount; i++) {
      const mesh = new THREE.Mesh(this.snowBurstGeo, this.snowBurstMat);
      const theta = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * (radius * 0.85);
      const ly = -0.82 + Math.random() * (radius * 1.55);
      mesh.position.set(
        center.x + Math.cos(theta) * r,
        center.y + ly,
        center.z + Math.sin(theta) * r
      );
      const s = 0.65 + Math.random() * 0.95;
      mesh.scale.setScalar(s);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.scene.add(mesh);

      const outSpd = 2.6 + Math.random() * 4.4;
      const swirlSpd = 2.8 + Math.random() * 2.4;
      const vel = new THREE.Vector3(
        Math.cos(theta) * outSpd - Math.sin(theta) * swirlSpd + impactPush.x * 0.35,
        1.4 + Math.random() * 3.4,
        Math.sin(theta) * outSpd + Math.cos(theta) * swirlSpd + impactPush.z * 0.35
      );

      this._pushParticle({
        mesh,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.5) * 8,
          (Math.random() - 0.5) * 8
        ),
        gravity: 1.9,
        drag: 2.35,
        age: 0,
        maxLife: 0.95 + Math.random() * 0.72,
        baseScale: s,
        isConfetti: true,
        flutterPhase: Math.random() * Math.PI * 2
      });
    }

    // 3. Crisp translucent icy crystal shockwave flash
    this.spawnBlastWave(center, radius * 1.42, 0xd8f6ff);
  }

  spawnBlastWave(origin, maxRadius = 5.6, colorHex = 0xe82436) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      wireframe: false,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(this.blastGeo, mat);
    mesh.position.copy(origin);
    mesh.scale.setScalar(0.35);
    this.scene.add(mesh);

    this.shockwaves.push({
      mesh,
      mat,
      maxRadius,
      age: 0,
      maxLife: 0.34
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }

      p.vel.y -= p.gravity * dt;
      const dragFactor = Math.exp(-p.drag * dt);
      p.vel.x *= dragFactor;
      p.vel.z *= dragFactor;
      if (p.isConfetti) {
        // Gentle lateral flutter drift as confetti falls in the white fog
        p.flutterPhase += dt * 7.5;
        p.vel.x += Math.sin(p.flutterPhase) * 1.4 * dt;
        p.vel.z += Math.cos(p.flutterPhase * 0.85) * 1.4 * dt;
        p.vel.y = Math.max(p.vel.y, -2.4);
      } else if (p.isMilkSpiral) {
        // Swirling creamy vortex pull around center column as droplets ascend
        const dx = p.mesh.position.x - p.spiralCenterX;
        const dz = p.mesh.position.z - p.spiralCenterZ;
        const r = Math.hypot(dx, dz) || 0.01;
        const swirl = 4.6;
        p.vel.x = (-dz / r) * swirl - dx * 0.55;
        p.vel.z = (dx / r) * swirl - dz * 0.55;
      }

      p.mesh.position.addScaledVector(p.vel, dt);

      if (p.alignVelocity) {
        p.mesh.lookAt(
          p.mesh.position.x + p.vel.x,
          p.mesh.position.y + p.vel.y,
          p.mesh.position.z + p.vel.z
        );
      } else {
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
      }

      const remain = 1.0 - p.age / p.maxLife;
      const scaleFade = p.isConfetti || p.isGlassShard ? Math.min(1, remain * 2.5) : remain;
      p.mesh.scale.setScalar(Math.max(0.01, p.baseScale * scaleFade));
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.age += dt;
      if (s.age >= s.maxLife) {
        this.scene.remove(s.mesh);
        s.mat.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = s.age / s.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      s.mesh.scale.setScalar(0.4 + eased * s.maxRadius);
      s.mat.opacity = (1.0 - t) * 0.36;
    }

    for (let i = this.impactFlashes.length - 1; i >= 0; i--) {
      const f = this.impactFlashes[i];
      f.age += dt;
      if (f.age >= f.maxLife) {
        this.scene.remove(f.sprite);
        f.mat.dispose();
        this.impactFlashes.splice(i, 1);
        continue;
      }
      const t = f.age / f.maxLife;
      const eased = 1 - Math.pow(1 - t, 2.6);
      const sx = THREE.MathUtils.lerp(f.startScaleX, f.endScaleX, eased);
      const sy = THREE.MathUtils.lerp(f.startScaleY, f.endScaleY, eased);
      f.sprite.scale.set(sx, sy, 1);
      f.mat.opacity = Math.pow(1.0 - t, 1.55);
    }

    for (let i = this.impactRings.length - 1; i >= 0; i--) {
      const r = this.impactRings[i];
      r.age += dt;
      if (r.age >= r.maxLife) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.impactRings.splice(i, 1);
        continue;
      }
      const t = r.age / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3.0);
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(r.startRadius, r.endRadius, eased));
      r.mat.opacity = Math.pow(1.0 - t, 1.7) * r.baseOpacity;
    }
  }
}
