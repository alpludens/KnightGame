import * as THREE from 'three';
import { SantaCharacterModel, SantaCapeCloth } from './SantaCharacterModel.js';
import { RoyalLongsword } from './RoyalLongsword.js';
import { createEstusFlaskMesh } from './AshenClaymoreSword.js';
import { loadKnightArmorKit, cloneArmorPart } from './KnightArmorKitLoader.js';

function createBrushedSteelMaps(tintHex = '#56647a', darkHex = '#2a3342') {
  const size = 256;
  const col = document.createElement('canvas');
  col.width = size;
  col.height = size;
  const ctx = col.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rctx = rough.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0.0, tintHex);
  grad.addColorStop(0.5, darkHex);
  grad.addColorStop(1.0, tintHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Calibrated brushed steel roughness base (0.25 - 0.35 -> RGB 64 - 90)
  rctx.fillStyle = '#4c4c4c';
  rctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 8 + Math.random() * 26;
    const bright = i % 2 === 0;
    ctx.fillStyle = bright ? 'rgba(220, 232, 248, 0.045)' : 'rgba(12, 16, 24, 0.075)';
    ctx.fillRect(x, y, len, 1.2);
    bctx.fillStyle = bright ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    bctx.fillRect(x, y, len, 1.2);
    rctx.fillStyle = bright ? 'rgba(64,64,64,0.22)' : 'rgba(92,92,92,0.22)';
    rctx.fillRect(x, y, len, 1.5);
  }

  ctx.strokeStyle = 'rgba(235, 244, 255, 0.24)';
  ctx.lineWidth = 1.0;
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 1.3;
  for (let i = 0; i < 40; i++) {
    const x0 = Math.random() * size;
    const y0 = Math.random() * size;
    const ang = (Math.random() - 0.5) * 1.5;
    const len = 10 + Math.random() * 30;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(x0, y0);
    bctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap };
}

function createChainmailTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#171c24';
  ctx.fillRect(0, 0, size, size);

  const stepX = 10;
  const stepY = 8;
  for (let row = 0; row < size / stepY + 2; row++) {
    for (let col = 0; col < size / stepX + 2; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5);
      const cy = row * stepY;
      ctx.strokeStyle = 'rgba(148, 165, 188, 0.58)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.1, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

// Balanced, straight-hemmed Royal Cathedral Knight Cape Texture:
// Rich woven royal cobalt wool with soft vertical cloth-fold shading and crisp even antique-gold & azure bottom trim.
function createRoyalCapeTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#1a355e');
  grad.addColorStop(0.32, '#275590');
  grad.addColorStop(0.76, '#1f4577');
  grad.addColorStop(1.0, '#142d4f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft woven vertical cloth drape folds & subtle linen weave
  for (let x = 0; x < w; x += 2) {
    const wave = Math.sin((x / w) * Math.PI * 10) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(160, 212, 255, ${0.014 + wave * 0.030})`;
    ctx.fillRect(x, 0, 2, h);
  }
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.016)' : 'rgba(8,14,26,0.024)';
    ctx.fillRect(0, y, w, 1.5);
  }

  // Subtle side edge piping framing the symmetrical cloak cleanly
  ctx.fillStyle = 'rgba(212, 178, 106, 0.45)';
  ctx.fillRect(5, 0, 3, h);
  ctx.fillRect(w - 8, 0, 3, h);

  // Clean, completely even straight royal embroidery border along the bottom hem!
  ctx.fillStyle = '#d4b26a';
  ctx.fillRect(0, h - 26, w, 4);
  ctx.fillStyle = '#4fc2f0';
  ctx.fillRect(0, h - 18, w, 6);
  ctx.fillStyle = '#d4b26a';
  ctx.fillRect(0, h - 9, w, 3);

  // Subtle heraldic diamond motifs woven evenly between the gold & azure bands
  ctx.fillStyle = '#e4c986';
  for (let x = 16; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, h - 20);
    ctx.lineTo(x + 5, h - 15);
    ctx.lineTo(x, h - 10);
    ctx.lineTo(x - 5, h - 15);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RoyalKnightCharacterModel extends SantaCharacterModel {
  constructor(scene, options = {}) {
    super(scene, options);
    this.root.name = 'RoyalCathedralKnight';
    this.root.scale.setScalar(1.04);
    this.carrySwordYawOffset = 1.05;
    this.carrySwordTiltRight = 0.18;
    this.carrySwordTiltFwd = 0.20;
  }

  _initMaterials() {
    const steelMaps = createBrushedSteelMaps('#64748a', '#354052');
    const cobaltMaps = createBrushedSteelMaps('#2f64ad', '#183766');
    this.chainmailTex = createChainmailTexture();

    this.matPlate = new THREE.MeshStandardMaterial({
      map: steelMaps.map,
      bumpMap: steelMaps.bumpMap,
      bumpScale: 0.014,
      roughnessMap: steelMaps.roughnessMap,
      color: 0xd0dcec,
      roughness: 1.0,
      metalness: 0.85,
      envMapIntensity: 1.55
    });

    this.matCobaltPlate = new THREE.MeshStandardMaterial({
      map: cobaltMaps.map,
      bumpMap: cobaltMaps.bumpMap,
      bumpScale: 0.012,
      roughnessMap: cobaltMaps.roughnessMap,
      color: 0x5696eb,
      roughness: 1.0,
      metalness: 0.82,
      envMapIntensity: 1.45
    });

    this.matDarkSteel = new THREE.MeshStandardMaterial({
      map: steelMaps.map,
      bumpMap: steelMaps.bumpMap,
      bumpScale: 0.012,
      color: 0x3b4452,
      roughness: 0.40,
      metalness: 0.84,
      envMapIntensity: 1.25
    });

    this.matTrim = new THREE.MeshStandardMaterial({
      color: 0xd0be98,
      roughness: 0.32,
      metalness: 0.86,
      envMapIntensity: 1.45
    });

    this.matChainmail = new THREE.MeshStandardMaterial({
      map: this.chainmailTex,
      color: 0x768499,
      roughness: 0.54,
      metalness: 0.72
    });

    this.matSurcoat = new THREE.MeshStandardMaterial({
      color: 0x204b82,
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide
    });

    this.matLeather = new THREE.MeshStandardMaterial({
      color: 0x2b2019,
      roughness: 0.84,
      metalness: 0.10
    });

    this.matVisorVoid = new THREE.MeshStandardMaterial({
      color: 0x05070b,
      roughness: 0.96,
      metalness: 0.0
    });

    this.armorMaterialMap = {
      steel: this.matPlate,
      accent: this.matCobaltPlate,
      dark: this.matDarkSteel,
      trim: this.matTrim,
      chainmail: this.matChainmail,
      cloth: this.matSurcoat,
      leather: this.matLeather,
      visor: this.matVisorVoid
    };
  }

  _buildCape() {
    const capeTex = createRoyalCapeTexture();
    return new SantaCapeCloth(this.scene, null, {
      meshName: 'RoyalKnightCape',
      texture: capeTex,
      roughness: 0.86,
      metalness: 0.04,
      length: 0.96,
      topHalfWidth: 0.24,
      bottomHalfWidth: 0.40,
      hasFurHem: false
    });
  }

  _buildRig() {
    // Construct the EXACT Jingle Souls SantaCharacterModel bone hierarchy (preserving 100% of walking/IK/combat animations!)
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.89, 0);
    this.pelvis.rotation.order = 'YXZ';
    this.root.add(this.pelvis);

    this.spine = new THREE.Group();
    this.spine.position.set(0, 0.08, 0);
    this.spine.rotation.order = 'YXZ';
    this.pelvis.add(this.spine);

    this.chestGroup = new THREE.Group();
    this.chestGroup.position.set(0, 0.20, 0);
    this.chestGroup.rotation.order = 'YXZ';
    this.spine.add(this.chestGroup);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.34, 0.008);
    this.headGroup.rotation.order = 'YXZ';
    this.chestGroup.add(this.headGroup);
    this.hoodTail = null;

    const buildArmNodes = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.246, 0.236, 0);
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.27, 0);
      shoulder.add(elbow);
      const hand = new THREE.Group();
      hand.position.set(0, -0.26, 0);
      elbow.add(hand);
      return { shoulder, elbow, hand };
    };

    const leftArm = buildArmNodes(1);
    this.leftShoulder = leftArm.shoulder;
    this.leftElbow = leftArm.elbow;
    this.leftHand = leftArm.hand;
    this.chestGroup.add(this.leftShoulder);

    this.estusFlask = createEstusFlaskMesh();
    this.estusFlask.position.set(0.0, -0.025, 0.045);
    this.estusFlask.rotation.set(0.25, 0, -0.18);
    this.leftHand.add(this.estusFlask);

    const rightArm = buildArmNodes(-1);
    this.rightShoulder = rightArm.shoulder;
    this.rightElbow = rightArm.elbow;
    this.rightHand = rightArm.hand;
    this.chestGroup.add(this.rightShoulder);

    this.sword = new RoyalLongsword(this.scene);
    this.sword.group.position.set(-0.01, -0.04, 0.02);
    this.rightHand.add(this.sword.group);

    const buildLegNodes = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.108, -0.04, 0);
      hip.rotation.order = 'YZX';
      const knee = new THREE.Group();
      knee.position.set(0, -0.41, 0);
      hip.add(knee);
      const ankle = new THREE.Group();
      ankle.position.set(0, -0.40, 0);
      ankle.rotation.order = 'XZY';
      knee.add(ankle);
      return { hip, knee, ankle };
    };

    const leftLeg = buildLegNodes(1);
    this.leftHip = leftLeg.hip;
    this.leftKnee = leftLeg.knee;
    this.leftAnkle = leftLeg.ankle;
    this.pelvis.add(this.leftHip);

    const rightLeg = buildLegNodes(-1);
    this.rightHip = rightLeg.hip;
    this.rightKnee = rightLeg.knee;
    this.rightAnkle = rightLeg.ankle;
    this.pelvis.add(this.rightHip);

    // Mount all 16 Blender Subdivision-sculpted organic armor meshes onto the exact Jingle Souls bones!
    this._mountBlenderArmorKit();
  }

  _mountBlenderArmorKit() {
    const bindings = [
      [this.pelvis, 'Pelvis_Assembly'],
      [this.spine, 'Waist_Assembly'],
      [this.chestGroup, 'Chest_Assembly'],
      [this.headGroup, 'Head_Armet'],
      [this.leftShoulder, 'Arm_Upper_L'],
      [this.rightShoulder, 'Arm_Upper_R'],
      [this.leftElbow, 'Arm_Lower_L'],
      [this.rightElbow, 'Arm_Lower_R'],
      [this.leftHand, 'Hand_L'],
      [this.rightHand, 'Hand_R'],
      [this.leftHip, 'Leg_Upper_L'],
      [this.rightHip, 'Leg_Upper_R'],
      [this.leftKnee, 'Leg_Lower_L'],
      [this.rightKnee, 'Leg_Lower_R'],
      [this.leftAnkle, 'Foot_L'],
      [this.rightAnkle, 'Foot_R']
    ];

    loadKnightArmorKit()
      .then((partsMap) => {
        for (const [boneGroup, partName] of bindings) {
          const part = cloneArmorPart(partsMap, partName, this.armorMaterialMap);
          if (part) boneGroup.add(part);
        }
      })
      .catch(() => {
        // Silent fallback guard
      });
  }
}
